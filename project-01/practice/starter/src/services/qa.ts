import type { Answer, Citation } from '../shared/types';

export interface QaDocument {
  id: string;
  title: string;
  text: string;
}

interface Chunk {
  documentId: string;
  documentTitle: string;
  text: string;
  position: number;
  termCounts: Map<string, number>;
  length: number;
  normalized: string;
}

const MAX_CITATIONS = 3;
const SUMMARY_INTENT = new Set([
  'summarize',
  'summarise',
  'summary',
  'overview',
  'tldr',
  'keypoints',
  'highlights',
  'outline',
  'about',
  'topic',
  'cover',
  'covered',
  'covers',
  'tomtat',
  'tongquan',
  'noidung',
]);

const STOPWORD_SOURCE = `
a an the is are was were be been being am do does did have has had i you he she it we they
me my your our their this that these those of in on at to for from with by as and or but if
then than so such can could should would will shall may might must about into over under
after before between during there here what which who whom whose when where why how please
tell explain give show find list describe summarize summarise summary overview document documents
doc docs file files text content contents key main points point tldr within also more most many
very just only any all some each other another using use used get got make made into onto
la cua va cho trong mot cac nhung voi ve gi nao the co duoc hay hoac nhu de tu den tai theo
bang tren duoi khi thi se da dang bi nay do day kia minh ban toi chung no ho ai dau sao bao
nhieu the phai cung chi rat qua lam giup
`;

const STOPWORDS = new Set(
  STOPWORD_SOURCE.split(/\s+/)
    .filter(Boolean)
    .map((word) => normalizeWord(word))
    .filter(Boolean),
);

/**
 * Extractive, dependency-free question answering. It ranks sentences with a
 * BM25-style score plus query coverage, then answers with the best passages and
 * citations so every claim stays traceable to a source document.
 */
export function answerQuestion(
  question: string,
  documents: QaDocument[],
  options: { documentIds?: string[] } = {},
): Answer {
  const scope = options.documentIds?.length
    ? documents.filter((document) => options.documentIds?.includes(document.id))
    : documents;

  const trimmed = question.trim();
  if (scope.length === 0) {
    return {
      question: trimmed,
      text:
        documents.length === 0
          ? 'Your library is empty. Import a document first, then ask me about it.'
          : 'The selected document is no longer available. Pick another document or search across the whole library.',
      citations: [],
      confidence: 0,
      kind: 'no-match',
    };
  }

  const chunks = scope.flatMap((document) => chunkDocument(document));
  if (chunks.length === 0) {
    return {
      question: trimmed,
      text: 'I could not find any readable text in the selected document(s).',
      citations: [],
      confidence: 0,
      kind: 'no-match',
    };
  }

  const queryTerms = unique(
    tokenize(trimmed).filter((term) => term.length > 0 || /^\d+$/.test(term)),
  );
  const contentTerms = queryTerms.filter((term) => !SUMMARY_INTENT.has(term));

  if (contentTerms.length === 0) {
    return summarize(trimmed, scope, chunks);
  }

  const index = buildIndex(chunks);
  const quantitative = /\b(how many|how much|how long|how often|when|which year|bao nhieu|bao lau)\b/i.test(
    trimmed,
  );

  const scored = chunks
    .map((chunk) => {
      let matched = 0;
      let bm25 = 0;

      for (const term of contentTerms) {
        const termFrequency = chunk.termCounts.get(term) ?? 0;
        if (termFrequency === 0) {
          continue;
        }
        matched += 1;
        const documentFrequency = index.documentFrequency.get(term) ?? 0;
        const inverseDocumentFrequency = Math.log(
          1 + (chunks.length - documentFrequency + 0.5) / (documentFrequency + 0.5),
        );
        const saturation = 1.2;
        const lengthWeight = 0.75;
        bm25 +=
          inverseDocumentFrequency *
          ((termFrequency * (saturation + 1)) /
            (termFrequency +
              saturation *
                (1 - lengthWeight + lengthWeight * (chunk.length / index.averageLength))));
      }

      if (matched === 0) {
        return { chunk, score: 0, coverage: 0 };
      }

      const coverage = matched / contentTerms.length;
      const titleTerms = new Set(tokenize(chunk.documentTitle));
      const titleMatches = contentTerms.filter((term) => titleTerms.has(term)).length;
      const phrase = contentTerms.length > 1 && chunk.normalized.includes(contentTerms.join(' '));
      const numberBoost = quantitative && /\d/.test(chunk.text) ? 0.9 : 0;
      const score =
        bm25 + coverage * 2.2 + (titleMatches / contentTerms.length) * 0.9 + (phrase ? 1.4 : 0) + numberBoost;

      return { chunk, score, coverage };
    })
    .filter((entry) => entry.score > 0 && entry.coverage >= 0.2)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return {
      question: trimmed,
      text: `I couldn't find an answer to that in ${
        scope.length === 1 ? `"${scope[0].title}"` : 'your documents'
      }. Try rephrasing the question with a name or phrase that appears in the text, or import additional material.`,
      citations: [],
      confidence: 0,
      kind: 'no-match',
    };
  }

  const best = scored[0];
  const selected = pickDiverse(scored, MAX_CITATIONS);
  const confidence = Math.min(
    0.97,
    0.12 + best.coverage * 0.55 + Math.min(1, best.score / 9) * 0.33,
  );
  const citations = selected.map(({ chunk, score }) => toCitation(chunk, score));

  if (confidence < 0.4) {
    return {
      question: trimmed,
      text: `I couldn't find a confident answer to that. ${
        scope.length === 1 ? `"${scope[0].title}"` : 'Your library'
      } may not cover it, or the wording may be different. Here are the closest matches I found:\n\n${formatPassages(
        selected.map((entry) => entry.chunk),
      )}`,
      citations,
      confidence,
      kind: 'no-match',
    };
  }

  const intro =
    confidence >= 0.68
      ? 'Here’s what I found in your documents:'
      : 'Here’s the closest information I found:';

  return {
    question: trimmed,
    text: `${intro}\n\n${formatPassages(selected.map((entry) => entry.chunk))}`,
    citations,
    confidence,
    kind: 'answer',
  };
}

function summarize(question: string, documents: QaDocument[], chunks: Chunk[]): Answer {
  const selectedChunks: Chunk[] = [];
  const documentSummaries: { title: string; chunks: Chunk[] }[] = [];

  for (const document of documents.slice(0, 3)) {
    const documentChunks = chunks
      .filter((chunk) => chunk.documentId === document.id && chunk.text.length >= 45)
      .sort((a, b) => a.position - b.position)
      .slice(0, 2);
    if (documentChunks.length > 0) {
      documentSummaries.push({ title: document.title, chunks: documentChunks });
      selectedChunks.push(...documentChunks);
    }
  }

  if (selectedChunks.length === 0) {
    return {
      question,
      text: 'These documents do not contain enough prose to summarize. Try a more specific question instead.',
      citations: [],
      confidence: 0,
      kind: 'no-match',
    };
  }

  const body =
    documentSummaries.length === 1
      ? `Here’s a quick overview of “${documentSummaries[0].title}”:\n\n${documentSummaries[0].chunks
          .map((chunk) => `• ${chunk.text}`)
          .join('\n\n')}`
      : `Here’s a quick overview drawn from ${documentSummaries.length} documents:\n\n${documentSummaries
          .map(
            (summary) =>
              `“${summary.title}”\n${summary.chunks.map((chunk) => `• ${chunk.text}`).join('\n\n')}`,
          )
          .join('\n\n')}`;

  return {
    question,
    text: body,
    citations: selectedChunks.map((chunk) => toCitation(chunk, 1)),
    confidence: 0.7,
    kind: 'summary',
  };
}

function pickDiverse(
  scored: { chunk: Chunk; score: number; coverage: number }[],
  limit: number,
): { chunk: Chunk; score: number; coverage: number }[] {
  const selected: { chunk: Chunk; score: number; coverage: number }[] = [];
  const bestScore = scored[0]?.score ?? 0;

  for (const candidate of scored) {
    if (selected.length >= limit) {
      break;
    }
    if (selected.length > 0 && candidate.score < bestScore * 0.28) {
      break;
    }
    const duplicate = selected.some(
      (entry) =>
        entry.chunk.documentId === candidate.chunk.documentId &&
        (entry.chunk.normalized === candidate.chunk.normalized ||
          entry.chunk.text.startsWith(candidate.chunk.text.slice(0, 60))),
    );
    if (!duplicate) {
      selected.push(candidate);
    }
  }

  return selected;
}

function buildIndex(chunks: Chunk[]): {
  documentFrequency: Map<string, number>;
  averageLength: number;
} {
  const documentFrequency = new Map<string, number>();
  for (const chunk of chunks) {
    for (const term of chunk.termCounts.keys()) {
      documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1);
    }
  }
  const averageLength =
    chunks.reduce((total, chunk) => total + chunk.length, 0) / Math.max(1, chunks.length);
  return { documentFrequency, averageLength: Math.max(1, averageLength) };
}

function chunkDocument(document: QaDocument): Chunk[] {
  const cleaned = stripMarkup(document.text);
  const paragraphs = cleaned.split(/\n\s*\n/);
  const chunks: Chunk[] = [];
  let position = 0;

  for (const paragraph of paragraphs) {
    const text = paragraph.replace(/\s+/g, ' ').trim();
    if (text.length < 12) {
      continue;
    }

    for (const sentence of splitSentences(text)) {
      for (const piece of splitLongSentence(sentence, 360)) {
        const trimmed = piece.trim();
        if (trimmed.length < 12) {
          continue;
        }
        const tokens = tokenize(trimmed);
        if (tokens.length < 2) {
          continue;
        }
        const termCounts = new Map<string, number>();
        for (const token of tokens) {
          termCounts.set(token, (termCounts.get(token) ?? 0) + 1);
        }
        chunks.push({
          documentId: document.id,
          documentTitle: document.title,
          text: trimmed,
          position,
          termCounts,
          length: tokens.length,
          normalized: normalizeText(trimmed),
        });
        position += 1;
      }
    }
  }

  return chunks;
}

function stripMarkup(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/```[^\n]*\n([\s\S]*?)```/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '')
    .replace(/^[ \t]*>[ \t]?/gm, '')
    .replace(/^[ \t]*[-*+][ \t]+/gm, '')
    .replace(/^[ \t]*\d+[.)][ \t]+/gm, '')
    .replace(/[*_~`|]/g, ' ');
}

function splitSentences(text: string): string[] {
  const matches = text.match(/[^.!?…。！？]+[.!?…。！？]+["'”’)\]]*|[^.!?…。！？]+$/g);
  return matches?.map((sentence) => sentence.trim()).filter(Boolean) ?? [text];
}

function splitLongSentence(sentence: string, maxLength: number): string[] {
  if (sentence.length <= maxLength) {
    return [sentence];
  }

  const pieces: string[] = [];
  let remaining = sentence;
  while (remaining.length > maxLength) {
    const window = remaining.slice(0, maxLength);
    const boundary = Math.max(
      window.lastIndexOf(', '),
      window.lastIndexOf('; '),
      window.lastIndexOf(' — '),
      window.lastIndexOf(' '),
    );
    const cut = boundary > maxLength * 0.55 ? boundary + 1 : maxLength;
    pieces.push(remaining.slice(0, cut).trim());
    remaining = remaining.slice(cut).trim();
  }
  if (remaining) {
    pieces.push(remaining);
  }
  return pieces;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function normalizeWord(value: string): string {
  return normalizeText(value).replace(/[^\p{L}\p{N}]/gu, '');
}

export function tokenize(value: string): string[] {
  const normalized = normalizeText(value);
  const raw = normalized.match(/[\p{L}\p{N}]+/gu) ?? [];
  const tokens: string[] = [];

  for (const part of raw) {
    if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(part)) {
      tokens.push(...Array.from(part));
      continue;
    }
    if (STOPWORDS.has(part)) {
      continue;
    }
    const stemmed = stem(part);
    if (stemmed.length > 1 || /^\d+$/.test(stemmed)) {
      tokens.push(stemmed);
    }
  }

  return tokens;
}

function stem(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) {
    return `${word.slice(0, -3)}y`;
  }
  if (
    word.length > 3 &&
    word.endsWith('s') &&
    !word.endsWith('ss') &&
    !word.endsWith('us') &&
    !word.endsWith('is')
  ) {
    return word.slice(0, -1);
  }
  return word;
}

function unique<T>(values: T[]): T[] {
  return Array.from(new Set(values));
}

function formatPassages(chunks: Chunk[]): string {
  return chunks
    .map((chunk, index) => `${index + 1}. ${makeSnippet(chunk.text)}`)
    .join('\n\n');
}

function makeSnippet(text: string, maxLength = 420): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) {
    return clean;
  }
  const cut = clean.slice(0, maxLength);
  const boundary = cut.lastIndexOf(' ');
  return `${cut.slice(0, boundary > maxLength * 0.7 ? boundary : maxLength).trim()}…`;
}

function toCitation(chunk: Chunk, score: number): Citation {
  return {
    documentId: chunk.documentId,
    title: chunk.documentTitle,
    snippet: makeSnippet(chunk.text, 240),
    score: Math.round(score * 100) / 100,
  };
}

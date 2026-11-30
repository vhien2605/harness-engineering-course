import { v4 as uuidv4 } from 'uuid';
import type { Chunk, Citation, DocumentMeta, QaAnswer } from '../shared/types';
import { DocumentService } from './document-service';
import { PersistenceService } from './persistence';

const MAX_CITATIONS = 3;
const MAX_HISTORY = 100;
const EXCERPT_LENGTH = 280;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'any', 'can', 'had',
  'her', 'was', 'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how',
  'its', 'may', 'new', 'now', 'old', 'see', 'two', 'way', 'who', 'boy', 'did',
  'with', 'that', 'this', 'what', 'when', 'where', 'which', 'while', 'who',
  'whom', 'why', 'will', 'would', 'there', 'their', 'they', 'them', 'then',
  'than', 'into', 'from', 'have', 'about', 'does', 'some', 'such', 'only',
  'also', 'been', 'were', 'more', 'most', 'other', 'should', 'could', 'your',
]);

interface ScoredChunk {
  chunk: Chunk;
  document: DocumentMeta;
  score: number;
}

export class QaService {
  constructor(
    private readonly persistence: PersistenceService,
    private readonly documents: DocumentService,
  ) {}

  async ask(question: string): Promise<QaAnswer> {
    const trimmed = question.trim();
    if (!trimmed) {
      throw new Error('Please enter a question.');
    }

    const questionTokens = tokenize(trimmed);
    const documents = await this.documents.list();
    const scored: ScoredChunk[] = [];

    for (const document of documents) {
      if (document.status !== 'ready') {
        continue;
      }
      const chunks = await this.persistence.readJson<Chunk[]>(
        this.persistence.chunksPath(document.id),
        [],
      );
      const titleTokens = new Set(tokenize(document.title));
      for (const chunk of chunks) {
        const score = scoreChunk(chunk.text, titleTokens, questionTokens);
        if (score > 0) {
          scored.push({ chunk, document, score });
        }
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const best = scored.slice(0, MAX_CITATIONS);
    const topScore = best[0]?.score ?? 0;

    const citations: Citation[] = best.map((entry) => ({
      documentId: entry.document.id,
      documentTitle: entry.document.title,
      chunkId: entry.chunk.id,
      chunkIndex: entry.chunk.index,
      excerpt: excerpt(entry.chunk.text),
      score: topScore > 0 ? round(entry.score / topScore) : 0,
    }));

    const answer = buildAnswer(trimmed, best, documents);
    const record: QaAnswer = {
      id: uuidv4(),
      question: trimmed,
      answer,
      citations,
      confidence: citations.length > 0 ? 0.85 : 0.3,
      createdAt: new Date().toISOString(),
    };

    const history = await this.history();
    history.unshift(record);
    await this.persistence.writeJson(
      this.persistence.qaHistoryPath,
      history.slice(0, MAX_HISTORY),
    );

    return record;
  }

  async history(): Promise<QaAnswer[]> {
    const history = await this.persistence.readJson<QaAnswer[]>(
      this.persistence.qaHistoryPath,
      [],
    );
    return history.slice(0, MAX_HISTORY);
  }
}

function tokenize(text: string): string[] {
  const matches = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return matches.filter((token) => token.length > 2 && !STOP_WORDS.has(token));
}

function scoreChunk(
  text: string,
  titleTokens: Set<string>,
  questionTokens: string[],
): number {
  if (questionTokens.length === 0) {
    return 0;
  }
  const textTokens = tokenize(text);
  const tokenCounts = new Map<string, number>();
  for (const token of textTokens) {
    tokenCounts.set(token, (tokenCounts.get(token) ?? 0) + 1);
  }

  let score = 0;
  for (const queryToken of questionTokens) {
    score += tokenCounts.get(queryToken) ?? 0;
    if (titleTokens.has(queryToken)) {
      score += 2;
    }
    if (queryToken.length >= 4) {
      for (const token of tokenCounts.keys()) {
        if (token !== queryToken && token.startsWith(queryToken)) {
          score += 0.5;
        }
      }
    }
  }

  // Avoid letting very long chunks dominate purely through repetition.
  return score / Math.sqrt(Math.max(textTokens.length, 1));
}

function excerpt(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= EXCERPT_LENGTH) {
    return normalized;
  }
  return `${normalized.slice(0, EXCERPT_LENGTH).trimEnd()}...`;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function buildAnswer(
  question: string,
  best: ScoredChunk[],
  documents: DocumentMeta[],
): string {
  if (best.length === 0) {
    if (documents.length === 0) {
      return "There are no documents in the library yet. Import a .txt or .md file and index it, then ask again.";
    }
    const unindexed = documents.filter((document) => document.status !== 'ready').length;
    if (unindexed > 0) {
      return "No indexed passages matched that question. Some documents are not indexed yet, so try indexing them first.";
    }
    return `I could not find any passages relevant to "${question}" in the indexed documents. Try rephrasing with terms that appear in your documents.`;
  }

  const uniqueDocs = new Set(best.map((entry) => entry.document.id));
  const highlights = best.map((entry) => {
    const sentence = bestSentence(entry.chunk.text, question);
    return `"${sentence}" (${entry.document.title})`;
  });

  return [
    `Based on the indexed library, ${highlights.length} relevant passage${
      highlights.length === 1 ? '' : 's'
    } from ${uniqueDocs.size} document${uniqueDocs.size === 1 ? '' : 's'} ${
      highlights.length === 1 ? 'matches' : 'match'
    } your question:`,
    highlights.join(' '),
  ].join('\n\n');
}

function bestSentence(text: string, question: string): string {
  const tokens = new Set(tokenize(question));
  const sentences = text.match(/[^.!?]+[.!?]+|\S[^.!?]*$/g) ?? [text];
  let bestSentence = sentences[0]?.trim() ?? text.trim();
  let bestHits = -1;

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) {
      continue;
    }
    let hits = 0;
    for (const token of tokenize(trimmed)) {
      if (tokens.has(token)) {
        hits += 1;
      }
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestSentence = trimmed;
    }
  }

  if (bestSentence.length <= 240) {
    return bestSentence;
  }
  return `${bestSentence.slice(0, 240).trimEnd()}...`;
}

import type { Chunk, IndexStatusSummary } from '../shared/types';
import { DocumentService } from './document-service';
import { PersistenceService } from './persistence';

const TARGET_CHARS = 500;
const MAX_CHARS = 700;

interface IndexMeta {
  documents: Record<string, string[]>;
}

/**
 * Splits text into paragraph-aware chunks of roughly 500 characters.
 * Paragraph boundaries are preferred; long paragraphs fall back to
 * sentence boundaries, and very long sentences fall back to words.
 */
export function chunkText(text: string, documentId: string): Chunk[] {
  const normalized = text.replace(/\r\n?/g, '\n').trim();
  if (!normalized) {
    return [];
  }

  const paragraphs = normalized
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, ' ').trim())
    .filter((paragraph) => paragraph.length > 0);

  const pieces: string[] = [];
  let buffer = '';

  const flush = () => {
    if (buffer.trim()) {
      pieces.push(buffer.trim());
      buffer = '';
    }
  };

  for (const paragraph of paragraphs) {
    if (paragraph.length > MAX_CHARS) {
      flush();
      pieces.push(...splitLongParagraph(paragraph));
      continue;
    }

    const candidate = buffer ? `${buffer}\n\n${paragraph}` : paragraph;
    if (candidate.length > TARGET_CHARS) {
      flush();
      buffer = paragraph;
    } else {
      buffer = candidate;
    }
  }
  flush();

  return pieces.map((piece, index) => ({
    id: `${documentId}-chunk-${index}`,
    documentId,
    index,
    text: piece,
    charCount: piece.length,
    wordCount: countWords(piece),
  }));
}

function splitLongParagraph(paragraph: string): string[] {
  const sentences = paragraph.match(/[^.!?]+[.!?]+["')\\]]?|\S[^.!?]*$/g) ?? [paragraph];
  const pieces: string[] = [];
  let buffer = '';

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) {
      continue;
    }
    if (trimmed.length > MAX_CHARS) {
      if (buffer) {
        pieces.push(buffer);
        buffer = '';
      }
      pieces.push(...splitByWords(trimmed));
      continue;
    }
    if (buffer && buffer.length + trimmed.length + 1 > TARGET_CHARS) {
      pieces.push(buffer);
      buffer = '';
    }
    buffer = buffer ? `${buffer} ${trimmed}` : trimmed;
  }

  if (buffer) {
    pieces.push(buffer);
  }
  return pieces;
}

function splitByWords(text: string): string[] {
  const words = text.split(/\s+/);
  const result: string[] = [];
  let buffer = '';
  for (const word of words) {
    if (buffer && buffer.length + word.length + 1 > MAX_CHARS) {
      result.push(buffer);
      buffer = '';
    }
    buffer = buffer ? `${buffer} ${word}` : word;
  }
  if (buffer) {
    result.push(buffer);
  }
  return result;
}

function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

export class IndexingService {
  private running = false;

  constructor(
    private readonly persistence: PersistenceService,
    private readonly documents: DocumentService,
  ) {}

  async start(documentId?: string): Promise<IndexStatusSummary> {
    if (this.running) {
      throw new Error('Indexing is already in progress.');
    }
    this.running = true;

    try {
      const allDocuments = await this.documents.list();
      const targets = documentId
        ? allDocuments.filter((document) => document.id === documentId)
        : allDocuments;

      if (documentId && targets.length === 0) {
        throw new Error('The selected document was not found.');
      }

      for (const document of targets) {
        await this.documents.setStatus(document.id, 'indexing');
        try {
          const content = await this.persistence.readText(
            this.persistence.contentPath(document.id),
          );
          const chunks = chunkText(content, document.id);
          if (chunks.length === 0) {
            throw new Error('The document has no readable text to index.');
          }

          await this.persistence.writeJson(
            this.persistence.chunksPath(document.id),
            chunks,
          );
          await this.saveIndexEntry(document.id, chunks);
          await this.documents.setStatus(document.id, 'ready', {
            chunkCount: chunks.length,
            lastIndexedAt: new Date().toISOString(),
            error: '',
          });
        } catch (error) {
          await this.documents.setStatus(document.id, 'error', {
            chunkCount: 0,
            lastIndexedAt: new Date().toISOString(),
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }

      return this.status();
    } finally {
      this.running = false;
    }
  }

  async status(): Promise<IndexStatusSummary> {
    const documents = await this.documents.list();
    const indexing = documents.some((document) => document.status === 'indexing');
    const errored = documents.some((document) => document.status === 'error');
    const indexedDocuments = documents.filter(
      (document) => document.status === 'ready',
    ).length;

    const lastActivityAt =
      documents
        .map((document) => document.lastIndexedAt)
        .filter((value): value is string => Boolean(value))
        .sort()
        .pop() ?? null;

    let state: IndexStatusSummary['state'] = 'idle';
    if (indexing) {
      state = 'indexing';
    } else if (errored) {
      state = 'error';
    } else if (indexedDocuments > 0) {
      state = 'ready';
    }

    return {
      state,
      totalDocuments: documents.length,
      indexedDocuments,
      lastActivityAt,
    };
  }

  async chunks(documentId: string): Promise<Chunk[]> {
    return this.persistence.readJson<Chunk[]>(
      this.persistence.chunksPath(documentId),
      [],
    );
  }

  private async saveIndexEntry(documentId: string, chunks: Chunk[]): Promise<void> {
    const indexMeta = await this.persistence.readJson<IndexMeta>(
      this.persistence.indexMetaPath,
      { documents: {} },
    );
    indexMeta.documents[documentId] = chunks.map((chunk) => chunk.id);
    await this.persistence.writeJson(this.persistence.indexMetaPath, indexMeta);
  }
}

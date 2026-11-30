/**
 * Shared types and IPC channel constants.
 *
 * This module is imported by the main process, preload, services, and the
 * renderer. It must therefore stay free of Node.js and Electron imports.
 */

export type IndexStatus = 'not-indexed' | 'indexing' | 'ready' | 'error';

export interface DocumentMeta {
  id: string;
  title: string;
  fileName: string;
  sizeBytes: number;
  importedAt: string;
  status: IndexStatus;
  chunkCount: number;
  lastIndexedAt: string | null;
  error?: string;
}

export interface Chunk {
  id: string;
  documentId: string;
  index: number;
  text: string;
  charCount: number;
  wordCount: number;
}

export interface DocumentDetail {
  meta: DocumentMeta;
  content: string;
  chunks: Chunk[];
}

export interface Citation {
  documentId: string;
  documentTitle: string;
  chunkId: string;
  chunkIndex: number;
  excerpt: string;
  score: number;
}

export interface QaAnswer {
  id: string;
  question: string;
  answer: string;
  citations: Citation[];
  confidence: number;
  createdAt: string;
}

export interface ImportRequest {
  fileName: string;
  content: string;
}

export type IndexState = 'idle' | 'indexing' | 'ready' | 'error';

export interface IndexStatusSummary {
  state: IndexState;
  totalDocuments: number;
  indexedDocuments: number;
  lastActivityAt: string | null;
}

export interface KnowledgeBaseApi {
  documents: {
    list(): Promise<DocumentMeta[]>;
    import(request: ImportRequest): Promise<DocumentMeta>;
    get(id: string): Promise<DocumentDetail | null>;
    delete(id: string): Promise<boolean>;
  };
  indexing: {
    start(documentId?: string): Promise<IndexStatusSummary>;
    status(): Promise<IndexStatusSummary>;
    chunks(documentId: string): Promise<Chunk[]>;
  };
  qa: {
    ask(question: string): Promise<QaAnswer>;
    history(): Promise<QaAnswer[]>;
  };
  app: {
    dataDirectory(): Promise<string>;
  };
}

export const IPC_CHANNELS = {
  documentsList: 'documents:list',
  documentsImport: 'documents:import',
  documentsGet: 'documents:get',
  documentsDelete: 'documents:delete',
  indexingStart: 'indexing:start',
  indexingStatus: 'indexing:status',
  indexingChunks: 'indexing:chunks',
  qaAsk: 'qa:ask',
  qaHistory: 'qa:history',
  appDataDirectory: 'app:data-directory',
} as const;

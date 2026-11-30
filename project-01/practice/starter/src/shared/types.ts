export type DocumentFormat =
  | 'markdown'
  | 'text'
  | 'json'
  | 'csv'
  | 'html'
  | 'xml';

export interface DocumentMeta {
  id: string;
  title: string;
  fileName: string;
  format: DocumentFormat;
  size: number;
  charCount: number;
  importedAt: string;
  hash: string;
}

export interface DocumentContent {
  meta: DocumentMeta;
  /** Text shown in the document viewer. */
  content: string;
  /** Plain text used for question answering. */
  text: string;
  truncated: boolean;
}

export interface ImportError {
  fileName: string;
  message: string;
}

export interface ImportResult {
  canceled: boolean;
  imported: DocumentMeta[];
  errors: ImportError[];
}

export interface Citation {
  documentId: string;
  title: string;
  snippet: string;
  score: number;
}

export interface Answer {
  question: string;
  text: string;
  citations: Citation[];
  confidence: number;
  kind: 'answer' | 'summary' | 'no-match';
}

export interface AskInput {
  question: string;
  documentIds?: string[];
}

export interface AppInfo {
  version: string;
  platform: string;
  dataDir: string;
}

export interface KnowledgeApi {
  documents: {
    list(): Promise<DocumentMeta[]>;
    get(id: string): Promise<DocumentContent | null>;
    remove(id: string): Promise<boolean>;
    import(): Promise<ImportResult>;
    importPaths(paths: string[]): Promise<ImportResult>;
    onChanged(callback: (result: ImportResult) => void): () => void;
  };
  ask(input: AskInput): Promise<Answer>;
  app: {
    info(): Promise<AppInfo>;
    openExternal(url: string): Promise<void>;
    openDataDir(): Promise<void>;
    getPathForFile(file: unknown): string;
  };
}

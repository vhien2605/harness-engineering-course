import { promises as fs } from 'fs';
import path from 'path';

/**
 * Low-level file I/O for the knowledge base data directory.
 *
 * All writes go through {@link PersistenceService.writeAtomic} so a crash
 * cannot leave a half-written JSON store behind.
 */
export class PersistenceService {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = baseDir;
  }

  get dataDirectory(): string {
    return this.baseDir;
  }

  get documentsMetaPath(): string {
    return path.join(this.baseDir, 'documents-meta.json');
  }

  get contentDir(): string {
    return path.join(this.baseDir, 'content');
  }

  get chunksDir(): string {
    return path.join(this.baseDir, 'chunks');
  }

  get indexMetaPath(): string {
    return path.join(this.baseDir, 'index', 'index-meta.json');
  }

  get qaHistoryPath(): string {
    return path.join(this.baseDir, 'qa-history.json');
  }

  contentPath(documentId: string): string {
    return path.join(this.contentDir, `${documentId}.txt`);
  }

  chunksPath(documentId: string): string {
    return path.join(this.chunksDir, `${documentId}.json`);
  }

  /**
   * Create the directory tree and any missing store files with empty values.
   */
  async initialize(): Promise<void> {
    await fs.mkdir(this.contentDir, { recursive: true });
    await fs.mkdir(this.chunksDir, { recursive: true });
    await fs.mkdir(path.dirname(this.indexMetaPath), { recursive: true });

    await this.ensureFile(this.documentsMetaPath, '[]');
    await this.ensureFile(this.indexMetaPath, JSON.stringify({ documents: {} }, null, 2));
    await this.ensureFile(this.qaHistoryPath, '[]');
  }

  async readJson<T>(filePath: string, fallback: T): Promise<T> {
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      return JSON.parse(raw) as T;
    } catch (error) {
      if (isNotFound(error)) {
        return fallback;
      }
      throw error;
    }
  }

  async writeJson(filePath: string, value: unknown): Promise<void> {
    await this.writeAtomic(filePath, JSON.stringify(value, null, 2));
  }

  async readText(filePath: string): Promise<string> {
    return fs.readFile(filePath, 'utf8');
  }

  async writeText(filePath: string, value: string): Promise<void> {
    await this.writeAtomic(filePath, value);
  }

  async deleteFile(filePath: string): Promise<void> {
    try {
      await fs.unlink(filePath);
    } catch (error) {
      if (!isNotFound(error)) {
        throw error;
      }
    }
  }

  private async ensureFile(filePath: string, contents: string): Promise<void> {
    try {
      await fs.access(filePath);
    } catch (error) {
      if (!isNotFound(error)) {
        throw error;
      }
      await this.writeAtomic(filePath, contents);
    }
  }

  private async writeAtomic(filePath: string, contents: string): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tempPath, contents, 'utf8');
    await fs.rename(tempPath, filePath);
  }
}

function isNotFound(error: unknown): error is NodeJS.ErrnoException {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as NodeJS.ErrnoException).code === 'ENOENT'
  );
}

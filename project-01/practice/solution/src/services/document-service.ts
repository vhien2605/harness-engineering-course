import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import type {
  Chunk,
  DocumentDetail,
  DocumentMeta,
  ImportRequest,
  IndexStatus,
} from '../shared/types';
import { PersistenceService } from './persistence';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const SUPPORTED_EXTENSIONS = new Set(['.txt', '.md', '.markdown']);

export class DocumentService {
  constructor(private readonly persistence: PersistenceService) {}

  async list(): Promise<DocumentMeta[]> {
    const documents = await this.persistence.readJson<DocumentMeta[]>(
      this.persistence.documentsMetaPath,
      [],
    );
    return [...documents].sort((a, b) => b.importedAt.localeCompare(a.importedAt));
  }

  async importDocument(request: ImportRequest): Promise<DocumentMeta> {
    const fileName = path.basename(request.fileName || '').trim();
    if (!fileName) {
      throw new Error('A file name is required.');
    }

    const extension = path.extname(fileName).toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(extension)) {
      throw new Error(`Unsupported file type "${extension || 'none'}". Use .txt or .md files.`);
    }

    const content = request.content ?? '';
    if (!content.trim()) {
      throw new Error('The selected document is empty.');
    }

    const sizeBytes = Buffer.byteLength(content, 'utf8');
    if (sizeBytes > MAX_FILE_BYTES) {
      throw new Error('The selected document exceeds the 10 MB limit.');
    }

    const id = uuidv4();
    const title = fileName.slice(0, fileName.length - extension.length).trim() || fileName;
    const meta: DocumentMeta = {
      id,
      title,
      fileName,
      sizeBytes,
      importedAt: new Date().toISOString(),
      status: 'not-indexed',
      chunkCount: 0,
      lastIndexedAt: null,
    };

    await this.persistence.writeText(this.persistence.contentPath(id), content);
    await this.persistence.writeJson(this.persistence.chunksPath(id), [] as Chunk[]);

    const documents = await this.list();
    documents.unshift(meta);
    await this.save(documents);

    return meta;
  }

  async get(id: string): Promise<DocumentDetail | null> {
    const documents = await this.list();
    const meta = documents.find((document) => document.id === id);
    if (!meta) {
      return null;
    }

    const content = await this.persistence
      .readText(this.persistence.contentPath(id))
      .catch(() => '');
    const chunks = await this.persistence.readJson<Chunk[]>(
      this.persistence.chunksPath(id),
      [],
    );

    return { meta, content, chunks };
  }

  async deleteDocument(id: string): Promise<boolean> {
    const documents = await this.list();
    if (!documents.some((document) => document.id === id)) {
      return false;
    }

    await this.persistence.deleteFile(this.persistence.contentPath(id));
    await this.persistence.deleteFile(this.persistence.chunksPath(id));
    await this.save(documents.filter((document) => document.id !== id));
    await this.removeFromIndex(id);

    return true;
  }

  async setStatus(
    id: string,
    status: IndexStatus,
    updates: Partial<Pick<DocumentMeta, 'chunkCount' | 'lastIndexedAt' | 'error'>> = {},
  ): Promise<void> {
    const documents = await this.list();
    const document = documents.find((entry) => entry.id === id);
    if (!document) {
      throw new Error(`Document ${id} was not found.`);
    }
    document.status = status;
    if (updates.chunkCount !== undefined) {
      document.chunkCount = updates.chunkCount;
    }
    if (updates.lastIndexedAt !== undefined) {
      document.lastIndexedAt = updates.lastIndexedAt;
    }
    if (updates.error !== undefined) {
      document.error = updates.error;
    }
    await this.save(documents);
  }

  private async save(documents: DocumentMeta[]): Promise<void> {
    await this.persistence.writeJson(this.persistence.documentsMetaPath, documents);
  }

  private async removeFromIndex(documentId: string): Promise<void> {
    const indexMeta = await this.persistence.readJson<{ documents: Record<string, string[]> }>(
      this.persistence.indexMetaPath,
      { documents: {} },
    );
    delete indexMeta.documents[documentId];
    await this.persistence.writeJson(this.persistence.indexMetaPath, indexMeta);
  }
}

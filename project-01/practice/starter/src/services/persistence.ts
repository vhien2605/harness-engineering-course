import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  DocumentContent,
  DocumentFormat,
  DocumentMeta,
} from '../shared/types';

const LIBRARY_FILE = 'documents.json';
const FILES_DIR = 'files';
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const FORMAT_BY_EXTENSION: Record<string, DocumentFormat> = {
  '.md': 'markdown',
  '.markdown': 'markdown',
  '.mdx': 'markdown',
  '.txt': 'text',
  '.text': 'text',
  '.log': 'text',
  '.json': 'json',
  '.csv': 'csv',
  '.tsv': 'csv',
  '.html': 'html',
  '.htm': 'html',
  '.xml': 'xml',
};

const SUPPORTED_FORMATS = new Set<DocumentFormat>(Object.values(FORMAT_BY_EXTENSION));

interface LibraryFile {
  version: 1;
  documents: DocumentMeta[];
}

interface DocumentRecord extends DocumentMeta {
  storedFile: string;
}

export class UnsupportedDocumentError extends Error {}

/**
 * Owns the on-disk library. Text is copied into the app data directory so the
 * library stays intact when the original file is moved or deleted.
 */
export class PersistenceService {
  private readonly libraryPath: string;
  private readonly filesDir: string;
  private records: DocumentRecord[] = [];
  private loaded = false;

  constructor(private readonly dataDir: string) {
    this.libraryPath = path.join(dataDir, LIBRARY_FILE);
    this.filesDir = path.join(dataDir, FILES_DIR);
  }

  getDataDir(): string {
    return this.dataDir;
  }

  async initialize(): Promise<void> {
    await fs.mkdir(this.filesDir, { recursive: true });
    await this.loadLibrary();
    this.loaded = true;
  }

  async list(): Promise<DocumentMeta[]> {
    await this.ensureLoaded();
    return this.records
      .map(({ storedFile: _storedFile, ...meta }) => meta)
      .sort((a, b) => b.importedAt.localeCompare(a.importedAt));
  }

  async get(id: string): Promise<DocumentContent | null> {
    await this.ensureLoaded();
    const record = this.records.find((item) => item.id === id);
    if (!record) {
      return null;
    }

    const buffer = await fs.readFile(path.join(this.filesDir, record.storedFile));
    const raw = decodeText(buffer).replace(/\r\n/g, '\n');
    const text = extractText(raw, record.format);

    return {
      meta: toMeta(record),
      content: text,
      text,
      truncated: false,
    };
  }

  /**
   * Copies and indexes a single file. Throws for unsupported or duplicate
   * files; callers are expected to turn those errors into per-file messages.
   */
  async importFile(filePath: string): Promise<DocumentMeta> {
    await this.ensureLoaded();

    const extension = path.extname(filePath).toLowerCase();
    const format = FORMAT_BY_EXTENSION[extension];
    if (!format) {
      throw new UnsupportedDocumentError(
        `Unsupported file type "${extension || 'unknown'}". Try Markdown, text, JSON, CSV, HTML, or XML.`,
      );
    }

    const stat = await fs.stat(filePath);
    if (!stat.isFile()) {
      throw new UnsupportedDocumentError('Only files can be imported.');
    }
    if (stat.size > MAX_FILE_BYTES) {
      throw new UnsupportedDocumentError(
        `File is too large (${formatBytes(stat.size)}). The limit is ${formatBytes(MAX_FILE_BYTES)}.`,
      );
    }

    const buffer = await fs.readFile(filePath);
    if (!hasUtf16Bom(buffer) && isLikelyBinary(buffer)) {
      throw new UnsupportedDocumentError(
        'This looks like a binary file. Only plain-text documents are supported.',
      );
    }

    const hash = createHash('sha256').update(buffer).digest('hex');
    const duplicate = this.records.find((item) => item.hash === hash);
    if (duplicate) {
      throw new UnsupportedDocumentError(
        `This file is already in your library as "${duplicate.title}".`,
      );
    }

    const id = randomUUID();
    const storedFile = `${id}${extension}`;
    const raw = decodeText(buffer).replace(/\r\n/g, '\n');
    const title = deriveTitle(filePath, raw, format);

    const record: DocumentRecord = {
      id,
      title,
      fileName: path.basename(filePath),
      format,
      size: stat.size,
      charCount: raw.length,
      importedAt: new Date().toISOString(),
      hash,
      storedFile,
    };

    const storedPath = path.join(this.filesDir, storedFile);
    await fs.writeFile(storedPath, buffer, { mode: 0o600 });
    this.records.push(record);

    try {
      await this.persist();
    } catch (error) {
      this.records = this.records.filter((item) => item.id !== id);
      await fs.rm(storedPath, { force: true });
      throw error;
    }

    return toMeta(record);
  }

  async remove(id: string): Promise<boolean> {
    await this.ensureLoaded();
    const record = this.records.find((item) => item.id === id);
    if (!record) {
      return false;
    }

    this.records = this.records.filter((item) => item.id !== id);
    await fs.rm(path.join(this.filesDir, record.storedFile), { force: true });
    await this.persist();
    return true;
  }

  private async ensureLoaded(): Promise<void> {
    if (!this.loaded) {
      await this.initialize();
    }
  }

  private async loadLibrary(): Promise<void> {
    let raw: string;
    try {
      raw = await fs.readFile(this.libraryPath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        this.records = [];
        return;
      }
      throw error;
    }

    try {
      const parsed = JSON.parse(raw) as LibraryFile;
      if (!parsed || !Array.isArray(parsed.documents)) {
        throw new Error('Unexpected library format');
      }
      this.records = parsed.documents.filter(isValidRecord);
    } catch (error) {
      console.error('[library] Could not read documents.json:', error);
      const backup = `${this.libraryPath}.corrupt-${Date.now()}`;
      await fs.rename(this.libraryPath, backup).catch(() => undefined);
      this.records = [];
    }
  }

  private async persist(): Promise<void> {
    const payload: LibraryFile = { version: 1, documents: this.records };
    const temporary = `${this.libraryPath}.tmp`;
    await fs.writeFile(temporary, JSON.stringify(payload, null, 2), 'utf8');
    await fs.rename(temporary, this.libraryPath);
  }
}

function toMeta(record: DocumentRecord): DocumentMeta {
  const { storedFile: _storedFile, ...meta } = record;
  return meta;
}

function isValidRecord(value: unknown): value is DocumentRecord {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const record = value as Partial<DocumentRecord>;
  return (
    typeof record.id === 'string' &&
    typeof record.title === 'string' &&
    typeof record.storedFile === 'string' &&
    typeof record.fileName === 'string' &&
    typeof record.importedAt === 'string' &&
    typeof record.hash === 'string' &&
    typeof record.size === 'number' &&
    typeof record.charCount === 'number' &&
    typeof record.format === 'string' &&
    SUPPORTED_FORMATS.has(record.format as DocumentFormat)
  );
}

function deriveTitle(filePath: string, text: string, format: DocumentFormat): string {
  const fallback = path.basename(filePath, path.extname(filePath)).trim() || 'Untitled document';
  let candidate = '';

  if (format === 'markdown' || format === 'text') {
    const heading = text.match(/^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/m);
    candidate = heading?.[1] ?? '';
  } else if (format === 'html') {
    const title = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    candidate = title ? decodeEntities(title[1].replace(/<[^>]+>/g, ' ')) : '';
  } else if (format === 'json') {
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && typeof parsed.title === 'string') {
        candidate = parsed.title;
      }
    } catch {
      // Keep the file name when the JSON is malformed.
    }
  }

  const cleaned = candidate
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return (cleaned || fallback).slice(0, 120);
}

function extractText(raw: string, format: DocumentFormat): string {
  if (format === 'html') {
    return htmlToText(raw);
  }
  if (format === 'json') {
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      return raw;
    }
  }
  return raw;
}

function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|tr|section|article|blockquote|pre)>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
  };
  return value
    .replace(/&([a-z]+);/gi, (match, name: string) => named[name.toLowerCase()] ?? match)
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    );
}

function isLikelyBinary(buffer: Buffer): boolean {
  const sample = buffer.subarray(0, Math.min(buffer.length, 8192));
  return sample.includes(0);
}

function hasUtf16Bom(buffer: Buffer): boolean {
  return (
    buffer.length >= 2 &&
    ((buffer[0] === 0xff && buffer[1] === 0xfe) || (buffer[0] === 0xfe && buffer[1] === 0xff))
  );
}

function decodeText(buffer: Buffer): string {
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return buffer.subarray(2).toString('utf16le');
  }
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    const swapped = Buffer.from(buffer.subarray(2));
    swapped.swap16();
    return swapped.toString('utf16le');
  }
  const text = buffer.toString('utf8');
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

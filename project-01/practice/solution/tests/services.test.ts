import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DocumentService } from '../src/services/document-service';
import { IndexingService, chunkText } from '../src/services/indexing-service';
import { PersistenceService } from '../src/services/persistence';
import { QaService } from '../src/services/qa-service';

const ARTICLE = [
  'Electron is a framework for building desktop applications with web technologies.',
  'The main process owns the application lifecycle and creates BrowserWindow instances.',
  'The preload script bridges the main process and the renderer through a context bridge.',
  'The renderer never accesses Node.js modules directly; everything goes through IPC.',
].join('\n\n');

describe('services', () => {
  let dataDir: string;
  let persistence: PersistenceService;
  let documents: DocumentService;
  let indexing: IndexingService;
  let qa: QaService;

  beforeEach(async () => {
    dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kb-test-'));
    persistence = new PersistenceService(dataDir);
    await persistence.initialize();
    documents = new DocumentService(persistence);
    indexing = new IndexingService(persistence, documents);
    qa = new QaService(persistence, documents);
  });

  afterEach(async () => {
    await fs.rm(dataDir, { recursive: true, force: true });
  });

  it('creates the data directory tree on initialize', async () => {
    const entries = await fs.readdir(dataDir);
    expect(entries).toEqual(
      expect.arrayContaining(['chunks', 'content', 'index', 'documents-meta.json', 'qa-history.json']),
    );
  });

  it('imports, lists, reads, and deletes a document', async () => {
    const imported = await documents.importDocument({
      fileName: 'architecture.md',
      content: ARTICLE,
    });

    expect(imported.title).toBe('architecture');
    expect(imported.status).toBe('not-indexed');

    const list = await documents.list();
    expect(list.map((document) => document.id)).toContain(imported.id);

    const detail = await documents.get(imported.id);
    expect(detail?.content).toContain('Electron is a framework');
    expect(detail?.chunks).toEqual([]);

    expect(await documents.deleteDocument(imported.id)).toBe(true);
    expect(await documents.list()).toEqual([]);
    expect(await documents.get(imported.id)).toBeNull();
  });

  it('rejects unsupported file types and empty content', async () => {
    await expect(
      documents.importDocument({ fileName: 'notes.pdf', content: 'hello' }),
    ).rejects.toThrow(/Unsupported file type/);
    await expect(
      documents.importDocument({ fileName: 'notes.txt', content: '   ' }),
    ).rejects.toThrow(/empty/);
  });

  it('chunks around paragraph boundaries with metadata', () => {
    const chunks = chunkText(ARTICLE, 'doc-1');
    expect(chunks).toHaveLength(1);
    expect(chunks[0].id).toBe('doc-1-chunk-0');
    expect(chunks[0].text).toContain('The preload script');
    expect(chunks[0].text).toContain('\n\n');
    expect(chunks[0].wordCount).toBeGreaterThan(20);
    expect(chunks[0].charCount).toBe(chunks[0].text.length);
  });

  it('splits long documents into multiple ~500 character chunks', () => {
    const paragraph = 'This paragraph explains a detail about the system under test. '.repeat(12);
    const chunks = chunkText(Array.from({ length: 8 }, () => paragraph).join('\n\n'), 'doc-2');

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.text.length).toBeLessThanOrEqual(700);
    }
    expect(chunks.map((chunk) => chunk.index)).toEqual(chunks.map((_, index) => index));
  });

  it('indexes a document and reports ready status', async () => {
    const imported = await documents.importDocument({ fileName: 'article.txt', content: ARTICLE });
    const status = await indexing.start(imported.id);

    expect(status.state).toBe('ready');
    expect(status.indexedDocuments).toBe(1);

    const detail = await documents.get(imported.id);
    expect(detail?.meta.status).toBe('ready');
    expect(detail?.meta.chunkCount).toBe(1);
    expect(await indexing.chunks(imported.id)).toHaveLength(1);
  });

  it('answers with citations from indexed content and persists history', async () => {
    const imported = await documents.importDocument({ fileName: 'article.txt', content: ARTICLE });
    await indexing.start(imported.id);

    const answer = await qa.ask('What does the preload script do?');
    expect(answer.confidence).toBe(0.85);
    expect(answer.citations.length).toBeGreaterThan(0);
    expect(answer.citations[0].documentId).toBe(imported.id);
    expect(answer.answer).toMatch(/preload/i);

    const history = await qa.history();
    expect(history).toHaveLength(1);
    expect(history[0].question).toBe('What does the preload script do?');
  });

  it('returns low-confidence fallback when nothing matches', async () => {
    const imported = await documents.importDocument({ fileName: 'article.txt', content: ARTICLE });
    await indexing.start(imported.id);

    const answer = await qa.ask('quantum chromodynamics lattice');
    expect(answer.confidence).toBe(0.3);
    expect(answer.citations).toEqual([]);
  });
});

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PersistenceService, UnsupportedDocumentError } from './persistence';

let tempDir: string;
let sourceDir: string;
let dataDir: string;
let service: PersistenceService;

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'knowledge-base-test-'));
  sourceDir = path.join(tempDir, 'source');
  dataDir = path.join(tempDir, 'data');
  await fs.mkdir(sourceDir, { recursive: true });
  service = new PersistenceService(dataDir);
  await service.initialize();
});

afterEach(async () => {
  await fs.rm(tempDir, { recursive: true, force: true });
});

async function writeSource(name: string, content: string): Promise<string> {
  const filePath = path.join(sourceDir, name);
  await fs.writeFile(filePath, content, 'utf8');
  return filePath;
}

describe('PersistenceService', () => {
  it('creates its data directory and reports an empty library', async () => {
    expect(await service.list()).toEqual([]);
    const stat = await fs.stat(dataDir);
    expect(stat.isDirectory()).toBe(true);
  });

  it('imports a file, copies it into the library, and reads it back', async () => {
    const source = await writeSource('refunds.md', '# Refund Policy\n\nRefunds take five days.\n');
    const meta = await service.importFile(source);

    expect(meta.title).toBe('Refund Policy');
    expect(meta.format).toBe('markdown');
    expect(meta.fileName).toBe('refunds.md');

    const stored = await service.get(meta.id);
    expect(stored?.content).toContain('Refunds take five days.');
    expect(stored?.text).toContain('Refunds take five days.');

    const files = await fs.readdir(path.join(dataDir, 'files'));
    expect(files).toHaveLength(1);

    const list = await service.list();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(meta.id);
  });

  it('persists metadata across service instances', async () => {
    const source = await writeSource('notes.txt', 'Plain text notes about deployment.');
    const meta = await service.importFile(source);

    const reloaded = new PersistenceService(dataDir);
    await reloaded.initialize();
    const list = await reloaded.list();

    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(meta.id);
  });

  it('extracts readable text and a title from HTML', async () => {
    const source = await writeSource(
      'page.html',
      '<html><head><title>Runbook</title></head><body><h1>Restart</h1><p>Run the restart command &amp; check logs.</p><script>ignore()</script></body></html>',
    );
    const meta = await service.importFile(source);
    const stored = await service.get(meta.id);

    expect(meta.title).toBe('Runbook');
    expect(stored?.text).toContain('Run the restart command & check logs.');
    expect(stored?.text).not.toContain('ignore()');
  });

  it('decodes UTF-16 files with a byte-order mark', async () => {
    const source = path.join(sourceDir, 'windows-note.txt');
    await fs.writeFile(
      source,
      Buffer.from('\ufeff# Windows Note\n\nImported from a UTF-16 text file.', 'utf16le'),
    );

    const meta = await service.importFile(source);
    const stored = await service.get(meta.id);

    expect(meta.title).toBe('Windows Note');
    expect(stored?.content).toContain('Imported from a UTF-16 text file.');
    expect(stored?.content).not.toContain('\ufeff');
  });

  it('rejects duplicates and unsupported file types', async () => {
    const source = await writeSource('notes.txt', 'The same content.');
    await service.importFile(source);

    await expect(service.importFile(source)).rejects.toThrow(/already in your library/);

    const unsupported = await writeSource('image.bmp', 'not really a bitmap');
    await expect(service.importFile(unsupported)).rejects.toBeInstanceOf(
      UnsupportedDocumentError,
    );
  });

  it('removes stored files and metadata', async () => {
    const source = await writeSource('notes.txt', 'Temporary note.');
    const meta = await service.importFile(source);

    expect(await service.remove(meta.id)).toBe(true);
    expect(await service.get(meta.id)).toBeNull();
    expect(await service.list()).toEqual([]);
    expect(await service.remove(meta.id)).toBe(false);
    expect(await fs.readdir(path.join(dataDir, 'files'))).toEqual([]);
  });
});

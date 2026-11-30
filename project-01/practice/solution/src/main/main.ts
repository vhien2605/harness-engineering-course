import { app, BrowserWindow } from 'electron';
import { promises as fs } from 'fs';
import path from 'path';
import { DocumentService } from '../services/document-service';
import { IndexingService } from '../services/indexing-service';
import { PersistenceService } from '../services/persistence';
import { QaService } from '../services/qa-service';
import { registerIpcHandlers } from './ipc-handlers';

const DATA_DIRECTORY_NAME = 'knowledge-base-data';
const WINDOW_WIDTH = 1200;
const WINDOW_HEIGHT = 800;

if (process.env.KB_SMOKE_USER_DATA) {
  // Keep automated smoke runs out of the real profile.
  app.setPath('userData', process.env.KB_SMOKE_USER_DATA);
}

let dataDirectory = '';

async function initializeServices(): Promise<void> {
  dataDirectory = path.join(app.getPath('userData'), DATA_DIRECTORY_NAME);
  const persistence = new PersistenceService(dataDirectory);
  await persistence.initialize();

  const documents = new DocumentService(persistence);
  const indexing = new IndexingService(persistence, documents);
  const qa = new QaService(persistence, documents);

  registerIpcHandlers({ persistence, documents, indexing, qa });
}

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0f1115',
    title: 'Knowledge Base',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // The preload imports shared constants from dist/shared, which requires
      // a Node-enabled preload. Renderer isolation still blocks Node access.
      sandbox: false,
    },
  });

  window.once('ready-to-show', () => {
    window.show();
  });

  window.webContents.on('did-fail-load', (_event, code, description) => {
    console.error(`[main] Failed to load renderer (${code}): ${description}`);
  });

  window.on('closed', () => {
    // The window is recreated on activation (macOS) from the handler below.
  });

  return window;
}

async function runSmokeTest(window: BrowserWindow): Promise<void> {
  const timeout = setTimeout(() => {
    console.error('KB_SMOKE_TIMEOUT');
    app.quit();
  }, 30_000);

  try {
    await window.webContents.executeJavaScript(`
      new Promise((resolve) => {
        const started = Date.now();
        const check = () => {
          const root = document.getElementById('root');
          const dataDirectory = document.querySelector('[data-testid="data-directory"]');
          const ready =
            root &&
            root.children.length > 0 &&
            dataDirectory &&
            (dataDirectory.textContent || '').trim().length > 0;
          if (ready) {
            resolve(true);
          } else if (Date.now() - started > 10000) {
            resolve(false);
          } else {
            setTimeout(check, 100);
          }
        };
        check();
      })
    `);

    const flow =
      process.env.KB_SMOKE_FLOW === '1'
        ? await window.webContents.executeJavaScript(`
          (async () => {
            const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
            const waitFor = async (predicate, timeout = 15000) => {
              const started = Date.now();
              while (Date.now() - started < timeout) {
                const value = predicate();
                if (value) return value;
                await sleep(100);
              }
              return null;
            };

            const sample = [
              '# Harness notes',
              '',
              'Electron applications separate the main process, preload bridge, and renderer.',
              '',
              'The main process owns BrowserWindow lifecycle and filesystem access.',
              '',
              'The preload script exposes a typed API through contextBridge so the renderer can call IPC channels.',
              '',
              'The renderer uses React and never imports Node.js modules directly.',
            ].join('\\n');

            const fileInput = document.querySelector('input[type="file"]');
            if (!fileInput) return { ok: false, step: 'file-input-missing' };
            const transfer = new DataTransfer();
            transfer.items.add(new File([sample], 'smoke-notes.md', { type: 'text/markdown' }));
            fileInput.files = transfer.files;
            fileInput.dispatchEvent(new Event('change', { bubbles: true }));

            const imported = await waitFor(() =>
              document.querySelectorAll('[data-testid="document-item"]').length > 0,
            );
            if (!imported) return { ok: false, step: 'import' };

            const indexButton = Array.from(document.querySelectorAll('button')).find(
              (button) => button.textContent?.trim() === 'Index all',
            );
            if (!indexButton) return { ok: false, step: 'index-button-missing' };
            indexButton.click();

            const indexed = await waitFor(() => {
              const item = document.querySelector('[data-testid="document-item"]');
              return item && item.textContent.includes('Indexed') ? item.textContent : null;
            });
            if (!indexed) return { ok: false, step: 'index' };

            const input = document.querySelector('[data-testid="question-input"]');
            const valueSetter = Object.getOwnPropertyDescriptor(
              HTMLInputElement.prototype,
              'value',
            ).set;
            valueSetter.call(input, 'What does the preload script do?');
            input.dispatchEvent(new Event('input', { bubbles: true }));
            await sleep(100);

            const askButton = document.querySelector('[data-testid="ask-button"]');
            askButton.click();

            const answerText = await waitFor(
              () => document.querySelector('.answer-panel .answer-text')?.textContent ?? null,
            );
            await sleep(900);

            return {
              ok: Boolean(answerText),
              importedItem: document.querySelector('[data-testid="document-item"]')?.textContent,
              answerText,
              citationCount: document.querySelectorAll('.citation').length,
              confidence: document.querySelector('.answer-panel .confidence')?.textContent ?? null,
              historyCount: document.querySelectorAll('.history li').length,
            };
          })()
        `)
        : null;

    const dom = (await window.webContents.executeJavaScript(`
      (() => {
        const text = (selector) => document.querySelector(selector)?.textContent?.trim() ?? null;
        return {
          appMounted: Boolean(document.querySelector('[data-testid="app-shell"]')),
          sidebarVisible: Boolean(document.querySelector('[data-testid="document-list"]')),
          documentCount: document.querySelectorAll('[data-testid="document-item"]').length,
          emptyState: text('[data-testid="document-empty-state"]'),
          questionInput: Boolean(document.querySelector('[data-testid="question-input"]')),
          askButton: text('[data-testid="ask-button"]'),
          answerVisible: Boolean(document.querySelector('.answer-panel .answer-text')),
          statusBar: text('[data-testid="status-bar"]'),
          dataDirectoryText: text('[data-testid="data-directory"]'),
          windowTitle: document.title,
        };
      })()
    `)) as Record<string, unknown>;

    const entries = await fs.readdir(dataDirectory).catch(() => [] as string[]);
    const report = {
      window: {
        bounds: window.getBounds(),
        visible: window.isVisible(),
        title: window.getTitle(),
        preloadLoaded: Boolean(await window.webContents.executeJavaScript(
          'typeof window.knowledgeBase === "object" && typeof window.knowledgeBase.documents?.list === "function"',
        )),
      },
      dom,
      flow,
      dataDirectory,
      dataDirectoryExists: await fs
        .stat(dataDirectory)
        .then((stat) => stat.isDirectory())
        .catch(() => false),
      dataDirectoryEntries: entries.sort(),
    };

    console.log(`KB_SMOKE_REPORT ${JSON.stringify(report)}`);

    const screenshotPath = process.env.KB_SMOKE_SCREENSHOT;
    if (screenshotPath) {
      const image = await window.webContents.capturePage();
      await fs.writeFile(screenshotPath, image.toPNG());
      console.log(`KB_SMOKE_SCREENSHOT_SAVED ${screenshotPath}`);
    }
  } catch (error) {
    console.error('KB_SMOKE_ERROR', error);
  } finally {
    clearTimeout(timeout);
    app.quit();
  }
}

async function bootstrap(): Promise<void> {
  await app.whenReady();
  await initializeServices();

  const window = createWindow();
  const rendererPath = path.join(__dirname, '../renderer/index.html');
  await window.loadFile(rendererPath);

  if (process.env.KB_SMOKE_TEST === '1') {
    void runSmokeTest(window);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow().loadFile(rendererPath);
    }
  });
}

void bootstrap().catch((error) => {
  console.error('[main] Failed to start application:', error);
  app.quit();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

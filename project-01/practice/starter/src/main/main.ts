import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron';
import path from 'node:path';
import type { Answer, AskInput, ImportResult } from '../shared/types';
import { PersistenceService } from '../services/persistence';
import { answerQuestion } from '../services/qa';

let mainWindow: BrowserWindow | null = null;
let library: PersistenceService | null = null;

function getLibrary(): PersistenceService {
  if (!library) {
    throw new Error('The document library has not been initialized yet.');
  }
  return library;
}

async function importPaths(paths: string[]): Promise<ImportResult> {
  const imported: ImportResult['imported'] = [];
  const errors: ImportResult['errors'] = [];
  const service = getLibrary();
  const seen = new Set<string>();

  for (const filePath of paths) {
    if (seen.has(filePath)) {
      continue;
    }
    seen.add(filePath);
    try {
      imported.push(await service.importFile(filePath));
    } catch (error) {
      errors.push({
        fileName: path.basename(filePath),
        message: error instanceof Error ? error.message : 'Could not import this file.',
      });
    }
  }

  return { canceled: false, imported, errors };
}

async function promptImport(window: BrowserWindow): Promise<ImportResult> {
  const result = await dialog.showOpenDialog(window, {
    title: 'Import documents',
    buttonLabel: 'Import',
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'Documents',
        extensions: ['md', 'markdown', 'mdx', 'txt', 'text', 'log', 'json', 'csv', 'tsv', 'html', 'htm', 'xml'],
      },
      { name: 'All files', extensions: ['*'] },
    ],
  });

  if (result.canceled || result.filePaths.length === 0) {
    return { canceled: true, imported: [], errors: [] };
  }

  return importPaths(result.filePaths);
}

async function askLibrary(input: AskInput): Promise<Answer> {
  const question = typeof input?.question === 'string' ? input.question.slice(0, 2000) : '';
  const documentIds = Array.isArray(input?.documentIds)
    ? input.documentIds.filter((id): id is string => typeof id === 'string')
    : undefined;
  const documents = await getLibrary().list();
  const contents = await Promise.all(
    documents.map(async (meta) => {
      const content = await getLibrary().get(meta.id);
      return content ? { id: meta.id, title: meta.title, text: content.text } : null;
    }),
  );

  return answerQuestion(
    question,
    contents.filter((item): item is NonNullable<typeof item> => item !== null),
    { documentIds },
  );
}

function registerIpc(): void {
  ipcMain.handle('documents:list', () => getLibrary().list());
  ipcMain.handle('documents:get', (_event, id: unknown) =>
    typeof id === 'string' ? getLibrary().get(id) : null,
  );
  ipcMain.handle('documents:remove', async (_event, id: unknown) => {
    if (typeof id !== 'string') {
      return false;
    }
    return getLibrary().remove(id);
  });
  ipcMain.handle('documents:import', () => {
    if (!mainWindow) {
      return { canceled: true, imported: [], errors: [] } satisfies ImportResult;
    }
    return promptImport(mainWindow);
  });
  ipcMain.handle('documents:importPaths', (_event, paths: unknown) => {
    if (!Array.isArray(paths)) {
      return { canceled: false, imported: [], errors: [] } satisfies ImportResult;
    }
    return importPaths(paths.filter((item): item is string => typeof item === 'string'));
  });
  ipcMain.handle('qa:ask', (_event, input: AskInput) => askLibrary(input));
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    dataDir: getLibrary().getDataDir(),
  }));
  ipcMain.handle('app:openExternal', async (_event, url: unknown) => {
    if (typeof url !== 'string') {
      return;
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        await shell.openExternal(parsed.toString());
      }
    } catch {
      // Ignore malformed links.
    }
  });
  ipcMain.handle('app:openDataDir', async () => {
    await shell.openPath(getLibrary().getDataDir());
  });
}

async function runMenuImport(): Promise<void> {
  if (!mainWindow) {
    return;
  }
  try {
    const result = await promptImport(mainWindow);
    if (!result.canceled) {
      mainWindow.webContents.send('documents:changed', result);
    }
  } catch (error) {
    dialog.showErrorBox(
      'Import failed',
      error instanceof Error ? error.message : 'Unknown error while importing documents.',
    );
  }
}

function buildMenu(): void {
  const isMac = process.platform === 'darwin';
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Import Documents…',
          accelerator: 'CmdOrCtrl+O',
          click: () => {
            void runMenuImport();
          },
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    show: false,
    backgroundColor: '#111318',
    title: 'Knowledge Base',
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow = window;

  window.once('ready-to-show', () => {
    window.show();
  });

  window.on('closed', () => {
    if (mainWindow === window) {
      mainWindow = null;
    }
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, url) => {
    const current = window.webContents.getURL();
    if (url !== current) {
      event.preventDefault();
    }
  });

  void window
    .loadFile(path.join(__dirname, '../renderer/index.html'))
    .catch((error) => {
      dialog.showErrorBox(
        'Could not load the interface',
        error instanceof Error ? error.message : String(error),
      );
      app.quit();
    });

  if (process.env.KB_SMOKE_TEST === '1') {
    window.webContents.once('did-finish-load', () => {
      console.log('[smoke] renderer loaded');
      const service = getLibrary();
      void service.list().then((documents) => {
        console.log(`[smoke] library ready with ${documents.length} document(s)`);
        setTimeout(() => app.quit(), 400);
      });
    });
  }
}

async function bootstrap(): Promise<void> {
  const dataDir = path.join(app.getPath('userData'), 'knowledge-base-data');
  library = new PersistenceService(dataDir);
  await library.initialize();

  registerIpc();
  buildMenu();
  createWindow();
}

app.whenReady().then(async () => {
  try {
    await bootstrap();
  } catch (error) {
    dialog.showErrorBox(
      'Knowledge Base could not start',
      error instanceof Error ? error.stack ?? error.message : String(error),
    );
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

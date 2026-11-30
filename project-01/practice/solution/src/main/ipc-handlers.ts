import { ipcMain } from 'electron';
import type { ImportRequest } from '../shared/types';
import { IPC_CHANNELS } from '../shared/types';
import type { DocumentService } from '../services/document-service';
import type { IndexingService } from '../services/indexing-service';
import type { QaService } from '../services/qa-service';
import type { PersistenceService } from '../services/persistence';

export interface AppServices {
  persistence: PersistenceService;
  documents: DocumentService;
  indexing: IndexingService;
  qa: QaService;
}

/**
 * Maps every IPC channel to a service method. This is the only place where
 * renderer requests enter the main process.
 */
export function registerIpcHandlers(services: AppServices): void {
  const { persistence, documents, indexing, qa } = services;

  ipcMain.handle(IPC_CHANNELS.documentsList, () => documents.list());

  ipcMain.handle(IPC_CHANNELS.documentsImport, (_event, request: ImportRequest) =>
    documents.importDocument(request),
  );

  ipcMain.handle(IPC_CHANNELS.documentsGet, (_event, id: string) =>
    documents.get(id),
  );

  ipcMain.handle(IPC_CHANNELS.documentsDelete, (_event, id: string) =>
    documents.deleteDocument(id),
  );

  ipcMain.handle(IPC_CHANNELS.indexingStart, (_event, documentId?: string) =>
    indexing.start(documentId),
  );

  ipcMain.handle(IPC_CHANNELS.indexingStatus, () => indexing.status());

  ipcMain.handle(IPC_CHANNELS.indexingChunks, (_event, documentId: string) =>
    indexing.chunks(documentId),
  );

  ipcMain.handle(IPC_CHANNELS.qaAsk, (_event, question: string) => qa.ask(question));

  ipcMain.handle(IPC_CHANNELS.qaHistory, () => qa.history());

  ipcMain.handle(IPC_CHANNELS.appDataDirectory, () => persistence.dataDirectory);
}

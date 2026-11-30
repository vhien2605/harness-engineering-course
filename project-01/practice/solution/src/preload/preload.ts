import { contextBridge, ipcRenderer } from 'electron';
import type { ImportRequest, KnowledgeBaseApi } from '../shared/types';
import { IPC_CHANNELS } from '../shared/types';

/**
 * The single bridge between renderer and main. Every method is a thin
 * ipcRenderer.invoke wrapper; no service logic lives here.
 */
const api: KnowledgeBaseApi = {
  documents: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.documentsList),
    import: (request: ImportRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.documentsImport, request),
    get: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.documentsGet, id),
    delete: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.documentsDelete, id),
  },
  indexing: {
    start: (documentId?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.indexingStart, documentId),
    status: () => ipcRenderer.invoke(IPC_CHANNELS.indexingStatus),
    chunks: (documentId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.indexingChunks, documentId),
  },
  qa: {
    ask: (question: string) => ipcRenderer.invoke(IPC_CHANNELS.qaAsk, question),
    history: () => ipcRenderer.invoke(IPC_CHANNELS.qaHistory),
  },
  app: {
    dataDirectory: () => ipcRenderer.invoke(IPC_CHANNELS.appDataDirectory),
  },
};

contextBridge.exposeInMainWorld('knowledgeBase', api);

import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { AskInput, ImportResult, KnowledgeApi } from '../shared/types';

const api: KnowledgeApi = {
  documents: {
    list: () => ipcRenderer.invoke('documents:list'),
    get: (id) => ipcRenderer.invoke('documents:get', id),
    remove: (id) => ipcRenderer.invoke('documents:remove', id),
    import: () => ipcRenderer.invoke('documents:import'),
    importPaths: (paths) => ipcRenderer.invoke('documents:importPaths', paths),
    onChanged: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, result: ImportResult) => {
        callback(result);
      };
      ipcRenderer.on('documents:changed', listener);
      return () => {
        ipcRenderer.removeListener('documents:changed', listener);
      };
    },
  },
  ask: (input: AskInput) => ipcRenderer.invoke('qa:ask', input),
  app: {
    info: () => ipcRenderer.invoke('app:info'),
    openExternal: (url) => ipcRenderer.invoke('app:openExternal', url),
    openDataDir: () => ipcRenderer.invoke('app:openDataDir'),
    getPathForFile: (file) =>
      webUtils.getPathForFile(
        file as Parameters<typeof webUtils.getPathForFile>[0],
      ),
  },
};

contextBridge.exposeInMainWorld('api', api);

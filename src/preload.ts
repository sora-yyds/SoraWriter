import { contextBridge, ipcRenderer } from 'electron';
import type { SoraBridge } from './platform/contracts.js';

const bridge: SoraBridge = {
  getAppInfo: (): Promise<{ name: string; version: string }> => ipcRenderer.invoke('app:get-info'),
  openExternal: (value: string): Promise<void> => ipcRenderer.invoke('shell:open-external', value),
  openFileDialog: (): Promise<string | undefined> => ipcRenderer.invoke('file:open-dialog'),
  saveFileDialog: (defaultPath?: string): Promise<string | undefined> =>
    ipcRenderer.invoke('file:save-dialog', defaultPath),
  readFile: (filePath: string) => ipcRenderer.invoke('file:read', filePath),
  writeFileAtomic: (filePath: string, sourceText: string, hasUtf8Bom?: boolean) =>
    ipcRenderer.invoke('file:write-atomic', filePath, sourceText, hasUtf8Bom),
};

contextBridge.exposeInMainWorld('sora', bridge);

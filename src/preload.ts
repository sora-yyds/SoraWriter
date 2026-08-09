import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('sora', {
  getAppInfo: (): Promise<{ name: string; version: string }> => ipcRenderer.invoke('app:get-info'),
  openExternal: (value: string): Promise<void> => ipcRenderer.invoke('shell:open-external', value),
});

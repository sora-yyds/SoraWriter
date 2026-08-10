import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { SoraBridge } from './platform/contracts.js';
import type { CommandId } from './ui/commands.js';

const bridge: SoraBridge = {
  getAppInfo: (): Promise<{ name: string; version: string }> => ipcRenderer.invoke('app:get-info'),
  openExternal: (value: string): Promise<void> => ipcRenderer.invoke('shell:open-external', value),
  openFileDialog: (): Promise<string | undefined> => ipcRenderer.invoke('file:open-dialog'),
  authorizeRecentFile: (filePath: string): Promise<string> => ipcRenderer.invoke('file:authorize-recent', filePath),
  getDroppedFilePath: (file: File): Promise<string | undefined> => {
    const filePath = webUtils.getPathForFile(file);
    return ipcRenderer.invoke('file:authorize-dropped', filePath);
  },
  getDroppedImagePath: (file: File): Promise<string | undefined> => {
    const filePath = webUtils.getPathForFile(file);
    return ipcRenderer.invoke('file:authorize-dropped-image', filePath);
  },
  readClipboardImage: () => ipcRenderer.invoke('clipboard:read-image'),
  saveFileDialog: (defaultPath?: string, kind?: Parameters<SoraBridge['saveFileDialog']>[1]): Promise<string | undefined> =>
    ipcRenderer.invoke('file:save-dialog', defaultPath, kind),
  readFile: (filePath: string) => ipcRenderer.invoke('file:read', filePath),
  writeFileAtomic: (filePath: string, sourceText: string, hasUtf8Bom?: boolean) =>
    ipcRenderer.invoke('file:write-atomic', filePath, sourceText, hasUtf8Bom),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  touchRecentFile: (filePath: string) => ipcRenderer.invoke('settings:touch-recent', filePath),
  updateSettings: (patch: Parameters<SoraBridge['updateSettings']>[0]) =>
    ipcRenderer.invoke('settings:update', patch),
  trustRawHtmlDocument: (key: string) => ipcRenderer.invoke('settings:trust-raw-html', key),
  revokeRawHtmlDocument: (key: string) => ipcRenderer.invoke('settings:revoke-raw-html', key),
  listRecoverySnapshots: () => ipcRenderer.invoke('recovery:list'),
  saveRecoverySnapshot: (snapshot: Parameters<SoraBridge['saveRecoverySnapshot']>[0]) =>
    ipcRenderer.invoke('recovery:save', snapshot),
  deleteRecoverySnapshot: (recoveryId: string) => ipcRenderer.invoke('recovery:delete', recoveryId),
  watchFile: (filePath: string) => ipcRenderer.invoke('file:watch', filePath),
  unwatchFile: (filePath: string) => ipcRenderer.invoke('file:unwatch', filePath),
  onFileChanged: (listener: Parameters<SoraBridge['onFileChanged']>[0]) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: Parameters<SoraBridge['onFileChanged']>[0] extends (event: infer Event) => void ? Event : never) => listener(payload);
    ipcRenderer.on('file:changed', handler);
    return () => ipcRenderer.removeListener('file:changed', handler);
  },
  onOpenFileRequest: (listener: Parameters<SoraBridge['onOpenFileRequest']>[0]) => {
    const handler = (_event: Electron.IpcRendererEvent, filePath: string) => listener(filePath);
    ipcRenderer.on('file:open-request', handler);
    return () => ipcRenderer.removeListener('file:open-request', handler);
  },
  onCommand: (listener: Parameters<SoraBridge['onCommand']>[0]) => {
    const handler = (_event: Electron.IpcRendererEvent, command: CommandId) => listener(command);
    ipcRenderer.on('app:command', handler);
    return () => ipcRenderer.removeListener('app:command', handler);
  },
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('window:toggle-maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  onWindowStateChange: (listener: Parameters<SoraBridge['onWindowStateChange']>[0]) => {
    const handler = (_event: Electron.IpcRendererEvent, maximized: boolean) => listener(maximized);
    ipcRenderer.on('window:maximized-changed', handler);
    return () => ipcRenderer.removeListener('window:maximized-changed', handler);
  },
  onCloseRequest: (listener: Parameters<SoraBridge['onCloseRequest']>[0]) => {
    const handler = () => listener();
    ipcRenderer.on('app:close-request', handler);
    return () => ipcRenderer.removeListener('app:close-request', handler);
  },
  respondToClose: (allow: boolean) => ipcRenderer.invoke('app:close-response', allow),
  chooseAndCopyAttachment: (documentPath?: string, documentId?: string) =>
    ipcRenderer.invoke('attachment:choose-copy', documentPath, documentId),
  copyAttachmentFromPath: (sourcePath: string, documentPath?: string, documentId?: string) =>
    ipcRenderer.invoke('attachment:copy-path', sourcePath, documentPath, documentId),
  copyAttachmentBytes: (bytes: Uint8Array, fileName: string, mimeType: string, documentPath?: string, documentId?: string) =>
    ipcRenderer.invoke('attachment:copy-bytes', bytes, fileName, mimeType, documentPath, documentId),
  migrateTemporaryAttachments: (documentId: string, documentPath: string) =>
    ipcRenderer.invoke('attachment:migrate', documentId, documentPath),
  readDocumentAttachment: (documentPath: string, relativePath: string) =>
    ipcRenderer.invoke('attachment:read', documentPath, relativePath),
  readTemporaryAttachment: (documentId: string, relativePath: string) =>
    ipcRenderer.invoke('attachment:read-temp', documentId, relativePath),
  readExternalImage: (filePath: string) => ipcRenderer.invoke('attachment:read-external', filePath),
  exportDiagnostics: () => ipcRenderer.invoke('diagnostics:export'),
  checkForUpdates: () => ipcRenderer.invoke('updates:check'),
  installUpdate: (version: string) => ipcRenderer.invoke('updates:install', version),
  logDiagnostic: (level: Parameters<SoraBridge['logDiagnostic']>[0], message: string, context?: Record<string, unknown>) =>
    ipcRenderer.invoke('diagnostics:log', level, message, context),
};

contextBridge.exposeInMainWorld('sora', bridge);

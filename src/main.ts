import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import path from 'node:path';
import { normalizeFilePath, readUtf8File, writeFileAtomic } from './platform/filesystem.js';

let mainWindow: BrowserWindow | undefined;

const authorizedFilePaths = new Set<string>();

const authorizeFilePath = (filePath: string): string => {
  const normalizedPath = normalizeFilePath(filePath);
  authorizedFilePaths.add(normalizedPath);
  return normalizedPath;
};

const assertAuthorizedFilePath = (filePath: string): string => {
  const normalizedPath = normalizeFilePath(filePath);
  if (!authorizedFilePaths.has(normalizedPath)) {
    throw new Error('The renderer has not been granted access to this file.');
  }
  return normalizedPath;
};

const isAllowedExternalUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' || url.protocol === 'mailto:';
  } catch {
    return false;
  }
};

const createWindow = (): BrowserWindow => {
  const window = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 900,
    minHeight: 600,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  window.once('ready-to-show', () => window.show());

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    void window.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    void window.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
  }

  return window;
};

const lockAcquired = app.requestSingleInstanceLock();

if (!lockAcquired) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    ipcMain.handle('app:get-info', () => ({
      name: app.getName(),
      version: app.getVersion(),
    }));

    ipcMain.handle('file:open-dialog', async () => {
      const result = await dialog.showOpenDialog(mainWindow!, {
        properties: ['openFile'],
        filters: [{ name: 'Markdown', extensions: ['md', 'markdown', 'mdown', 'mkdn'] }],
      });
      const selectedPath = result.canceled ? undefined : result.filePaths[0];
      return selectedPath ? authorizeFilePath(selectedPath) : undefined;
    });

    ipcMain.handle('file:save-dialog', async (_event, defaultPath: unknown) => {
      const result = await dialog.showSaveDialog(mainWindow!, {
        defaultPath: typeof defaultPath === 'string' ? defaultPath : undefined,
        filters: [{ name: 'Markdown', extensions: ['md'] }],
      });
      const selectedPath = result.canceled ? undefined : result.filePath;
      return selectedPath ? authorizeFilePath(selectedPath) : undefined;
    });

    ipcMain.handle('file:read', async (_event, filePath: unknown) => {
      if (typeof filePath !== 'string') throw new Error('A file path is required.');
      return readUtf8File(assertAuthorizedFilePath(filePath));
    });

    ipcMain.handle('file:write-atomic', async (
      _event,
      filePath: unknown,
      sourceText: unknown,
      hasUtf8Bom: unknown,
    ) => {
      if (typeof filePath !== 'string' || typeof sourceText !== 'string') {
        throw new Error('A file path and source text are required.');
      }
      if (hasUtf8Bom !== undefined && typeof hasUtf8Bom !== 'boolean') {
        throw new Error('The byte order mark flag must be a boolean.');
      }
      return writeFileAtomic(assertAuthorizedFilePath(filePath), sourceText, hasUtf8Bom);
    });

    ipcMain.handle('shell:open-external', async (_event, value: unknown) => {
      if (typeof value !== 'string' || !isAllowedExternalUrl(value)) {
        throw new Error('External URL protocol is not allowed.');
      }
      await shell.openExternal(value);
    });

    mainWindow = createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

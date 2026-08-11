import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, screen, shell } from 'electron';
import { appendFileSync, mkdirSync, watch, type FSWatcher } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import {
  copyAttachment,
  copyAttachmentBytes,
  copyTemporaryAttachment,
  copyTemporaryAttachmentBytes,
  isSupportedImagePath,
  migrateTemporaryAttachments,
  readDocumentAttachment,
  readExternalImage,
  readTemporaryAttachment,
} from './platform/attachments.js';
import { normalizeFilePath, readUtf8File, writeFileAtomic } from './platform/filesystem.js';
import {
  deleteRecoverySnapshot,
  listRecoverySnapshots,
  saveRecoverySnapshot,
} from './platform/recovery.js';
import { registerMarkdownFileAssociations, squirrelLifecycleEvent, unregisterMarkdownFileAssociations } from './platform/file-associations.js';
import { isSettingsPatch, loadSettings, revokeRawHtmlDocument, touchRecentFile, trustRawHtmlDocument, updateSettings } from './platform/settings.js';
import { exportDiagnostics, writeLog } from './platform/logger.js';
import { checkForUpdates, downloadVerifiedInstaller, type UpdateInfo } from './platform/updater.js';
import { resolveWindowPlacement, type PersistedWindowState } from './platform/window-state.js';
import { electronAcceleratorForCommand, type CommandId } from './ui/commands.js';

let mainWindow: BrowserWindow | undefined;
let pendingOpenPath: string | undefined;
let closeRequestPending = false;
let forceClose = false;
let pendingUpdate: UpdateInfo | undefined;
let updateInstallPending = false;
let flushWindowState = async (): Promise<void> => undefined;

const authorizedFilePaths = new Set<string>();
const authorizedImagePaths = new Set<string>();
const watchedFiles = new Map<string, FSWatcher>();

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

const authorizeImagePath = async (filePath: string): Promise<string | undefined> => {
  if (!isSupportedImagePath(filePath)) return undefined;
  const normalizedPath = normalizeFilePath(filePath);
  const fileStats = await stat(normalizedPath);
  if (!fileStats.isFile() || fileStats.size > 10 * 1024 * 1024) return undefined;
  authorizedImagePaths.add(normalizedPath);
  return normalizedPath;
};

const assertAuthorizedImagePath = (filePath: string): string => {
  const normalizedPath = normalizeFilePath(filePath);
  if (!authorizedImagePaths.has(normalizedPath)) {
    throw new Error('The image file has not been granted access to this document.');
  }
  return normalizedPath;
};

const isMarkdownPath = (value: string): boolean =>
  ['.md', '.markdown', '.mdown', '.mkdn'].includes(path.extname(value).toLowerCase());

const firstMarkdownArgument = (argumentsList: string[]): string | undefined =>
  argumentsList.find((value) => isMarkdownPath(value));

const sendOpenFileRequest = (filePath: string): void => {
  const normalizedPath = authorizeFilePath(path.resolve(filePath));
  pendingOpenPath = normalizedPath;
  mainWindow?.webContents.send('file:open-request', normalizedPath);
};

const isAllowedExternalUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' || url.protocol === 'mailto:';
  } catch {
    return false;
  }
};

const createApplicationMenu = (): void => {
  const sendCommand = (command: CommandId) => () => {
    mainWindow?.webContents.send('app:command', command);
  };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: '文件',
      submenu: [
        { label: '新建', accelerator: electronAcceleratorForCommand('new-document'), click: sendCommand('new-document') },
        { label: '打开', accelerator: electronAcceleratorForCommand('open-document'), click: sendCommand('open-document') },
        { label: '保存', accelerator: electronAcceleratorForCommand('save-document'), click: sendCommand('save-document') },
        { label: '另存为', accelerator: electronAcceleratorForCommand('save-as-document'), click: sendCommand('save-as-document') },
        { type: 'separator' },
        { label: '导出 HTML', click: sendCommand('export-html') },
        { type: 'separator' },
        { role: 'quit', label: '退出' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', accelerator: electronAcceleratorForCommand('undo'), click: sendCommand('undo') },
        { label: '重做', accelerator: electronAcceleratorForCommand('redo'), click: sendCommand('redo') },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
        { type: 'separator' },
        { label: '插入图片', click: sendCommand('insert-image') },
      ],
    },
    {
      label: '帮助',
      submenu: [
        { label: '检查更新', click: sendCommand('check-updates') },
        { label: '导出诊断', click: sendCommand('export-diagnostics') },
      ],
    },
  ]));
};

const errorDescription = (value: unknown): string => {
  if (value instanceof Error) return value.stack ?? value.message;
  if (typeof value === 'object' && value !== null) {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
};

const reportMainProcessError = (message: string, value: unknown): void => {
  const description = errorDescription(value);
  console.error(`[SoraWriter] ${message}`, description);
  if (!app.isReady()) {
    try {
      const fallbackDirectory = path.join(process.env.TEMP ?? process.cwd(), 'SoraWriter');
      mkdirSync(fallbackDirectory, { recursive: true });
      const safeDescription = description
        .replace(/(api[-_]?key|authorization|token|secret|password|cookie)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]')
        .replace(/([A-Z]:\\|\\\\)[^\s"']+/g, '[PATH]');
      appendFileSync(path.join(fallbackDirectory, 'startup.log'), `${new Date().toISOString()} ${message}\n${safeDescription}\n`, 'utf8');
    } catch {
      // Diagnostic persistence must never interfere with startup failure handling.
    }
  }
  const persist = () => {
    try {
      void writeLog(app.getPath('userData'), 'error', message, { error: description }).catch(() => undefined);
    } catch {
      // The app path can be unavailable before Electron's ready event.
    }
  };
  if (app.isReady()) persist();
  else void app.whenReady().then(persist).catch(() => undefined);
};

process.on('uncaughtException', (error) => {
  reportMainProcessError('Main process uncaught exception.', error);
});

process.on('unhandledRejection', (reason) => {
  reportMainProcessError('Main process unhandled rejection.', reason);
});

const createWindow = (savedWindowState?: PersistedWindowState): BrowserWindow => {
  const primaryDisplay = screen.getPrimaryDisplay();
  const placement = resolveWindowPlacement(
    [
      primaryDisplay.workArea,
      ...screen.getAllDisplays()
        .filter((display) => display.id !== primaryDisplay.id)
        .map((display) => display.workArea),
    ],
    savedWindowState,
  );
  const window = new BrowserWindow({
    ...placement.bounds,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  window.on('close', (event) => {
    if (forceClose) return;
    event.preventDefault();
    if (closeRequestPending) return;
    closeRequestPending = true;
    window.webContents.send('app:close-request');
  });

  const notifyWindowState = () => {
    window.webContents.send('window:maximized-changed', window.isMaximized());
  };
  let windowStatePersistenceReady = false;
  let windowStateDirty = false;
  let windowStateTimer: ReturnType<typeof setTimeout> | undefined;
  const persistWindowState = async (): Promise<void> => {
    if (!windowStateDirty || window.isDestroyed()) return;
    windowStateDirty = false;
    const bounds = window.getNormalBounds();
    try {
      await updateSettings(app.getPath('userData'), {
        windowState: { ...bounds, maximized: window.isMaximized() },
      });
    } catch (error) {
      windowStateDirty = true;
      throw error;
    }
  };
  const scheduleWindowStateSave = () => {
    if (!windowStatePersistenceReady) return;
    windowStateDirty = true;
    if (windowStateTimer) clearTimeout(windowStateTimer);
    windowStateTimer = setTimeout(() => {
      windowStateTimer = undefined;
      void persistWindowState().catch((error: unknown) => {
        reportMainProcessError('Window state could not be persisted.', error);
      });
    }, 300);
  };
  const notifyAndSaveWindowState = () => {
    notifyWindowState();
    scheduleWindowStateSave();
  };
  window.on('move', scheduleWindowStateSave);
  window.on('resize', scheduleWindowStateSave);
  window.on('maximize', notifyAndSaveWindowState);
  window.on('unmaximize', notifyAndSaveWindowState);
  flushWindowState = async () => {
    if (windowStateTimer) clearTimeout(windowStateTimer);
    windowStateTimer = undefined;
    await persistWindowState();
  };

  window.once('ready-to-show', () => {
    if (placement.maximized) window.maximize();
    window.show();
    setTimeout(() => {
      windowStatePersistenceReady = true;
    }, 0);
  });

  const handleExternalNavigation = (event: Electron.Event, targetUrl: string): void => {
    if (targetUrl === window.webContents.getURL()) return;
    event.preventDefault();
    if (isAllowedExternalUrl(targetUrl)) {
      void shell.openExternal(targetUrl).catch((error: unknown) => {
        reportMainProcessError('External link could not be opened.', error);
      });
    }
  };

  window.webContents.on('will-navigate', (event, targetUrl) => handleExternalNavigation(event, targetUrl));
  window.webContents.on('will-redirect', (event, targetUrl) => handleExternalNavigation(event, targetUrl));
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) {
      void shell.openExternal(url).catch((error: unknown) => {
        reportMainProcessError('External window link could not be opened.', error);
      });
    }
    return { action: 'deny' };
  });
  window.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  window.webContents.on('did-fail-load', (_event, errorCode, errorDescriptionValue, validatedURL) => {
    reportMainProcessError('Renderer failed to load.', {
      errorCode,
      errorDescription: errorDescriptionValue,
      validatedURL,
    });
  });

  window.webContents.on('render-process-gone', (_event, details) => {
    reportMainProcessError('Renderer process exited unexpectedly.', details);
  });

  window.webContents.on('preload-error', (_event, preloadPath, error) => {
    reportMainProcessError(`Preload failed: ${preloadPath}`, error);
  });

  window.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    if (level >= 2) {
      reportMainProcessError('Renderer console error.', { level, message, line, sourceId });
    }
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    void window.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    void window.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
  }

  window.webContents.once('did-finish-load', () => {
    if (!pendingOpenPath) return;
    window.webContents.send('file:open-request', pendingOpenPath);
    pendingOpenPath = undefined;
  });

  return window;
};

const handleSquirrelLifecycle = (): boolean => {
  const event = squirrelLifecycleEvent(process.argv);
  if (!event) return false;
  try {
    if (event === 'install') registerMarkdownFileAssociations(process.execPath);
    else unregisterMarkdownFileAssociations();
  } catch (error) {
    console.error(`[SoraWriter] Squirrel ${event} file association handling failed.`, error);
    process.exitCode = 1;
  }
  app.quit();
  process.exit(process.exitCode ?? 0);
  return true;
};

const squirrelLifecycleHandled = handleSquirrelLifecycle();
const lockAcquired = squirrelLifecycleHandled || app.requestSingleInstanceLock();

if (squirrelLifecycleHandled) {
  // Squirrel install/update/uninstall events are complete after the registry operation above.
} else if (!lockAcquired) {
  app.quit();
} else {
  const initialOpenPath = firstMarkdownArgument(process.argv.slice(1));
  if (initialOpenPath) pendingOpenPath = authorizeFilePath(path.resolve(initialOpenPath));

  app.on('open-file', (event, filePath) => {
    if (!isMarkdownPath(filePath)) return;
    event.preventDefault();
    sendOpenFileRequest(filePath);
  });

  app.on('second-instance', (_event, commandLine) => {
    const filePath = firstMarkdownArgument(commandLine);
    if (filePath) sendOpenFileRequest(filePath);
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    ipcMain.handle('app:get-info', () => ({
      name: app.getName(),
      version: app.getVersion(),
    }));

    ipcMain.handle('app:close-response', async (_event, allow: unknown) => {
      if (allow !== true) {
        closeRequestPending = false;
        return;
      }
      await flushWindowState().catch((error: unknown) => {
        reportMainProcessError('Window state could not be flushed before close.', error);
      });
      forceClose = true;
      closeRequestPending = false;
      mainWindow?.close();
    });

    ipcMain.handle('window:minimize', (event) => {
      BrowserWindow.fromWebContents(event.sender)?.minimize();
    });

    ipcMain.handle('window:toggle-maximize', (event) => {
      const targetWindow = BrowserWindow.fromWebContents(event.sender);
      if (!targetWindow) return false;
      if (targetWindow.isMaximized()) targetWindow.unmaximize();
      else targetWindow.maximize();
      return targetWindow.isMaximized();
    });

    ipcMain.handle('window:close', (event) => {
      BrowserWindow.fromWebContents(event.sender)?.close();
    });

    ipcMain.handle('file:open-dialog', async () => {
      const result = await dialog.showOpenDialog(mainWindow!, {
        properties: ['openFile'],
        filters: [{ name: 'Markdown', extensions: ['md', 'markdown', 'mdown', 'mkdn'] }],
      });
      const selectedPath = result.canceled ? undefined : result.filePaths[0];
      return selectedPath ? authorizeFilePath(selectedPath) : undefined;
    });

    ipcMain.handle('file:authorize-recent', async (_event, filePath: unknown) => {
      if (typeof filePath !== 'string' || !isMarkdownPath(filePath)) {
        throw new Error('A recent Markdown file path is required.');
      }
      const normalizedPath = normalizeFilePath(filePath);
      const settings = await loadSettings(app.getPath('userData'));
      const isRecent = settings.recentFiles.some((recent) => {
        try {
          return normalizeFilePath(recent.filePath) === normalizedPath;
        } catch {
          return false;
        }
      });
      if (!isRecent) throw new Error('The file is not present in recent files.');
      const fileStats = await stat(normalizedPath);
      if (!fileStats.isFile()) throw new Error('The recent path is not a file.');
      return authorizeFilePath(normalizedPath);
    });

    ipcMain.handle('file:authorize-dropped', async (_event, filePath: unknown) => {
      if (typeof filePath !== 'string' || !isMarkdownPath(filePath)) return undefined;
      try {
        const normalizedPath = path.resolve(filePath);
        const fileStats = await stat(normalizedPath);
        return fileStats.isFile() ? authorizeFilePath(normalizedPath) : undefined;
      } catch {
        return undefined;
      }
    });

    ipcMain.handle('file:authorize-dropped-image', async (_event, filePath: unknown) => {
      if (typeof filePath !== 'string') return undefined;
      try {
        return await authorizeImagePath(filePath);
      } catch {
        return undefined;
      }
    });

    ipcMain.handle('clipboard:read-image', () => {
      const image = clipboard.readImage();
      if (image.isEmpty()) return undefined;
      const bytes = image.toPNG();
      if (bytes.byteLength > 10 * 1024 * 1024) throw new Error('Clipboard image is too large.');
      return { bytes, fileName: 'clipboard-image.png', mimeType: 'image/png' };
    });

    ipcMain.handle('file:save-dialog', async (_event, defaultPath: unknown, kind: unknown) => {
      const filters = kind === 'html'
        ? [{ name: 'HTML', extensions: ['html', 'htm'] }]
        : kind === 'diagnostics'
          ? [{ name: 'Diagnostics', extensions: ['json', 'txt'] }]
          : [{ name: 'Markdown', extensions: ['md'] }];
      const result = await dialog.showSaveDialog(mainWindow!, {
        defaultPath: typeof defaultPath === 'string' ? defaultPath : undefined,
        filters,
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

    ipcMain.handle('settings:get', () => loadSettings(app.getPath('userData')));

    ipcMain.handle('settings:touch-recent', async (_event, filePath: unknown) => {
      if (typeof filePath !== 'string') throw new Error('A file path is required.');
      return touchRecentFile(app.getPath('userData'), assertAuthorizedFilePath(filePath));
    });

    ipcMain.handle('settings:update', async (_event, patch: unknown) => {
      if (!isSettingsPatch(patch)) throw new Error('The settings patch contains an unsupported value.');
      return updateSettings(app.getPath('userData'), patch);
    });

    ipcMain.handle('settings:trust-raw-html', async (_event, key: unknown) => {
      if (typeof key !== 'string' || key.length < 3 || key.length > 500) throw new Error('A document trust key is required.');
      return trustRawHtmlDocument(app.getPath('userData'), key);
    });

    ipcMain.handle('settings:revoke-raw-html', async (_event, key: unknown) => {
      if (typeof key !== 'string' || key.length < 3 || key.length > 500) throw new Error('A document trust key is required.');
      return revokeRawHtmlDocument(app.getPath('userData'), key);
    });

    ipcMain.handle('recovery:list', () => listRecoverySnapshots(app.getPath('userData')));

    ipcMain.handle('recovery:save', async (_event, snapshot: unknown) => {
      if (!snapshot || typeof snapshot !== 'object') throw new Error('A recovery snapshot is required.');
      const settings = await loadSettings(app.getPath('userData'));
      return saveRecoverySnapshot(app.getPath('userData'), snapshot as Parameters<typeof saveRecoverySnapshot>[1], {
        maxPerDocument: settings.snapshotMaxPerDocument,
        maxAgeMs: settings.snapshotRetentionDays * 24 * 60 * 60 * 1_000,
      });
    });

    ipcMain.handle('recovery:delete', (_event, recoveryId: unknown) => {
      if (typeof recoveryId !== 'string') throw new Error('A recovery id is required.');
      return deleteRecoverySnapshot(app.getPath('userData'), recoveryId);
    });

    ipcMain.handle('file:watch', (_event, filePath: unknown) => {
      const normalizedPath = assertAuthorizedFilePath(String(filePath));
      if (watchedFiles.has(normalizedPath)) return;
      const watcher = watch(normalizedPath, { persistent: false }, (eventType) => {
        if (eventType !== 'change' && eventType !== 'rename') return;
        mainWindow?.webContents.send('file:changed', { filePath: normalizedPath, eventType });
      });
      watchedFiles.set(normalizedPath, watcher);
    });

    ipcMain.handle('file:unwatch', (_event, filePath: unknown) => {
      const normalizedPath = normalizeFilePath(String(filePath));
      watchedFiles.get(normalizedPath)?.close();
      watchedFiles.delete(normalizedPath);
    });

    ipcMain.handle('attachment:choose-copy', async (_event, documentPath: unknown, documentId: unknown) => {
      const normalizedDocumentPath = typeof documentPath === 'string'
        ? assertAuthorizedFilePath(documentPath)
        : undefined;
      if (!normalizedDocumentPath && typeof documentId !== 'string') {
        throw new Error('A saved document path or temporary document id is required.');
      }
      const result = await dialog.showOpenDialog(mainWindow!, {
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] }],
      });
      const sourcePath = result.canceled ? undefined : result.filePaths[0];
      if (!sourcePath) return undefined;
      const authorizedSourcePath = await authorizeImagePath(sourcePath);
      if (!authorizedSourcePath) throw new Error('Only supported local images up to 10 MB can be attached.');
      return normalizedDocumentPath
        ? copyAttachment(authorizedSourcePath, normalizedDocumentPath)
        : copyTemporaryAttachment(authorizedSourcePath, app.getPath('userData'), documentId as string);
    });

    ipcMain.handle('attachment:copy-path', async (_event, sourcePath: unknown, documentPath: unknown, documentId: unknown) => {
      if (typeof sourcePath !== 'string') throw new Error('An image source path is required.');
      const authorizedSourcePath = assertAuthorizedImagePath(sourcePath);
      const normalizedDocumentPath = typeof documentPath === 'string'
        ? assertAuthorizedFilePath(documentPath)
        : undefined;
      if (!normalizedDocumentPath && typeof documentId !== 'string') {
        throw new Error('A saved document path or temporary document id is required.');
      }
      return normalizedDocumentPath
        ? copyAttachment(authorizedSourcePath, normalizedDocumentPath)
        : copyTemporaryAttachment(authorizedSourcePath, app.getPath('userData'), documentId as string);
    });

    ipcMain.handle('attachment:copy-bytes', async (_event, bytes: unknown, fileName: unknown, mimeType: unknown, documentPath: unknown, documentId: unknown) => {
      if (!(bytes instanceof Uint8Array) || typeof fileName !== 'string' || typeof mimeType !== 'string') {
        throw new Error('Image bytes, file name, and MIME type are required.');
      }
      const normalizedDocumentPath = typeof documentPath === 'string'
        ? assertAuthorizedFilePath(documentPath)
        : undefined;
      if (!normalizedDocumentPath && typeof documentId !== 'string') {
        throw new Error('A saved document path or temporary document id is required.');
      }
      return normalizedDocumentPath
        ? copyAttachmentBytes(bytes, fileName, mimeType, normalizedDocumentPath)
        : copyTemporaryAttachmentBytes(bytes, fileName, mimeType, app.getPath('userData'), documentId as string);
    });

    ipcMain.handle('attachment:migrate', async (_event, documentId: unknown, documentPath: unknown) => {
      if (typeof documentId !== 'string' || typeof documentPath !== 'string') {
        throw new Error('A temporary document id and saved document path are required.');
      }
      await migrateTemporaryAttachments(app.getPath('userData'), documentId, assertAuthorizedFilePath(documentPath));
    });

    ipcMain.handle('attachment:read', async (_event, documentPath: unknown, relativePath: unknown) => {
      if (typeof documentPath !== 'string' || typeof relativePath !== 'string') {
        throw new Error('A document path and relative attachment path are required.');
      }
      return readDocumentAttachment(assertAuthorizedFilePath(documentPath), relativePath);
    });

    ipcMain.handle('attachment:read-temp', async (_event, documentId: unknown, relativePath: unknown) => {
      if (typeof documentId !== 'string' || typeof relativePath !== 'string') {
        throw new Error('A temporary document id and relative attachment path are required.');
      }
      return readTemporaryAttachment(app.getPath('userData'), documentId, relativePath);
    });

    ipcMain.handle('attachment:read-external', async (_event, filePath: unknown) => {
      if (typeof filePath !== 'string' || !isSupportedImagePath(filePath)) {
        throw new Error('Only supported local image paths can be previewed.');
      }
      const authorizedPath = await authorizeImagePath(filePath);
      if (!authorizedPath) throw new Error('The image path is not accessible.');
      return readExternalImage(authorizedPath);
    });

    ipcMain.handle('diagnostics:export', () => exportDiagnostics(app.getPath('userData')));

    ipcMain.handle('diagnostics:log', async (_event, level: unknown, message: unknown, context: unknown) => {
      if (level !== 'info' && level !== 'warn' && level !== 'error') throw new Error('Invalid diagnostic level.');
      if (typeof message !== 'string') throw new Error('A diagnostic message is required.');
      await writeLog(app.getPath('userData'), level, message, context && typeof context === 'object' ? context as Record<string, unknown> : undefined);
    });

    ipcMain.handle('updates:check', async () => {
      try {
        pendingUpdate = await checkForUpdates(fetch, app.getVersion());
        return pendingUpdate;
      } catch (error) {
        await writeLog(app.getPath('userData'), 'warn', 'Update check failed.', {
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    });

    ipcMain.handle('updates:install', async (_event, version: unknown) => {
      if (typeof version !== 'string' || pendingUpdate?.version !== version) {
        throw new Error('The selected update is no longer the verified pending release.');
      }
      if (!pendingUpdate.installer) {
        throw new Error('This release does not provide a SHA-256 verified Windows installer.');
      }
      if (updateInstallPending) throw new Error('An update installation is already in progress.');
      const selectedUpdate = pendingUpdate;

      const settings = await loadSettings(app.getPath('userData'));
      const isChinese = settings.locale === 'zh-CN';
      const confirmation = await dialog.showMessageBox(mainWindow!, {
        type: 'question',
        title: 'SoraWriter',
        message: isChinese
          ? `下载并安装 SoraWriter ${selectedUpdate.version}？`
          : `Download and install SoraWriter ${selectedUpdate.version}?`,
        detail: isChinese
          ? '安装器将从官方 GitHub Release 下载，经 SHA-256 校验后启动。SoraWriter 随后退出，由安装器接管；不会静默替换程序。'
          : 'The installer will be downloaded from the official GitHub Release, verified with SHA-256, and then launched. SoraWriter will exit and hand control to the installer; no silent replacement is performed.',
        buttons: isChinese ? ['下载并安装', '取消'] : ['Download and install', 'Cancel'],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
      });
      if (confirmation.response !== 0) return false;

      updateInstallPending = true;
      mainWindow?.setEnabled(false);
      try {
        const installerPath = await downloadVerifiedInstaller(
          selectedUpdate,
          path.join(app.getPath('userData'), 'updates'),
        );
        await writeLog(app.getPath('userData'), 'info', 'Verified update installer downloaded.', {
          version: selectedUpdate.version,
        });
        const launchError = await shell.openPath(installerPath);
        if (launchError) throw new Error(`The verified update installer could not be opened: ${launchError}`);
        forceClose = true;
        app.quit();
        return true;
      } catch (error) {
        mainWindow?.setEnabled(true);
        mainWindow?.focus();
        await writeLog(app.getPath('userData'), 'error', 'Update installation failed.', {
          version: selectedUpdate.version,
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      } finally {
        updateInstallPending = false;
      }
    });

    ipcMain.handle('shell:open-external', async (_event, value: unknown) => {
      if (typeof value !== 'string' || !isAllowedExternalUrl(value)) {
        throw new Error('External URL protocol is not allowed.');
      }
      await shell.openExternal(value);
    });

    const settings = await loadSettings(app.getPath('userData'));
    mainWindow = createWindow(settings.windowState);
    createApplicationMenu();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length !== 0) return;
      void loadSettings(app.getPath('userData')).then((currentSettings) => {
        mainWindow = createWindow(currentSettings.windowState);
      }).catch((error: unknown) => {
        reportMainProcessError('Window could not be recreated from settings.', error);
        mainWindow = createWindow();
      });
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  for (const watcher of watchedFiles.values()) watcher.close();
  watchedFiles.clear();
});

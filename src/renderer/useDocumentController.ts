import { useEffect, useRef, useState } from 'react';
import {
  createNewDocument,
  DocumentSession,
  versionFingerprintChanged,
  type DocumentSnapshot,
  type SourceDocument,
  type TransactionOrigin,
  type VersionFingerprint,
} from '../core/document.js';
import type { RecoverySnapshot } from '../platform/recovery.js';
import type { RecentFile } from '../platform/settings.js';
import { renderMarkdown, updateTaskItemMarker, type MarkdownTaskItem } from '../core/markdown.js';
import type { UpdateInfo } from '../platform/updater.js';
import { createTranslator, type Locale } from './i18n.js';

export type EditorMode = 'source' | 'split' | 'live';

export interface SourceViewState {
  cursorOffset: number;
  scrollTop: number;
}

const createDocumentId = (): string => globalThis.crypto.randomUUID();

const isUnsaved = (snapshot: DocumentSnapshot): boolean =>
  ['dirty', 'saving', 'save-failed', 'external-conflict'].includes(snapshot.document.status);

const rawHtmlTrustKey = (document: SourceDocument): string | undefined =>
  document.identity.filePath && document.version.contentHash
    ? `${document.identity.filePath}#${document.version.contentHash}`
    : undefined;

export function useDocumentController() {
  const sessionRef = useRef(new DocumentSession(createNewDocument(createDocumentId())));
  const [snapshot, setSnapshot] = useState(() => sessionRef.current.snapshot);
  const [mode, setModeState] = useState<EditorMode>('split');
  const [locale, setLocaleState] = useState<Locale>('zh-CN');
  const [operationError, setOperationError] = useState<string>();
  const [theme, setThemeState] = useState<'system' | 'light' | 'dark'>('system');
  const [autoSaveEnabled, setAutoSaveState] = useState(false);
  const [snapshotDebounceMs, setSnapshotDebounceMs] = useState(1_500);
  const [snapshotMaxPerDocument, setSnapshotMaxPerDocument] = useState(10);
  const [snapshotRetentionDays, setSnapshotRetentionDays] = useState(7);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo>();
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);
  const [recoverySnapshots, setRecoverySnapshots] = useState<RecoverySnapshot[]>([]);
  const [trustedRawHtmlKeys, setTrustedRawHtmlKeys] = useState<string[]>([]);
  const [externalConflict, setExternalConflict] = useState<{ sourceText?: string; fingerprint?: VersionFingerprint; deleted: boolean }>();
  const [showConflictDiff, setShowConflictDiff] = useState(false);
  const [sourceSelection, setSourceSelection] = useState<{ from: number; to: number }>();
  const [sourceViewState, setSourceViewState] = useState<SourceViewState>({ cursorOffset: 0, scrollTop: 0 });
  const [restoreScrollTop, setRestoreScrollTop] = useState<number>();
  const recoveryIdsRef = useRef(new Map<string, string>());
  const allowUnloadRef = useRef(false);
  const t = createTranslator(locale);
  const errorMessage = (error: unknown): string => {
    if (error instanceof Error && (error.name === 'InvalidUtf8Error' || error.message.includes('valid UTF-8 text'))) {
      return t('error.invalidUtf8');
    }
    return error instanceof Error ? error.message : t('error.unknown');
  };

  useEffect(() => sessionRef.current.subscribe(setSnapshot), []);

  useEffect(() => {
    void window.sora.getSettings().then((settings) => {
      setRecentFiles(settings.recentFiles);
      setLocaleState(settings.locale);
      setModeState(settings.defaultMode);
      setThemeState(settings.theme);
      setAutoSaveState(settings.autoSaveEnabled);
      setSnapshotDebounceMs(settings.snapshotDebounceMs);
      setSnapshotMaxPerDocument(settings.snapshotMaxPerDocument);
      setSnapshotRetentionDays(settings.snapshotRetentionDays);
      setTrustedRawHtmlKeys(settings.trustedRawHtmlKeys);
    });
    void window.sora.listRecoverySnapshots().then(setRecoverySnapshots);
  }, []);

  useEffect(() => {
    const { document } = snapshot;
    if (!isUnsaved(snapshot)) return undefined;
    const timer = window.setTimeout(() => {
      void window.sora.saveRecoverySnapshot({
        recoveryId: recoveryIdsRef.current.get(document.identity.documentId),
        documentId: document.identity.documentId,
        filePath: document.identity.filePath,
        sourceText: document.sourceText,
        savedFingerprint: document.version,
        cursorOffset: sourceViewState.cursorOffset,
        scrollTop: sourceViewState.scrollTop,
      }).then((savedSnapshot) => {
        recoveryIdsRef.current.set(document.identity.documentId, savedSnapshot.recoveryId);
      }).catch((error) => setOperationError(errorMessage(error)));
    }, snapshotDebounceMs);

    return () => window.clearTimeout(timer);
  }, [snapshot.document.identity.documentId, snapshot.document.identity.filePath, snapshot.document.sourceText, snapshot.document.status, snapshot.document.version, snapshotDebounceMs, sourceViewState.cursorOffset, sourceViewState.scrollTop]);

  useEffect(() => {
    const filePath = snapshot.document.identity.filePath;
    if (!filePath) return undefined;
    let active = true;
    const unsubscribe = window.sora.onFileChanged((event) => {
      if (!active || event.filePath !== filePath) return;
      void window.sora.readFile(filePath).then((result) => {
        if (!active || !versionFingerprintChanged(result.fingerprint, sessionRef.current.snapshot.document.version)) {
          return;
        }
        const current = sessionRef.current.snapshot.document;
        if (current.status === 'clean') {
          sessionRef.current.reloadExternal(result.sourceText, result.fingerprint);
          setExternalConflict(undefined);
          setShowConflictDiff(false);
        } else {
          sessionRef.current.markExternalConflict();
          setExternalConflict({ sourceText: result.sourceText, fingerprint: result.fingerprint, deleted: false });
        }
      }).catch((error) => {
        sessionRef.current.markExternalConflict();
        setExternalConflict({ deleted: true });
        setOperationError(t('error.externalRead', { error: errorMessage(error) }));
      });
    });
    void window.sora.watchFile(filePath);
    return () => {
      active = false;
      unsubscribe();
      void window.sora.unwatchFile(filePath);
    };
  }, [snapshot.document.identity.filePath]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (allowUnloadRef.current || !isUnsaved(snapshot)) return;
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [snapshot]);

  const replaceCurrentDocument = (document: SourceDocument) => {
    sessionRef.current.load(document);
    setSourceSelection(undefined);
    setSourceViewState({ cursorOffset: 0, scrollTop: 0 });
    setRestoreScrollTop(undefined);
    setExternalConflict(undefined);
    setShowConflictDiff(false);
    setOperationError(undefined);
  };

  const confirmDiscard = (): boolean =>
    !isUnsaved(snapshot) || window.confirm(t('confirm.discard'));

  const newDocument = () => {
    if (!confirmDiscard()) return;
    replaceCurrentDocument(createNewDocument(createDocumentId()));
  };

  const openDocumentPath = async (filePath: string, skipConfirm = false): Promise<boolean> => {
    if (!skipConfirm && !confirmDiscard()) return false;
    try {
      const result = await window.sora.readFile(filePath);
      replaceCurrentDocument({
        identity: { documentId: result.filePath, filePath: result.filePath },
        sourceText: result.sourceText,
        status: 'clean',
        version: result.fingerprint,
        encoding: result.encoding,
        hasUtf8Bom: result.hasUtf8Bom,
        lineEnding: result.lineEnding,
      });
      const settings = await window.sora.touchRecentFile(result.filePath);
      setRecentFiles(settings.recentFiles);
      return true;
    } catch (error) {
      setOperationError(errorMessage(error));
      return false;
    }
  };

  const openRecentDocumentPath = async (filePath: string): Promise<boolean> => {
    if (!confirmDiscard()) return false;
    try {
      const authorizedPath = await window.sora.authorizeRecentFile(filePath);
      return await openDocumentPath(authorizedPath, true);
    } catch (error) {
      setOperationError(errorMessage(error));
      return false;
    }
  };

  const openDocument = async () => {
    const filePath = await window.sora.openFileDialog();
    if (filePath) await openDocumentPath(filePath);
  };

  const openDroppedFile = async (file: File): Promise<boolean> => {
    const filePath = await window.sora.getDroppedFilePath(file);
    if (!filePath) {
      setOperationError(t('error.dragUnsupported'));
      return false;
    }
    return openDocumentPath(filePath);
  };

  const openDocumentPathRef = useRef(openDocumentPath);
  openDocumentPathRef.current = openDocumentPath;

  useEffect(() => window.sora.onOpenFileRequest((filePath) => {
    void openDocumentPathRef.current(filePath);
  }), []);

  const saveDocument = async (): Promise<boolean> => {
    const current = sessionRef.current.snapshot.document;
    if (current.status === 'external-conflict') {
      setOperationError(t('error.externalConflictSave'));
      return false;
    }
    const filePath =
      current.identity.filePath ?? (await window.sora.saveFileDialog('untitled.md'));
    if (!filePath) return false;

    sessionRef.current.markSaving();
    try {
      if (!current.identity.filePath) {
        await window.sora.migrateTemporaryAttachments(current.identity.documentId, filePath);
      }
      const result = await window.sora.writeFileAtomic(
        filePath,
        current.sourceText,
        current.hasUtf8Bom,
      );
      sessionRef.current.markSaved(result.filePath, result.fingerprint, current.sourceText);
      const settings = await window.sora.touchRecentFile(result.filePath);
      setRecentFiles(settings.recentFiles);
      const recoveryId = recoveryIdsRef.current.get(current.identity.documentId);
      if (recoveryId && sessionRef.current.snapshot.document.status === 'clean') {
        await window.sora.deleteRecoverySnapshot(recoveryId);
        recoveryIdsRef.current.delete(current.identity.documentId);
      }
      setRecoverySnapshots(await window.sora.listRecoverySnapshots());
      setOperationError(undefined);
      return true;
    } catch (error) {
      const message = errorMessage(error);
      sessionRef.current.markSaveFailed(message);
      setOperationError(message);
      return false;
    }
  };

  const saveDocumentRef = useRef(saveDocument);
  saveDocumentRef.current = saveDocument;

  useEffect(() => {
    const current = snapshot.document;
    if (!autoSaveEnabled || current.status !== 'dirty' || !current.identity.filePath) return undefined;
    const timer = window.setTimeout(() => {
      void saveDocumentRef.current();
    }, 1_000);
    return () => window.clearTimeout(timer);
  }, [autoSaveEnabled, snapshot.document.identity.filePath, snapshot.document.sourceText, snapshot.document.status]);

  const saveAsDocument = async (): Promise<boolean> => {
    const current = sessionRef.current.snapshot.document;
    const currentName = current.identity.filePath?.split(/[\\/]/).at(-1) ?? 'untitled.md';
    const filePath = await window.sora.saveFileDialog(`copy-${currentName}`);
    if (!filePath) return false;
    if (current.identity.filePath && filePath.toLowerCase() === current.identity.filePath.toLowerCase()) {
      setOperationError(t('error.samePathSaveAs'));
      return false;
    }
    sessionRef.current.markSaving();
    try {
      if (!current.identity.filePath) {
        await window.sora.migrateTemporaryAttachments(current.identity.documentId, filePath);
      }
      const result = await window.sora.writeFileAtomic(filePath, current.sourceText, current.hasUtf8Bom);
      sessionRef.current.markSaved(result.filePath, result.fingerprint, current.sourceText);
      const settings = await window.sora.touchRecentFile(result.filePath);
      setRecentFiles(settings.recentFiles);
      const recoveryId = recoveryIdsRef.current.get(current.identity.documentId);
      if (recoveryId && sessionRef.current.snapshot.document.status === 'clean') {
        await window.sora.deleteRecoverySnapshot(recoveryId);
        recoveryIdsRef.current.delete(current.identity.documentId);
      }
      setRecoverySnapshots(await window.sora.listRecoverySnapshots());
      setExternalConflict(undefined);
      setShowConflictDiff(false);
      setOperationError(undefined);
      return true;
    } catch (error) {
      const message = errorMessage(error);
      if (current.status === 'external-conflict') sessionRef.current.markExternalConflict();
      else sessionRef.current.markSaveFailed(message);
      setOperationError(message);
      return false;
    }
  };

  const reloadExternal = async (): Promise<boolean> => {
    const currentPath = sessionRef.current.snapshot.document.identity.filePath;
    if (!currentPath || externalConflict?.deleted) return false;
    try {
      const result = await window.sora.readFile(currentPath);
      sessionRef.current.reloadExternal(result.sourceText, result.fingerprint);
      setExternalConflict(undefined);
      setShowConflictDiff(false);
      setOperationError(undefined);
      return true;
    } catch (error) {
      setOperationError(errorMessage(error));
      return false;
    }
  };

  const applySettingsState = (settings: Awaited<ReturnType<typeof window.sora.getSettings>>) => {
    setRecentFiles(settings.recentFiles);
    setLocaleState(settings.locale);
    setModeState(settings.defaultMode);
    setThemeState(settings.theme);
    setAutoSaveState(settings.autoSaveEnabled);
    setSnapshotDebounceMs(settings.snapshotDebounceMs);
    setSnapshotMaxPerDocument(settings.snapshotMaxPerDocument);
    setSnapshotRetentionDays(settings.snapshotRetentionDays);
    setTrustedRawHtmlKeys(settings.trustedRawHtmlKeys);
  };

  const updateSettings = async (patch: Parameters<typeof window.sora.updateSettings>[0]) => {
    try {
      const settings = await window.sora.updateSettings(patch);
      applySettingsState(settings);
      setOperationError(undefined);
      return settings;
    } catch (error) {
      setOperationError(errorMessage(error));
      throw error;
    }
  };

  const setMode = async (nextMode: EditorMode) => {
    setModeState(nextMode);
    try {
      await updateSettings({ defaultMode: nextMode });
    } catch {
      // The controller exposes the error banner; UI event handlers must not create an unhandled rejection.
    }
  };

  const setLocale = async (nextLocale: Locale) => {
    setLocaleState(nextLocale);
    try {
      await updateSettings({ locale: nextLocale });
    } catch {
      // The controller exposes the error banner; UI event handlers must not create an unhandled rejection.
    }
  };

  const editSourceRange = (from: number, to: number) => {
    setSourceSelection({ from, to });
    setRestoreScrollTop(undefined);
    setMode('source');
  };

  const updateSourceViewState = (next: SourceViewState) => {
    setSourceViewState((current) => current.cursorOffset === next.cursorOffset && current.scrollTop === next.scrollTop
      ? current
      : next);
  };

  const setAutoSaveEnabled = async (enabled: boolean) => {
    setAutoSaveState(enabled);
    try {
      await updateSettings({ autoSaveEnabled: enabled });
    } catch {
      // The controller exposes the error banner; UI event handlers must not create an unhandled rejection.
    }
  };

  const updateSnapshotPolicy = async (patch: Partial<{
    snapshotDebounceMs: number;
    snapshotMaxPerDocument: number;
    snapshotRetentionDays: number;
  }>) => {
    if (patch.snapshotDebounceMs !== undefined) setSnapshotDebounceMs(patch.snapshotDebounceMs);
    if (patch.snapshotMaxPerDocument !== undefined) setSnapshotMaxPerDocument(patch.snapshotMaxPerDocument);
    if (patch.snapshotRetentionDays !== undefined) setSnapshotRetentionDays(patch.snapshotRetentionDays);
    try {
      await updateSettings(patch);
    } catch {
      // The controller exposes the error banner; UI event handlers must not create an unhandled rejection.
    }
  };

  const trustCurrentRawHtml = async (): Promise<boolean> => {
    const key = rawHtmlTrustKey(sessionRef.current.snapshot.document);
    if (!key || sessionRef.current.snapshot.document.status !== 'clean') {
      setOperationError(t('error.rawHtmlTrust'));
      return false;
    }
    try {
      const settings = await window.sora.trustRawHtmlDocument(key);
      setTrustedRawHtmlKeys(settings.trustedRawHtmlKeys);
      setOperationError(undefined);
      return true;
    } catch (error) {
      setOperationError(errorMessage(error));
      return false;
    }
  };

  const revokeCurrentRawHtml = async (): Promise<boolean> => {
    const key = rawHtmlTrustKey(sessionRef.current.snapshot.document);
    if (!key) return false;
    try {
      const settings = await window.sora.revokeRawHtmlDocument(key);
      setTrustedRawHtmlKeys(settings.trustedRawHtmlKeys);
      return true;
    } catch (error) {
      setOperationError(errorMessage(error));
      return false;
    }
  };

  const handleCloseRequest = async () => {
    const current = sessionRef.current.snapshot;
    let allowClose = true;
    if (isUnsaved(current)) {
      const saveChanges = window.confirm(t('confirm.closeSave'));
      if (saveChanges) {
        allowClose = await saveDocument();
      } else {
        allowClose = window.confirm(t('confirm.closeDiscard'));
      }
    }
    if (allowClose) allowUnloadRef.current = true;
    await window.sora.respondToClose(allowClose);
  };

  const handleCloseRequestRef = useRef(handleCloseRequest);
  handleCloseRequestRef.current = handleCloseRequest;

  useEffect(() => window.sora.onCloseRequest(() => {
    void handleCloseRequestRef.current();
  }), []);

  const exportHtml = async (): Promise<boolean> => {
    try {
      const result = await renderMarkdown(sessionRef.current.snapshot.document.sourceText, {
        allowRawHtml: snapshot.document.status === 'clean'
          && !!rawHtmlTrustKey(snapshot.document)
          && trustedRawHtmlKeys.includes(rawHtmlTrustKey(snapshot.document)!),
      });
      const currentPath = sessionRef.current.snapshot.document.identity.filePath;
      const baseName = currentPath?.split(/[\\/]/).at(-1)?.replace(/\.[^.]+$/, '') ?? 'untitled';
      const filePath = await window.sora.saveFileDialog(`${baseName}.html`, 'html');
      if (!filePath) return false;
      const html = `<!doctype html>\n<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${baseName}</title><style>body{max-width:860px;margin:40px auto;padding:0 24px;font:16px/1.8 system-ui,sans-serif}pre{overflow:auto;padding:16px;background:#f4f6f8;border-radius:8px}img{max-width:100%}</style></head><body>${result.html}</body></html>`;
      await window.sora.writeFileAtomic(filePath, html);
      setOperationError(undefined);
      return true;
    } catch (error) {
      setOperationError(errorMessage(error));
      return false;
    }
  };

  const exportDiagnostics = async (): Promise<boolean> => {
    try {
      const content = await window.sora.exportDiagnostics();
      const filePath = await window.sora.saveFileDialog('sorawriter-diagnostics.json', 'diagnostics');
      if (!filePath) return false;
      await window.sora.writeFileAtomic(filePath, JSON.stringify({ exportedAt: new Date().toISOString(), logs: content }, null, 2));
      return true;
    } catch (error) {
      setOperationError(errorMessage(error));
      return false;
    }
  };

  const checkForUpdates = async () => {
    try {
      const result = await window.sora.checkForUpdates();
      setUpdateInfo(result ?? undefined);
      if (!result) setOperationError(t('error.noStableUpdate'));
    } catch (error) {
      setOperationError(errorMessage(error));
    }
  };

  const installUpdate = async (): Promise<boolean> => {
    const selectedUpdate = updateInfo;
    if (!selectedUpdate?.installer) return false;
    if (isUnsaved(sessionRef.current.snapshot) && !await saveDocument()) return false;
    try {
      const started = await window.sora.installUpdate(selectedUpdate.version);
      if (!started) return false;
      setOperationError(undefined);
      return true;
    } catch (error) {
      setOperationError(errorMessage(error));
      return false;
    }
  };

  const setTheme = async (nextTheme: 'system' | 'light' | 'dark') => {
    setThemeState(nextTheme);
    try {
      await updateSettings({ theme: nextTheme });
    } catch {
      // The controller exposes the error banner; UI event handlers must not create an unhandled rejection.
    }
  };

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const restoreRecovery = (recovery: RecoverySnapshot) => {
    if (!confirmDiscard()) return;
    const recoveredDocumentId = /^[a-zA-Z0-9_-]{1,100}$/.test(recovery.documentId)
      ? recovery.documentId
      : undefined;
    sessionRef.current.recoverAsNew(recovery.sourceText, recoveredDocumentId);
    recoveryIdsRef.current.set(sessionRef.current.snapshot.document.identity.documentId, recovery.recoveryId);
    const cursorOffset = Math.max(0, Math.min(recovery.cursorOffset ?? 0, recovery.sourceText.length));
    const scrollTop = typeof recovery.scrollTop === 'number' ? Math.max(0, recovery.scrollTop) : undefined;
    setSourceSelection({ from: cursorOffset, to: cursorOffset });
    setSourceViewState({ cursorOffset, scrollTop: scrollTop ?? 0 });
    setRestoreScrollTop(scrollTop);
    setMode('source');
    setOperationError(undefined);
  };

  const deleteRecovery = async (recoveryId: string) => {
    try {
      await window.sora.deleteRecoverySnapshot(recoveryId);
      setRecoverySnapshots(await window.sora.listRecoverySnapshots());
      setOperationError(undefined);
    } catch (error) {
      setOperationError(errorMessage(error));
    }
  };

  const insertImage = async () => {
    const current = sessionRef.current.snapshot.document;
    try {
      const result = await window.sora.chooseAndCopyAttachment(current.identity.filePath, current.identity.documentId);
      if (!result) return;
      appendImageReference(result.relativePath, 'toolbar');
    } catch (error) {
      setOperationError(errorMessage(error));
    }
  };

  const appendImageReference = (relativePath: string, source: TransactionOrigin) => {
    const altText = relativePath.split('/').at(-1)?.replace(/\.[^.]+$/, '') ?? 'image';
    sessionRef.current.applyText(
      `${sessionRef.current.snapshot.document.sourceText}\n\n![${altText}](${relativePath})\n`,
      source,
    );
  };

  const insertImageBytes = async (bytes: Uint8Array, fileName: string, mimeType: string): Promise<boolean> => {
    const current = sessionRef.current.snapshot.document;
    try {
      const result = await window.sora.copyAttachmentBytes(
        bytes,
        fileName,
        mimeType,
        current.identity.filePath,
        current.identity.documentId,
      );
      appendImageReference(result.relativePath, 'image');
      return true;
    } catch (error) {
      setOperationError(errorMessage(error));
      return false;
    }
  };

  const insertImageFile = async (file: File): Promise<boolean> => {
    try {
      const sourcePath = await window.sora.getDroppedImagePath(file);
      if (sourcePath) {
        const current = sessionRef.current.snapshot.document;
        const result = await window.sora.copyAttachmentFromPath(
          sourcePath,
          current.identity.filePath,
          current.identity.documentId,
        );
        appendImageReference(result.relativePath, 'image');
        return true;
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      return await insertImageBytes(bytes, file.name || 'image', file.type);
    } catch (error) {
      setOperationError(errorMessage(error));
      return false;
    }
  };

  const insertClipboardImage = async (): Promise<boolean> => {
    try {
      const image = await window.sora.readClipboardImage();
      if (!image) return false;
      return await insertImageBytes(image.bytes, image.fileName, image.mimeType);
    } catch (error) {
      setOperationError(errorMessage(error));
      return false;
    }
  };

  const toggleTaskItem = (task: MarkdownTaskItem, checked: boolean): boolean => {
    const currentSource = sessionRef.current.snapshot.document.sourceText;
    const nextSource = updateTaskItemMarker(currentSource, task, checked);
    if (nextSource === undefined) return false;
    if (nextSource === currentSource) return true;
    return Boolean(sessionRef.current.applyText(nextSource, 'inline'));
  };

  return {
    snapshot,
    mode,
    setMode,
    locale,
    setLocale,
    updateSettings,
    t,
    sourceSelection,
    restoreScrollTop,
    updateSourceViewState,
    editSourceRange,
    operationError,
    clearOperationError: () => setOperationError(undefined),
    newDocument,
    openDocument,
    openDroppedFile,
    insertImageFile,
    insertClipboardImage,
    toggleTaskItem,
    openDocumentPath,
    openRecentDocumentPath,
    saveDocument,
    saveAsDocument,
    reloadExternal,
    externalConflict,
    showConflictDiff,
    setShowConflictDiff,
    exportHtml,
    exportDiagnostics,
    checkForUpdates,
    installUpdate,
    updateInfo,
    clearUpdateInfo: () => setUpdateInfo(undefined),
    allowRawHtml: snapshot.document.status === 'clean'
      && !!rawHtmlTrustKey(snapshot.document)
      && trustedRawHtmlKeys.includes(rawHtmlTrustKey(snapshot.document)!),
    trustCurrentRawHtml,
    revokeCurrentRawHtml,
    theme,
    setTheme,
    autoSaveEnabled,
    setAutoSaveEnabled,
    snapshotDebounceMs,
    snapshotMaxPerDocument,
    snapshotRetentionDays,
    updateSnapshotPolicy,
    insertImage,
    recentFiles,
    recoverySnapshots,
    restoreRecovery,
    deleteRecovery,
    applySourceText: (sourceText: string) => sessionRef.current.applyText(sourceText, 'source'),
    undo: () => sessionRef.current.undo(),
    redo: () => sessionRef.current.redo(),
  };
}

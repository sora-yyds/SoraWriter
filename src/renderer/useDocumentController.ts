import { useEffect, useRef, useState } from 'react';
import {
  createNewDocument,
  DocumentSession,
  type DocumentSnapshot,
  type SourceDocument,
} from '../core/document.js';
import type { RecoverySnapshot } from '../platform/recovery.js';
import type { RecentFile } from '../platform/settings.js';

export type EditorMode = 'source' | 'split' | 'live';

const createDocumentId = (): string => globalThis.crypto.randomUUID();

const isUnsaved = (snapshot: DocumentSnapshot): boolean =>
  ['dirty', 'saving', 'save-failed', 'external-conflict'].includes(snapshot.document.status);

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : '发生了未知错误。';

export function useDocumentController() {
  const sessionRef = useRef(new DocumentSession(createNewDocument(createDocumentId())));
  const [snapshot, setSnapshot] = useState(() => sessionRef.current.snapshot);
  const [mode, setMode] = useState<EditorMode>('split');
  const [operationError, setOperationError] = useState<string>();
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);
  const [recoverySnapshots, setRecoverySnapshots] = useState<RecoverySnapshot[]>([]);
  const recoveryIdsRef = useRef(new Map<string, string>());

  useEffect(() => sessionRef.current.subscribe(setSnapshot), []);

  useEffect(() => {
    void window.sora.getSettings().then((settings) => {
      setRecentFiles(settings.recentFiles);
      setMode(settings.defaultMode);
    });
    void window.sora.listRecoverySnapshots().then(setRecoverySnapshots);
  }, []);

  useEffect(() => {
    const { document } = snapshot;
    if (!isUnsaved(snapshot) || !document.sourceText) return undefined;
    const timer = window.setTimeout(() => {
      void window.sora.saveRecoverySnapshot({
        recoveryId: recoveryIdsRef.current.get(document.identity.documentId),
        documentId: document.identity.documentId,
        filePath: document.identity.filePath,
        sourceText: document.sourceText,
        savedFingerprint: document.version,
      }).then((savedSnapshot) => {
        recoveryIdsRef.current.set(document.identity.documentId, savedSnapshot.recoveryId);
      }).catch((error) => setOperationError(errorMessage(error)));
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [snapshot.document.identity.documentId, snapshot.document.identity.filePath, snapshot.document.sourceText, snapshot.document.status, snapshot.document.version]);

  useEffect(() => {
    const filePath = snapshot.document.identity.filePath;
    if (!filePath) return undefined;
    let active = true;
    const unsubscribe = window.sora.onFileChanged((event) => {
      if (!active || event.filePath !== filePath) return;
      void window.sora.readFile(filePath).then((result) => {
        if (!active || result.fingerprint.contentHash === sessionRef.current.snapshot.document.version.contentHash) {
          return;
        }
        const current = sessionRef.current.snapshot.document;
        if (current.status === 'clean') {
          sessionRef.current.reloadExternal(result.sourceText, result.fingerprint);
        } else {
          sessionRef.current.markExternalConflict();
        }
      }).catch((error) => setOperationError(errorMessage(error)));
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
      if (!isUnsaved(snapshot)) return;
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [snapshot]);

  const replaceCurrentDocument = (document: SourceDocument) => {
    sessionRef.current.load(document);
    setOperationError(undefined);
  };

  const confirmDiscard = (): boolean =>
    !isUnsaved(snapshot) || window.confirm('当前文档有未保存修改，确定要放弃这些修改吗？');

  const newDocument = () => {
    if (!confirmDiscard()) return;
    replaceCurrentDocument(createNewDocument(createDocumentId()));
  };

  const openDocumentPath = async (filePath: string): Promise<boolean> => {
    if (!confirmDiscard()) return false;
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

  const openDocument = async () => {
    const filePath = await window.sora.openFileDialog();
    if (filePath) await openDocumentPath(filePath);
  };

  const openDocumentPathRef = useRef(openDocumentPath);
  openDocumentPathRef.current = openDocumentPath;

  useEffect(() => window.sora.onOpenFileRequest((filePath) => {
    void openDocumentPathRef.current(filePath);
  }), []);

  const saveDocument = async (): Promise<boolean> => {
    const current = sessionRef.current.snapshot.document;
    const filePath =
      current.identity.filePath ?? (await window.sora.saveFileDialog('untitled.md'));
    if (!filePath) return false;

    sessionRef.current.markSaving();
    try {
      const result = await window.sora.writeFileAtomic(
        filePath,
        current.sourceText,
        current.hasUtf8Bom,
      );
      sessionRef.current.markSaved(result.filePath, result.fingerprint);
      const settings = await window.sora.touchRecentFile(result.filePath);
      setRecentFiles(settings.recentFiles);
      const recoveryId = recoveryIdsRef.current.get(current.identity.documentId);
      if (recoveryId) {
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

  const restoreRecovery = (recovery: RecoverySnapshot) => {
    if (!confirmDiscard()) return;
    sessionRef.current.recoverAsNew(recovery.sourceText);
    recoveryIdsRef.current.set(sessionRef.current.snapshot.document.identity.documentId, recovery.recoveryId);
    setMode('source');
    setOperationError(undefined);
  };

  const deleteRecovery = async (recoveryId: string) => {
    await window.sora.deleteRecoverySnapshot(recoveryId);
    setRecoverySnapshots(await window.sora.listRecoverySnapshots());
  };

  const insertImage = async () => {
    const filePath = sessionRef.current.snapshot.document.identity.filePath;
    if (!filePath) {
      setOperationError('请先保存文档，再插入图片附件。');
      return;
    }
    try {
      const result = await window.sora.chooseAndCopyAttachment(filePath);
      if (!result) return;
      const altText = result.relativePath.split('/').at(-1)?.replace(/\.[^.]+$/, '') ?? 'image';
      sessionRef.current.applyText(
        `${sessionRef.current.snapshot.document.sourceText}\n\n![${altText}](${result.relativePath})\n`,
        'toolbar',
      );
    } catch (error) {
      setOperationError(errorMessage(error));
    }
  };

  return {
    snapshot,
    mode,
    setMode,
    operationError,
    clearOperationError: () => setOperationError(undefined),
    newDocument,
    openDocument,
    openDocumentPath,
    saveDocument,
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

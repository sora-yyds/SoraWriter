import { useEffect, useRef, useState } from 'react';
import {
  createNewDocument,
  DocumentSession,
  type DocumentSnapshot,
  type SourceDocument,
} from '../core/document.js';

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

  useEffect(() => sessionRef.current.subscribe(setSnapshot), []);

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

  const openDocument = async () => {
    const filePath = await window.sora.openFileDialog();
    if (!filePath || !confirmDiscard()) return;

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
    } catch (error) {
      setOperationError(errorMessage(error));
    }
  };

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
      setOperationError(undefined);
      return true;
    } catch (error) {
      const message = errorMessage(error);
      sessionRef.current.markSaveFailed(message);
      setOperationError(message);
      return false;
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
    saveDocument,
    applySourceText: (sourceText: string) => sessionRef.current.applyText(sourceText, 'source'),
    undo: () => sessionRef.current.undo(),
    redo: () => sessionRef.current.redo(),
  };
}

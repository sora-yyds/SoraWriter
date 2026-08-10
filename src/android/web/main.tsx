import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import 'highlight.js/styles/github.css';
import 'katex/dist/katex.min.css';
import {
  createNewDocument,
  DocumentSession,
  renderMarkdown,
  type SourceDocument,
} from '../../core/index.js';
import {
  createMobileRecoveredDocument,
  isLosslessUtf8Text,
  isMobileDocumentUnsaved,
  mobileLineEndingOf,
  parseMobileRecovery,
  type MobileRecoverySnapshot,
} from '../mobile-document.js';
import {
  requireNativeBridge,
  type MobileErrorPayload,
  type MobileFilePayload,
  type SoraAndroidCallbacks,
} from './native-bridge.js';
import './styles.css';

type MobileMode = 'source' | 'preview';

const createDocumentId = (): string =>
  globalThis.crypto?.randomUUID?.() ?? `mobile-${Date.now()}-${Math.random().toString(16).slice(2)}`;

const parsePayload = <Value,>(payloadJson: string): Value => JSON.parse(payloadJson) as Value;

function AndroidValidationApp() {
  const session = useMemo(() => new DocumentSession(createNewDocument(createDocumentId())), []);
  const [snapshot, setSnapshot] = useState(() => session.snapshot);
  const [displayName, setDisplayName] = useState('未命名.md');
  const [mode, setMode] = useState<MobileMode>('source');
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewPending, setPreviewPending] = useState(false);
  const [operationError, setOperationError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [cursor, setCursor] = useState({ start: 0, end: 0 });
  const [scrollTop, setScrollTop] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const snapshotRef = useRef(snapshot);
  const displayNameRef = useRef(displayName);
  const cursorRef = useRef(cursor);
  const scrollTopRef = useRef(scrollTop);
  snapshotRef.current = snapshot;
  displayNameRef.current = displayName;
  cursorRef.current = cursor;
  scrollTopRef.current = scrollTop;

  const saveRecoverySnapshot = () => {
    const current = snapshotRef.current;
    if (!isMobileDocumentUnsaved(current)) return;
    const nativeBridge = window.SoraNative;
    if (!nativeBridge) return;
    const recovery: MobileRecoverySnapshot = {
      schemaVersion: 1,
      sourceText: current.document.sourceText,
      savedSourceText: current.savedSourceText,
      documentUri: current.document.identity.filePath,
      displayName: displayNameRef.current,
      hasUtf8Bom: current.document.hasUtf8Bom,
      cursorStart: cursorRef.current.start,
      cursorEnd: cursorRef.current.end,
      scrollTop: scrollTopRef.current,
      updatedAt: Date.now(),
    };
    try {
      nativeBridge.saveSnapshot(JSON.stringify(recovery));
    } catch {
      // App shutdown can detach the bridge while the page is being hidden.
    }
  };

  useEffect(() => session.subscribe(setSnapshot), [session]);

  useEffect(() => {
    const recovery = parseMobileRecovery(requireNativeBridge().loadSnapshot());
    if (!recovery || recovery.sourceText === recovery.savedSourceText) return;
    session.load(createMobileRecoveredDocument(recovery, createDocumentId()), recovery.savedSourceText);
    setDisplayName(recovery.displayName);
    setCursor({ start: recovery.cursorStart, end: recovery.cursorEnd });
    setScrollTop(recovery.scrollTop);
  }, [session]);

  useEffect(() => {
    if (mode !== 'preview') return undefined;
    const abortController = new AbortController();
    const timer = window.setTimeout(() => {
      setPreviewPending(true);
      void renderMarkdown(snapshot.document.sourceText, { signal: abortController.signal })
        .then((result) => {
          setPreviewHtml(result.html);
          setOperationError(undefined);
        })
        .catch((error: unknown) => {
          if (error instanceof Error && error.name === 'AbortError') return;
          setOperationError(error instanceof Error ? error.message : String(error));
        })
        .finally(() => {
          if (!abortController.signal.aborted) setPreviewPending(false);
        });
    }, 180);
    return () => {
      window.clearTimeout(timer);
      abortController.abort();
    };
  }, [mode, snapshot.document.sourceText]);

  useEffect(() => {
    const callbacks: SoraAndroidCallbacks = {
      receiveOpen(payloadJson) {
        const payload = parsePayload<Required<MobileFilePayload>>(payloadJson);
        session.load({
          identity: { documentId: payload.uri, filePath: payload.uri },
          sourceText: payload.sourceText,
          status: 'clean',
          version: { modifiedTimeMs: payload.modifiedTimeMs },
          encoding: 'utf-8',
          hasUtf8Bom: payload.hasUtf8Bom,
          lineEnding: mobileLineEndingOf(payload.sourceText),
        });
        setDisplayName(payload.displayName);
        setCursor({ start: 0, end: 0 });
        setScrollTop(0);
        setOperationError(undefined);
        setBusy(false);
      },
      receiveSave(payloadJson) {
        const payload = parsePayload<MobileFilePayload>(payloadJson);
        const current = session.snapshot.document;
        session.markSaved(payload.uri, { modifiedTimeMs: payload.modifiedTimeMs }, current.sourceText);
        setDisplayName(payload.displayName);
        setOperationError(undefined);
        setBusy(false);
        requireNativeBridge().clearSnapshot();
      },
      receiveSaveCancelled() {
        setBusy(false);
      },
      receiveError(payloadJson) {
        const payload = parsePayload<MobileErrorPayload>(payloadJson);
        if (payload.operation === 'save') session.markSaveFailed(payload.message);
        setOperationError(payload.message);
        setBusy(false);
      },
      requestBack() {
        if (!isMobileDocumentUnsaved(session.snapshot) || window.confirm('当前文档尚未保存。确定退出吗？')) {
          requireNativeBridge().finishApp();
        }
      },
    };
    window.soraAndroid = callbacks;
    return () => {
      delete window.soraAndroid;
    };
  }, [session]);

  useEffect(() => {
    if (!isMobileDocumentUnsaved(snapshot)) return undefined;
    const timer = window.setTimeout(() => {
      saveRecoverySnapshot();
    }, 1_000);
    return () => window.clearTimeout(timer);
  }, [cursor.end, cursor.start, displayName, scrollTop, snapshot]);

  useEffect(() => {
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') saveRecoverySnapshot();
    };
    document.addEventListener('visibilitychange', flushWhenHidden);
    window.addEventListener('pagehide', saveRecoverySnapshot);
    return () => {
      document.removeEventListener('visibilitychange', flushWhenHidden);
      window.removeEventListener('pagehide', saveRecoverySnapshot);
    };
  }, []);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || mode !== 'source') return;
    textarea.setSelectionRange(cursor.start, cursor.end);
  }, [cursor.end, cursor.start, mode]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || mode !== 'source') return;
    textarea.scrollTop = Math.max(0, scrollTop);
  }, [mode, scrollTop]);

  const confirmDiscard = (): boolean =>
    !isMobileDocumentUnsaved(session.snapshot) || window.confirm('当前文档尚未保存。确定放弃更改吗？');

  const newDocument = () => {
    if (!confirmDiscard()) return;
    session.load(createNewDocument(createDocumentId()));
    setDisplayName('未命名.md');
    setCursor({ start: 0, end: 0 });
    setScrollTop(0);
    setMode('source');
    setOperationError(undefined);
    requireNativeBridge().clearSnapshot();
  };

  const openDocument = () => {
    if (!confirmDiscard()) return;
    setBusy(true);
    setOperationError(undefined);
    requireNativeBridge().openDocument();
  };

  const saveDocument = () => {
    const current = session.snapshot.document;
    if (!isLosslessUtf8Text(current.sourceText)) {
      setOperationError('文档包含无法无损保存的 Unicode 字符；原文未写入。');
      return;
    }
    setBusy(true);
    setOperationError(undefined);
    requireNativeBridge().saveDocument(
      current.sourceText,
      current.identity.filePath ?? '',
      displayName || '未命名.md',
      current.hasUtf8Bom,
    );
  };

  const statusLabel: Record<SourceDocument['status'], string> = {
    new: '新文档',
    dirty: '未保存',
    saving: '正在保存',
    clean: '已保存',
    'save-failed': '保存失败',
    'external-conflict': '外部冲突',
    'recovery-available': '可恢复',
    'read-only': '只读',
  };

  return (
    <div className="mobile-shell">
      <header>
        <div>
          <strong>SoraWriter</strong>
          <span>{displayName}</span>
        </div>
        <nav aria-label="文档操作">
          <button type="button" disabled={busy} onClick={newDocument}>新建</button>
          <button type="button" disabled={busy} onClick={openDocument}>打开</button>
          <button type="button" disabled={busy} onClick={saveDocument}>保存</button>
          <button type="button" disabled={busy || snapshot.undoDepth === 0} onClick={() => session.undo()}>撤销</button>
          <button type="button" disabled={busy || snapshot.redoDepth === 0} onClick={() => session.redo()}>重做</button>
        </nav>
        <div className="mode-switch" role="group" aria-label="查看模式">
          <button type="button" className={mode === 'source' ? 'active' : ''} onClick={() => setMode('source')}>Source</button>
          <button type="button" className={mode === 'preview' ? 'active' : ''} onClick={() => setMode('preview')}>Preview</button>
        </div>
      </header>

      {operationError ? <div className="error" role="alert">{operationError}</div> : null}

      <main>
        {mode === 'source' ? (
          <textarea
            ref={textareaRef}
            aria-label="Markdown 源码"
            disabled={busy}
            spellCheck={false}
            value={snapshot.document.sourceText}
            onChange={(event) => {
              session.applyText(event.target.value, 'source');
              setCursor({ start: event.target.selectionStart, end: event.target.selectionEnd });
            }}
            onSelect={(event) => {
              const target = event.currentTarget;
              setCursor({ start: target.selectionStart, end: target.selectionEnd });
            }}
            onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
          />
        ) : (
          <article className="preview" aria-label="Markdown 预览">
            {previewPending ? <p className="pending">正在渲染…</p> : null}
            <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
          </article>
        )}
      </main>

      <footer>
        <span>{busy ? '正在处理…' : statusLabel[snapshot.document.status]}</span>
        <span>{snapshot.document.lineEnding.toUpperCase()} · UTF-8{snapshot.document.hasUtf8Bom ? ' BOM' : ''}</span>
        <span>Android 技术验证</span>
      </footer>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AndroidValidationApp />
  </React.StrictMode>,
);

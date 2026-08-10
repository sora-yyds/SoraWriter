import { useEffect, useMemo, useRef, useState } from 'react';
import { SourceEditor } from './SourceEditor.js';
import { InlineEditor } from '../editor/InlineEditor.js';
import { MarkdownPreview } from './MarkdownPreview.js';
import { useMarkdownPreview } from './useMarkdownPreview.js';
import { type EditorMode, useDocumentController } from './useDocumentController.js';
import { createCommandRegistry } from '../ui/commands.js';

const displayName = (filePath: string | undefined, fallback: string): string =>
  filePath?.split(/[\\/]/).at(-1) ?? fallback;

export function App() {
  const [appInfo, setAppInfo] = useState<{ name: string; version: string }>();
  const [recoveryPreviewId, setRecoveryPreviewId] = useState<string>();
  const controller = useDocumentController();
  const controllerRef = useRef(controller);
  controllerRef.current = controller;
  const { document, undoDepth, redoDepth } = controller.snapshot;
  const t = controller.t;
  const isImageFile = (file: File): boolean => file.type.startsWith('image/')
    || /\.(?:gif|jpe?g|png|svg|webp)$/i.test(file.name);
  const commands = useMemo(() => createCommandRegistry({
    newDocument: () => controllerRef.current.newDocument(),
    openDocument: () => controllerRef.current.openDocument(),
    saveDocument: () => controllerRef.current.saveDocument(),
    saveAsDocument: () => controllerRef.current.saveAsDocument(),
    insertImage: () => controllerRef.current.insertImage(),
    exportHtml: () => controllerRef.current.exportHtml(),
    exportDiagnostics: () => controllerRef.current.exportDiagnostics(),
    checkForUpdates: () => controllerRef.current.checkForUpdates(),
    undo: () => controllerRef.current.undo(),
    redo: () => controllerRef.current.redo(),
  }), []);
  const modeLabels: Record<EditorMode, string> = {
    source: t('mode.source'),
    split: t('mode.split'),
    live: t('mode.live'),
  };
  const statusLabels = {
    new: t('status.new'),
    dirty: t('status.dirty'),
    saving: t('status.saving'),
    clean: t('status.clean'),
    'save-failed': t('status.saveFailed'),
    'external-conflict': t('status.externalConflict'),
    'recovery-available': t('status.recoveryAvailable'),
    'read-only': t('status.readOnly'),
  } as const;
  const {
    result: previewResult,
    pending: previewPending,
    error: previewError,
    deferred: previewDeferred,
    needsRefresh: previewNeedsRefresh,
    refresh: refreshPreview,
  } = useMarkdownPreview(document.sourceText, { allowRawHtml: controller.allowRawHtml });

  const welcomePage = document.status === 'new' && document.sourceText.length === 0 ? (
    <div className="welcome-page">
      <p className="eyebrow">{t('welcome.eyebrow')}</p>
      <h1>{t('welcome.title')}</h1>
      <p>{t('welcome.description')}</p>
      <div className="welcome-actions">
        <button type="button" onClick={() => void controller.openDocument()}>{t('welcome.open')}</button>
        <button type="button" onClick={controller.newDocument}>{t('welcome.new')}</button>
      </div>
      {controller.recentFiles.length ? (
        <div className="welcome-recent">
          <h2>{t('welcome.recent')}</h2>
          {controller.recentFiles.slice(0, 8).map((recent) => (
            <button key={recent.filePath} type="button" onClick={() => void controller.openRecentDocumentPath(recent.filePath)}>
              {recent.filePath.split(/[\\/]/).at(-1)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  ) : null;

  useEffect(() => {
    void window.sora.getAppInfo().then(setAppInfo);
  }, []);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      const commandId = commands.commandForShortcut({
        key: event.key,
        ctrlOrMeta: event.ctrlKey || event.metaKey,
        shift: event.shiftKey,
        isComposing: event.isComposing,
      });
      if (!commandId) return;
      event.preventDefault();
      void commands.execute(commandId);
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [commands]);

  useEffect(() => window.sora.onCommand((commandId) => {
    void commands.execute(commandId);
  }), [commands]);

  useEffect(() => {
    const handleError = (event: ErrorEvent) => {
      void window.sora.logDiagnostic('error', event.message);
    };
    const handleRejection = (event: PromiseRejectionEvent) => {
      void window.sora.logDiagnostic('error', 'Unhandled promise rejection.', {
        reason: String(event.reason),
      });
    };
    window.addEventListener('error', handleError);
    window.addEventListener('unhandledrejection', handleRejection);
    return () => {
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleRejection);
    };
  }, []);

  return (
    <div
      className="app-shell"
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(event) => {
        event.preventDefault();
        const file = event.dataTransfer.files[0];
        if (!file) return;
        if (isImageFile(file)) void controller.insertImageFile(file);
        else void controller.openDroppedFile(file);
      }}
      onPasteCapture={(event) => {
        const item = [...event.clipboardData.items].find((candidate) => candidate.kind === 'file' && candidate.type.startsWith('image/'));
        const file = item?.getAsFile() ?? [...event.clipboardData.files].find(isImageFile);
        if (!file) {
          if ([...event.clipboardData.types].some((type) => type.startsWith('text/'))) return;
          event.preventDefault();
          void controller.insertClipboardImage();
          return;
        }
        event.preventDefault();
        void controller.insertImageFile(file);
      }}
    >
      <header className="topbar">
        <div className="brand">
          <strong>SoraWriter</strong>
          <span>{displayName(document.identity.filePath, t('document.untitled'))}</span>
        </div>
        <nav className="toolbar" aria-label={t('toolbar.aria')}>
          <button type="button" onClick={() => void commands.execute('new-document')}>{t('toolbar.new')}</button>
          <button type="button" onClick={() => void commands.execute('open-document')}>{t('toolbar.open')}</button>
          <button type="button" onClick={() => void commands.execute('save-document')}>{t('toolbar.save')}</button>
          <button type="button" onClick={() => void commands.execute('save-as-document')}>{t('toolbar.saveAs')}</button>
          <button type="button" onClick={() => void commands.execute('insert-image')}>{t('toolbar.insertImage')}</button>
          <button type="button" onClick={() => void commands.execute('export-html')}>{t('toolbar.exportHtml')}</button>
          <button type="button" onClick={() => void commands.execute('export-diagnostics')}>{t('toolbar.exportDiagnostics')}</button>
          <button type="button" onClick={() => void commands.execute('check-updates')}>{t('toolbar.checkUpdates')}</button>
          <span className="toolbar-divider" />
          <button type="button" disabled={undoDepth === 0} onClick={() => void commands.execute('undo')}>{t('toolbar.undo')}</button>
          <button type="button" disabled={redoDepth === 0} onClick={() => void commands.execute('redo')}>{t('toolbar.redo')}</button>
        </nav>
        <div className="mode-switch" role="group" aria-label={t('mode.aria')}>
          {(Object.keys(modeLabels) as EditorMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`mode-button ${controller.mode === mode ? 'mode-button-active' : ''}`}
              onClick={() => controller.setMode(mode)}
            >
              {modeLabels[mode]}
            </button>
          ))}
        </div>
      </header>

      {controller.operationError ? (
        <div className="error-banner" role="alert">
          <span>{controller.operationError}</span>
          <button type="button" onClick={controller.clearOperationError}>{t('update.close')}</button>
        </div>
      ) : null}

      {controller.recoverySnapshots.length ? (
        <section className="recovery-panel" aria-label={t('recovery.title')}>
          <div className="recovery-panel-heading">
            <strong>{t('recovery.title')}</strong>
            <span>{t('recovery.found', { time: new Date(controller.recoverySnapshots[0]!.updatedAt).toLocaleString(controller.locale) })}</span>
          </div>
          <div className="recovery-list">
            {controller.recoverySnapshots.map((recovery) => {
              const name = recovery.filePath?.split(/[\\/]/).at(-1) ?? recovery.documentId;
              const isPreviewing = recoveryPreviewId === recovery.recoveryId;
              return (
                <article className="recovery-item" key={recovery.recoveryId}>
                  <div className="recovery-item-meta">
                    <strong>{t('recovery.document', { name })}</strong>
                    <span>{t('recovery.updated', { time: new Date(recovery.updatedAt).toLocaleString(controller.locale) })}</span>
                  </div>
                  <div className="recovery-item-actions">
                    <button
                      type="button"
                      data-recovery-action="preview"
                      onClick={() => setRecoveryPreviewId(isPreviewing ? undefined : recovery.recoveryId)}
                    >
                      {isPreviewing ? t('recovery.closePreview') : t('recovery.preview')}
                    </button>
                    <button
                      type="button"
                      data-recovery-action="restore"
                      onClick={() => {
                        setRecoveryPreviewId(undefined);
                        controller.restoreRecovery(recovery);
                      }}
                    >
                      {t('recovery.restore')}
                    </button>
                    <button
                      type="button"
                      data-recovery-action="discard"
                      onClick={() => {
                        setRecoveryPreviewId(undefined);
                        void controller.deleteRecovery(recovery.recoveryId);
                      }}
                    >
                      {t('recovery.discard')}
                    </button>
                  </div>
                  {isPreviewing ? (
                    <pre className="recovery-preview" aria-label={t('recovery.preview')}>{recovery.sourceText}</pre>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {document.status === 'external-conflict' ? (
        <div className="conflict-banner" role="alert">
          <span>
            {controller.externalConflict?.deleted
              ? t('conflict.deleted')
              : t('conflict.modified')}
          </span>
          <button type="button" disabled={controller.externalConflict?.deleted} onClick={() => void controller.reloadExternal()}>{t('conflict.reload')}</button>
          <button type="button" onClick={() => void controller.saveAsDocument()}>{t('conflict.saveAs')}</button>
          {!controller.externalConflict?.deleted ? (
            <button type="button" onClick={() => controller.setShowConflictDiff(!controller.showConflictDiff)}>
              {controller.showConflictDiff ? t('conflict.hideDiff') : t('conflict.showDiff')}
            </button>
          ) : null}
        </div>
      ) : null}

      {controller.showConflictDiff ? (
        <section className="conflict-diff" aria-label={t('conflict.showDiff')}>
          <div>
            <h2>{t('conflict.current')}</h2>
            <pre>{document.sourceText}</pre>
          </div>
          <div>
            <h2>{t('conflict.external')}</h2>
            <pre>{controller.externalConflict?.sourceText ?? t('conflict.unavailable')}</pre>
          </div>
        </section>
      ) : null}

      {controller.updateInfo ? (
        <div className="update-banner" role="status">
          <span>{t('update.found', { version: controller.updateInfo.version, name: controller.updateInfo.name })}</span>
          {controller.updateInfo.installer ? (
            <button type="button" onClick={() => void controller.installUpdate()}>{t('update.install')}</button>
          ) : null}
          <button type="button" onClick={() => void window.sora.openExternal(controller.updateInfo!.releaseUrl)}>
            {controller.updateInfo.installer ? t('update.details') : t('update.open')}
          </button>
          <button type="button" onClick={controller.clearUpdateInfo}>{t('update.close')}</button>
        </div>
      ) : null}

      <main className={`workspace workspace-${controller.mode}`}>
        <aside className="outline-pane" aria-label={t('outline.aria')}>
          <div className="outline-heading">{t('outline.title')}</div>
          {previewResult?.outline.length ? (
            <ol>
              {previewResult.outline.map((item) => (
                <li key={item.id} style={{ paddingLeft: `${Math.max(0, item.depth - 1) * 10}px` }}>
                  <button
                    type="button"
                    onClick={() => globalThis.document
                      .querySelector(`#user-content-${item.id}`)
                      ?.scrollIntoView({ behavior: 'smooth' })}
                  >
                    {item.text || t('outline.untitled')}
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <>
              <p className="outline-empty">{t('outline.empty')}</p>
              {document.status === 'new' && controller.recentFiles.length ? (
                <div className="recent-list">
                  <div className="outline-heading">{t('outline.recent')}</div>
                  {controller.recentFiles.slice(0, 8).map((recent) => (
                    <button
                      type="button"
                      key={recent.filePath}
                      title={recent.filePath}
                      onClick={() => void controller.openRecentDocumentPath(recent.filePath)}
                    >
                      {recent.filePath.split(/[\\/]/).at(-1)}
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          )}
        </aside>
        {controller.mode !== 'live' ? (
          <section className="editor-pane" aria-label={t('source.aria')}>
            <SourceEditor
              value={document.sourceText}
              onChange={controller.applySourceText}
              selection={controller.sourceSelection}
              restoreScrollTop={controller.restoreScrollTop}
              onViewStateChange={controller.updateSourceViewState}
            />
          </section>
        ) : null}

        {controller.mode !== 'source' ? (
          <section className="preview-pane" aria-label={controller.mode === 'live' ? t('inline.aria') : t('preview.aria')}>
            {controller.mode === 'live' ? (
              <InlineEditor
                sourceText={document.sourceText}
                onSourceTextChange={controller.applySourceText}
                onEditSource={controller.editSourceRange}
                locale={controller.locale}
              />
            ) : welcomePage ? (
              welcomePage
            ) : (
              <MarkdownPreview
                result={previewResult}
                pending={previewPending}
                documentPath={document.identity.filePath}
                documentId={document.identity.documentId}
                allowRawHtml={controller.allowRawHtml}
                onTrustRawHtml={() => void controller.trustCurrentRawHtml()}
                onRevokeRawHtml={() => void controller.revokeCurrentRawHtml()}
                t={t}
                locale={controller.locale}
                error={previewError}
                deferred={previewDeferred}
                needsRefresh={previewNeedsRefresh}
                onRefresh={refreshPreview}
              />
            )}
          </section>
        ) : null}
      </main>

      <footer className="statusbar">
        <span>{statusLabels[document.status]}</span>
        <span>{document.lineEnding.toUpperCase()} · UTF-8{document.hasUtf8Bom ? ' BOM' : ''}</span>
        <label className="theme-control">
          {t('theme.label')}
          <select value={controller.theme} onChange={(event) => void controller.setTheme(event.target.value as 'system' | 'light' | 'dark')}>
            <option value="system">{t('theme.system')}</option>
            <option value="light">{t('theme.light')}</option>
            <option value="dark">{t('theme.dark')}</option>
          </select>
        </label>
        <label className="locale-control">
          {t('locale.label')}
          <select value={controller.locale} onChange={(event) => void controller.setLocale(event.target.value as 'zh-CN' | 'en-US')}>
            <option value="zh-CN">{t('locale.zh')}</option>
            <option value="en-US">{t('locale.en')}</option>
          </select>
        </label>
        <label className="autosave-control">
          <input
            type="checkbox"
            checked={controller.autoSaveEnabled}
            onChange={(event) => void controller.setAutoSaveEnabled(event.target.checked)}
          />
          {t('autosave.label')}
        </label>
        <label className="snapshot-control">
          {t('snapshot.label')}
          <select
            value={controller.snapshotDebounceMs}
            onChange={(event) => void controller.updateSnapshotPolicy({ snapshotDebounceMs: Number(event.target.value) })}
          >
            <option value={1000}>{t('snapshot.oneSecond')}</option>
            <option value={1500}>{t('snapshot.oneAndHalfSeconds')}</option>
            <option value={3000}>{t('snapshot.threeSeconds')}</option>
          </select>
          <select
            value={controller.snapshotMaxPerDocument}
            onChange={(event) => void controller.updateSnapshotPolicy({ snapshotMaxPerDocument: Number(event.target.value) })}
            aria-label={t('snapshot.countAria')}
          >
            <option value={5}>{t('snapshot.five')}</option>
            <option value={10}>{t('snapshot.ten')}</option>
            <option value={20}>{t('snapshot.twenty')}</option>
          </select>
          <select
            value={controller.snapshotRetentionDays}
            onChange={(event) => void controller.updateSnapshotPolicy({ snapshotRetentionDays: Number(event.target.value) })}
            aria-label={t('snapshot.daysAria')}
          >
            <option value={1}>{t('snapshot.oneDay')}</option>
            <option value={7}>{t('snapshot.sevenDays')}</option>
            <option value={30}>{t('snapshot.thirtyDays')}</option>
          </select>
        </label>
        <span>{appInfo ? `${appInfo.name} ${appInfo.version}` : t('app.loading')}</span>
      </footer>
    </div>
  );
}

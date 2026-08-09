import { useEffect, useState } from 'react';
import { SourceEditor } from './SourceEditor.js';
import { InlineEditor } from '../editor/InlineEditor.js';
import { MarkdownPreview } from './MarkdownPreview.js';
import { useMarkdownPreview } from './useMarkdownPreview.js';
import { type EditorMode, useDocumentController } from './useDocumentController.js';

const modeLabels: Record<EditorMode, string> = {
  source: 'Source',
  split: 'Split',
  live: 'Live',
};

const statusLabels = {
  new: '新文档',
  dirty: '未保存',
  saving: '保存中',
  clean: '已保存',
  'save-failed': '保存失败',
  'external-conflict': '外部冲突',
  'recovery-available': '可恢复',
  'read-only': '只读',
} as const;

const displayName = (filePath?: string): string =>
  filePath?.split(/[\\/]/).at(-1) ?? '未命名.md';

export function App() {
  const [appInfo, setAppInfo] = useState<{ name: string; version: string }>();
  const controller = useDocumentController();
  const { document, undoDepth, redoDepth } = controller.snapshot;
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
      <p className="eyebrow">SoraWriter 2.0</p>
      <h1>欢迎开始写作</h1>
      <p>源码是唯一持久化真相。你可以直接输入 Markdown，或打开最近文件继续工作。</p>
      <div className="welcome-actions">
        <button type="button" onClick={() => void controller.openDocument()}>打开 Markdown</button>
        <button type="button" onClick={controller.newDocument}>新建文档</button>
      </div>
      {controller.recentFiles.length ? (
        <div className="welcome-recent">
          <h2>最近文件</h2>
          {controller.recentFiles.slice(0, 8).map((recent) => (
            <button key={recent.filePath} type="button" onClick={() => void controller.openDocumentPath(recent.filePath)}>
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
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (!['s', 'n', 'o'].includes(key)) return;
      event.preventDefault();
      if (key === 's' && event.shiftKey) void controller.saveAsDocument();
      else if (key === 's') void controller.saveDocument();
      else if (key === 'n') controller.newDocument();
      else void controller.openDocument();
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [controller]);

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
        if (file) void controller.openDroppedFile(file);
      }}
    >
      <header className="topbar">
        <div className="brand">
          <strong>SoraWriter</strong>
          <span>{displayName(document.identity.filePath)}</span>
        </div>
        <nav className="toolbar" aria-label="文件和编辑操作">
          <button type="button" onClick={controller.newDocument}>新建</button>
          <button type="button" onClick={() => void controller.openDocument()}>打开</button>
          <button type="button" onClick={() => void controller.saveDocument()}>保存</button>
          <button type="button" onClick={() => void controller.insertImage()}>插入图片</button>
          <button type="button" onClick={() => void controller.exportHtml()}>导出 HTML</button>
          <button type="button" onClick={() => void controller.exportDiagnostics()}>诊断导出</button>
          <button type="button" onClick={() => void controller.checkForUpdates()}>检查更新</button>
          <span className="toolbar-divider" />
          <button type="button" disabled={undoDepth === 0} onClick={controller.undo}>撤销</button>
          <button type="button" disabled={redoDepth === 0} onClick={controller.redo}>重做</button>
        </nav>
        <div className="mode-switch" role="group" aria-label="编辑模式">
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
          <button type="button" onClick={controller.clearOperationError}>关闭</button>
        </div>
      ) : null}

      {controller.recoverySnapshots[0] ? (
        <div className="recovery-banner" role="status">
          <span>发现未完成恢复草稿（{new Date(controller.recoverySnapshots[0].updatedAt).toLocaleString()}）。</span>
          <button type="button" onClick={() => controller.restoreRecovery(controller.recoverySnapshots[0]!)}>恢复为新文档</button>
          <button type="button" onClick={() => void controller.deleteRecovery(controller.recoverySnapshots[0]!.recoveryId)}>丢弃</button>
        </div>
      ) : null}

      {document.status === 'external-conflict' ? (
        <div className="conflict-banner" role="alert">
          <span>
            {controller.externalConflict?.deleted
              ? '原文件已被删除或移动，当前版本仍保留在内存中。'
              : '原文件已被外部修改，当前版本未覆盖原文件。'}
          </span>
          <button type="button" disabled={controller.externalConflict?.deleted} onClick={() => void controller.reloadExternal()}>重新加载外部版本</button>
          <button type="button" onClick={() => void controller.saveAsDocument()}>另存为当前版本</button>
          {!controller.externalConflict?.deleted ? (
            <button type="button" onClick={() => controller.setShowConflictDiff(!controller.showConflictDiff)}>
              {controller.showConflictDiff ? '关闭差异' : '查看只读差异'}
            </button>
          ) : null}
        </div>
      ) : null}

      {controller.showConflictDiff ? (
        <section className="conflict-diff" aria-label="只读差异视图">
          <div>
            <h2>当前版本（未保存）</h2>
            <pre>{document.sourceText}</pre>
          </div>
          <div>
            <h2>外部版本（只读）</h2>
            <pre>{controller.externalConflict?.sourceText ?? '外部文件不可用。'}</pre>
          </div>
        </section>
      ) : null}

      {controller.updateInfo ? (
        <div className="update-banner" role="status">
          <span>发现 SoraWriter {controller.updateInfo.version}：{controller.updateInfo.name}</span>
          <button type="button" onClick={() => void window.sora.openExternal(controller.updateInfo!.releaseUrl)}>打开 Release</button>
          <button type="button" onClick={controller.clearUpdateInfo}>关闭</button>
        </div>
      ) : null}

      <main className={`workspace workspace-${controller.mode}`}>
        <aside className="outline-pane" aria-label="文档大纲">
          <div className="outline-heading">大纲</div>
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
                    {item.text || '未命名标题'}
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <>
              <p className="outline-empty">输入标题后显示</p>
              {document.status === 'new' && controller.recentFiles.length ? (
                <div className="recent-list">
                  <div className="outline-heading">最近文件</div>
                  {controller.recentFiles.slice(0, 8).map((recent) => (
                    <button
                      type="button"
                      key={recent.filePath}
                      title={recent.filePath}
                      onClick={() => void controller.openDocumentPath(recent.filePath)}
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
          <section className="editor-pane" aria-label="Markdown 源码编辑器">
            <SourceEditor
              value={document.sourceText}
              onChange={controller.applySourceText}
              selection={controller.sourceSelection}
            />
          </section>
        ) : null}

        {controller.mode !== 'source' ? (
          <section className="preview-pane" aria-label={controller.mode === 'live' ? '内联编辑器' : '预览'}>
            {controller.mode === 'live' ? (
              <InlineEditor
                sourceText={document.sourceText}
                onSourceTextChange={controller.applySourceText}
                onEditSource={controller.editSourceRange}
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
          主题
          <select value={controller.theme} onChange={(event) => void controller.setTheme(event.target.value as 'system' | 'light' | 'dark')}>
            <option value="system">系统</option>
            <option value="light">浅色</option>
            <option value="dark">深色</option>
          </select>
        </label>
        <label className="autosave-control">
          <input
            type="checkbox"
            checked={controller.autoSaveEnabled}
            onChange={(event) => void controller.setAutoSaveEnabled(event.target.checked)}
          />
          自动覆盖保存
        </label>
        <label className="snapshot-control">
          快照
          <select
            value={controller.snapshotDebounceMs}
            onChange={(event) => void controller.updateSnapshotPolicy({ snapshotDebounceMs: Number(event.target.value) })}
          >
            <option value={1000}>1 秒</option>
            <option value={1500}>1.5 秒</option>
            <option value={3000}>3 秒</option>
          </select>
          <select
            value={controller.snapshotMaxPerDocument}
            onChange={(event) => void controller.updateSnapshotPolicy({ snapshotMaxPerDocument: Number(event.target.value) })}
            aria-label="每个文档保留快照数"
          >
            <option value={5}>5 份</option>
            <option value={10}>10 份</option>
            <option value={20}>20 份</option>
          </select>
          <select
            value={controller.snapshotRetentionDays}
            onChange={(event) => void controller.updateSnapshotPolicy({ snapshotRetentionDays: Number(event.target.value) })}
            aria-label="快照保留天数"
          >
            <option value={1}>1 天</option>
            <option value={7}>7 天</option>
            <option value={30}>30 天</option>
          </select>
        </label>
        <span>{appInfo ? `${appInfo.name} ${appInfo.version}` : 'Loading…'}</span>
      </footer>
    </div>
  );
}

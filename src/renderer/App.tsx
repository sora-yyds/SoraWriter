import { useEffect, useState } from 'react';
import { SourceEditor } from './SourceEditor.js';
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
  const { result: previewResult, pending: previewPending } = useMarkdownPreview(document.sourceText);

  useEffect(() => {
    void window.sora.getAppInfo().then(setAppInfo);
  }, []);

  return (
    <div className="app-shell">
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
            <SourceEditor value={document.sourceText} onChange={controller.applySourceText} />
          </section>
        ) : null}

        {controller.mode !== 'source' ? (
          <section className="preview-pane" aria-label={controller.mode === 'live' ? '内联编辑器' : '预览'}>
            {controller.mode === 'live' ? (
              <div className="placeholder-card">
                <p className="eyebrow">Live mode</p>
                <h1>内联编辑器将在 M4 接入</h1>
                <p>当前文本仍由统一文档核心保存，不会在切换模式时丢失。</p>
              </div>
            ) : (
              <MarkdownPreview result={previewResult} pending={previewPending} />
            )}
          </section>
        ) : null}
      </main>

      <footer className="statusbar">
        <span>{statusLabels[document.status]}</span>
        <span>{document.lineEnding.toUpperCase()} · UTF-8{document.hasUtf8Bom ? ' BOM' : ''}</span>
        <span>{appInfo ? `${appInfo.name} ${appInfo.version}` : 'Loading…'}</span>
      </footer>
    </div>
  );
}

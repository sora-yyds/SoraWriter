import { useEffect, useRef, useState } from 'react';
import type { MarkdownRenderResult, MarkdownTaskItem } from '../core/markdown.js';
import type { Locale, Translator } from './i18n.js';
import {
  enhancePreview,
  observePreviewTheme,
  refreshMermaidTheme,
  resolvePreviewTheme,
  type PreviewTheme,
} from './preview-enhancements.js';

export interface MarkdownPreviewProps {
  result?: MarkdownRenderResult;
  pending: boolean;
  documentPath?: string;
  documentId?: string;
  allowRawHtml?: boolean;
  onTrustRawHtml?(): void;
  onRevokeRawHtml?(): void;
  error?: string;
  deferred?: boolean;
  needsRefresh?: boolean;
  onRefresh?(): void;
  onToggleTaskItem?(task: MarkdownTaskItem, checked: boolean): boolean;
  t: Translator;
  locale: Locale;
}

const sandboxDocument = (html: string, title: string, locale: Locale): string => `<!doctype html>
<html lang="${locale}">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title}</title>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob: http: https:; style-src 'unsafe-inline'; font-src data:; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'">
    <style>body{margin:0;padding:28px 42px 50vh;color:#20252b;font:16px/1.8 Georgia,"Times New Roman",serif}pre{overflow:auto;padding:14px;background:#f4f6f8;border-radius:10px}img{max-width:100%}a{color:#3657d6}</style>
  </head>
  <body>${html}</body>
</html>`;

export function MarkdownPreview({ result, pending, documentPath, documentId, allowRawHtml, onTrustRawHtml, onRevokeRawHtml, error, deferred, needsRefresh, onRefresh, onToggleTaskItem, t, locale }: MarkdownPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onToggleTaskItemRef = useRef(onToggleTaskItem);
  const renderedDocumentIdRef = useRef<string | undefined>(undefined);
  const renderedHtmlRef = useRef<string | undefined>(undefined);
  const enhancementCompleteRef = useRef(false);
  const [sandboxSrcDoc, setSandboxSrcDoc] = useState<string>();
  const [previewTheme, setPreviewTheme] = useState<PreviewTheme>(() => resolvePreviewTheme());
  onToggleTaskItemRef.current = onToggleTaskItem;

  useEffect(() => observePreviewTheme(setPreviewTheme), []);

  // Mermaid bakes the palette into its SVG, so a theme switch has to re-render
  // the already committed diagrams instead of waiting for the next parse.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || allowRawHtml || !result) return undefined;
    let active = true;
    void refreshMermaidTheme(container, () => active, previewTheme);
    return () => {
      active = false;
    };
  }, [allowRawHtml, previewTheme, result]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    if (allowRawHtml || !result) {
      container.replaceChildren();
      renderedDocumentIdRef.current = undefined;
      renderedHtmlRef.current = undefined;
      enhancementCompleteRef.current = false;
      return undefined;
    }
    let active = true;
    const configureTaskInputs = (root: HTMLElement) => {
      const taskInputs = Array.from(root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
      taskInputs.forEach((input, index) => {
        const task = result.taskItems[index];
        if (!task || !onToggleTaskItemRef.current) return;
        input.disabled = false;
        input.checked = task.checked;
        input.dataset.taskIndex = String(index);
      });
    };
    const handleTaskChange = (event: Event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || input.type !== 'checkbox') return;
      const index = Number(input.dataset.taskIndex);
      const task = Number.isInteger(index) ? result.taskItems[index] : undefined;
      if (!task || !onToggleTaskItemRef.current?.(task, input.checked)) input.checked = task?.checked ?? false;
    };
    container.addEventListener('change', handleTaskChange);
    const sameDocument = renderedDocumentIdRef.current === documentId && container.childNodes.length > 0;
    if (sameDocument && renderedHtmlRef.current === result.html && enhancementCompleteRef.current) {
      configureTaskInputs(container);
      return () => {
        active = false;
        container.removeEventListener('change', handleTaskChange);
      };
    }

    const prepared = globalThis.document.createElement('div');
    prepared.innerHTML = result.html;
    configureTaskInputs(prepared);
    const commitPrepared = () => {
      if (!active) return;
      const scrollContainer = container.closest<HTMLElement>('.preview-pane');
      const scrollTop = scrollContainer?.scrollTop;
      container.replaceChildren(...Array.from(prepared.childNodes));
      configureTaskInputs(container);
      renderedDocumentIdRef.current = documentId;
      renderedHtmlRef.current = result.html;
      enhancementCompleteRef.current = true;
      if (scrollContainer && scrollTop !== undefined) scrollContainer.scrollTop = scrollTop;
    };

    // A theme switch during enhancement would otherwise leave diagrams that
    // finished rendering with the previous palette.
    const settleMermaidTheme = () => refreshMermaidTheme(container, () => active);
    if (!sameDocument) {
      enhancementCompleteRef.current = false;
      commitPrepared();
      enhancementCompleteRef.current = false;
      void enhancePreview(container, documentPath, documentId, () => active)
        .then(settleMermaidTheme)
        .then(() => {
          if (active) enhancementCompleteRef.current = true;
        });
    } else {
      enhancementCompleteRef.current = false;
      void enhancePreview(prepared, documentPath, documentId, () => active)
        .then(commitPrepared)
        .then(settleMermaidTheme);
    }
    return () => {
      active = false;
      container.removeEventListener('change', handleTaskChange);
    };
  }, [allowRawHtml, documentId, documentPath, result]);

  useEffect(() => {
    if (!allowRawHtml || !result) {
      setSandboxSrcDoc(undefined);
      return undefined;
    }
    let active = true;
    const container = document.createElement('div');
    container.innerHTML = result.html;
    // The sandbox document carries its own fixed light stylesheet, so its
    // diagrams stay light regardless of the surrounding application theme.
    void enhancePreview(container, documentPath, documentId, () => active, { theme: 'light' }).then(() => {
      if (active) setSandboxSrcDoc(sandboxDocument(container.innerHTML, t('preview.sandboxTitle'), locale));
    });
    return () => {
      active = false;
    };
  }, [allowRawHtml, documentId, documentPath, locale, result]);

  return (
    <div className="preview-content">
      {deferred ? (
        <p className="preview-notice">
          {t('preview.deferred')}
          {needsRefresh ? <button type="button" onClick={onRefresh}>{t('preview.refresh')}</button> : null}
        </p>
      ) : null}
      {error ? <p className="preview-notice preview-error">{t('preview.error', { error })}</p> : null}
      {pending ? <p className="preview-notice">{t('preview.pending')}</p> : null}
      {result?.diagnostics.map((diagnostic) => (
        <p className="preview-notice" key={`${diagnostic.kind}-${diagnostic.startOffset}`}>
          {diagnostic.kind === 'raw-html-blocked' ? t('preview.rawBlocked') : t('preview.rawEnabled')}
          {diagnostic.kind === 'raw-html-blocked' && !allowRawHtml ? (
            <button type="button" onClick={onTrustRawHtml}>{t('preview.trustRaw')}</button>
          ) : null}
          {diagnostic.kind === 'raw-html-enabled' && allowRawHtml ? (
            <button type="button" onClick={onRevokeRawHtml}>{t('preview.revokeRaw')}</button>
          ) : null}
        </p>
      ))}
      {result ? (
        allowRawHtml ? (
          sandboxSrcDoc ? (
            <iframe
              className="raw-html-sandbox"
              title={t('preview.sandboxTitle')}
              sandbox=""
              referrerPolicy="no-referrer"
              srcDoc={sandboxSrcDoc}
            />
          ) : <p className="preview-notice">{t('preview.sandboxPreparing')}</p>
        ) : (
          <div ref={containerRef} className="markdown-preview" />
        )
      ) : (
        <p className="preview-notice">{t('preview.start')}</p>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';
import type { MarkdownRenderResult, MarkdownTaskItem } from '../core/markdown.js';
import type { Locale, Translator } from './i18n.js';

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

let mermaidRenderSequence = 0;

async function resolvePreviewImages(
  container: HTMLElement,
  documentPath: string | undefined,
  documentId: string | undefined,
  isActive: () => boolean,
): Promise<void> {
  const images = Array.from(container.querySelectorAll<HTMLImageElement>('img[src]'));
  await Promise.all(images.map(async (image) => {
    const source = image.getAttribute('src');
    if (!source) return;
    let externalPath: string | undefined;
    if (source.startsWith('sorawriter-image:')) {
      try {
        externalPath = decodeURIComponent(source.slice('sorawriter-image:'.length));
      } catch {
        return;
      }
    } else if (/^[a-z]:[\\/]|^\\\\/i.test(source)) {
      externalPath = source;
    } else if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(source)) {
      return;
    }
    try {
      const resolved = externalPath
        ? await window.sora.readExternalImage(externalPath)
        : documentPath
          ? await window.sora.readDocumentAttachment(documentPath, source)
          : documentId
            ? await window.sora.readTemporaryAttachment(documentId, source)
            : undefined;
      if (resolved && isActive()) image.src = resolved.dataUrl;
    } catch {
      // Keep the original relative path visible when an attachment cannot be read.
    }
  }));

}

async function renderMermaidBlocks(container: HTMLElement, isActive: () => boolean): Promise<void> {
  const mermaidNodes = Array.from(container.querySelectorAll<HTMLElement>('pre > code.language-mermaid'));
  if (mermaidNodes.length === 0) return;
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default' });
  for (const [index, codeNode] of mermaidNodes.entries()) {
    const pre = codeNode.parentElement;
    if (!pre || !isActive()) return;
    const source = codeNode.textContent ?? '';
    try {
      const rendered = await mermaid.render(`sorawriter-mermaid-${++mermaidRenderSequence}-${index}`, source);
      if (!isActive()) return;
      const replacement = document.createElement('div');
      replacement.className = 'mermaid-render';
      replacement.innerHTML = rendered.svg;
      pre.replaceWith(replacement);
    } catch {
      if (isActive()) pre.classList.add('mermaid-render-failed');
    }
  }
}

async function enhancePreview(
  container: HTMLElement,
  documentPath: string | undefined,
  documentId: string | undefined,
  isActive: () => boolean,
): Promise<void> {
  // Images and diagrams are independent enhancement tasks. A slow or missing
  // local image must never delay Mermaid rendering or make the first preview
  // appear to require a document edit before it becomes complete.
  await Promise.all([
    resolvePreviewImages(container, documentPath, documentId, isActive),
    renderMermaidBlocks(container, isActive),
  ]);
}

export function MarkdownPreview({ result, pending, documentPath, documentId, allowRawHtml, onTrustRawHtml, onRevokeRawHtml, error, deferred, needsRefresh, onRefresh, onToggleTaskItem, t, locale }: MarkdownPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onToggleTaskItemRef = useRef(onToggleTaskItem);
  const renderedDocumentIdRef = useRef<string | undefined>(undefined);
  const renderedHtmlRef = useRef<string | undefined>(undefined);
  const enhancementCompleteRef = useRef(false);
  const [sandboxSrcDoc, setSandboxSrcDoc] = useState<string>();
  onToggleTaskItemRef.current = onToggleTaskItem;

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

    if (!sameDocument) {
      enhancementCompleteRef.current = false;
      commitPrepared();
      enhancementCompleteRef.current = false;
      void enhancePreview(container, documentPath, documentId, () => active).then(() => {
        if (active) enhancementCompleteRef.current = true;
      });
    } else {
      enhancementCompleteRef.current = false;
      void enhancePreview(prepared, documentPath, documentId, () => active).then(commitPrepared);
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
    void enhancePreview(container, documentPath, documentId, () => active).then(() => {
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

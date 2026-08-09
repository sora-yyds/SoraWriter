import { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';
import type { MarkdownRenderResult } from '../core/markdown.js';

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
}

const sandboxDocument = (html: string): string => `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob: http: https:; style-src 'unsafe-inline'; font-src data:; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'">
    <style>body{margin:0;padding:28px 42px 50vh;color:#20252b;font:16px/1.8 Georgia,"Times New Roman",serif}pre{overflow:auto;padding:14px;background:#f4f6f8;border-radius:10px}img{max-width:100%}a{color:#4a6cf7}</style>
  </head>
  <body>${html}</body>
</html>`;

async function enhancePreview(
  container: HTMLElement,
  documentPath: string | undefined,
  documentId: string | undefined,
  isActive: () => boolean,
): Promise<void> {
  const images = Array.from(container.querySelectorAll<HTMLImageElement>('img[src]'));
  await Promise.all(images.map(async (image) => {
    const source = image.getAttribute('src');
    if (!source || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(source)) return;
    try {
      const resolved = documentPath
        ? await window.sora.readDocumentAttachment(documentPath, source)
        : documentId
          ? await window.sora.readTemporaryAttachment(documentId, source)
          : undefined;
      if (resolved && isActive()) image.src = resolved.dataUrl;
    } catch {
      // Keep the original relative path visible when an attachment cannot be read.
    }
  }));

  const mermaidNodes = Array.from(container.querySelectorAll<HTMLElement>('pre > code.language-mermaid'));
  if (mermaidNodes.length === 0) return;
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default' });
  for (const [index, codeNode] of mermaidNodes.entries()) {
    const pre = codeNode.parentElement;
    if (!pre || !isActive()) return;
    const source = codeNode.textContent ?? '';
    try {
      const rendered = await mermaid.render(`sorawriter-mermaid-${Date.now()}-${index}`, source);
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

export function MarkdownPreview({ result, pending, documentPath, documentId, allowRawHtml, onTrustRawHtml, onRevokeRawHtml, error, deferred, needsRefresh, onRefresh }: MarkdownPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [sandboxSrcDoc, setSandboxSrcDoc] = useState<string>();

  useEffect(() => {
    if (allowRawHtml || !result || !containerRef.current || (!documentPath && !documentId)) return undefined;
    let active = true;
    void enhancePreview(containerRef.current, documentPath, documentId, () => active);
    return () => {
      active = false;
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
      if (active) setSandboxSrcDoc(sandboxDocument(container.innerHTML));
    });
    return () => {
      active = false;
    };
  }, [allowRawHtml, documentId, documentPath, result]);

  return (
    <div className="preview-content">
      {deferred ? (
        <p className="preview-notice">
          当前文档较大，预览已降级为延迟更新，以确保输入流畅。
          {needsRefresh ? <button type="button" onClick={onRefresh}>手动刷新</button> : null}
        </p>
      ) : null}
      {error ? <p className="preview-notice preview-error">预览更新失败：{error}</p> : null}
      {pending ? <p className="preview-notice">正在更新预览…</p> : null}
      {result?.diagnostics.map((diagnostic) => (
        <p className="preview-notice" key={`${diagnostic.kind}-${diagnostic.startOffset}`}>
          {diagnostic.message}
          {diagnostic.kind === 'raw-html-blocked' && !allowRawHtml ? (
            <button type="button" onClick={onTrustRawHtml}>信任此文档版本的原始 HTML</button>
          ) : null}
          {diagnostic.kind === 'raw-html-enabled' && allowRawHtml ? (
            <button type="button" onClick={onRevokeRawHtml}>关闭此版本信任</button>
          ) : null}
        </p>
      ))}
      {result ? (
        allowRawHtml ? (
          sandboxSrcDoc ? (
            <iframe
              className="raw-html-sandbox"
              title="受限原始 HTML 预览"
              sandbox=""
              referrerPolicy="no-referrer"
              srcDoc={sandboxSrcDoc}
            />
          ) : <p className="preview-notice">正在准备受限原始 HTML 预览…</p>
        ) : (
          <div ref={containerRef} className="markdown-preview" dangerouslySetInnerHTML={{ __html: result.html }} />
        )
      ) : (
        <p className="preview-notice">开始输入 Markdown…</p>
      )}
    </div>
  );
}

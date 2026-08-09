import { useEffect, useRef } from 'react';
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

export function MarkdownPreview({ result, pending, documentPath, documentId, allowRawHtml, onTrustRawHtml, onRevokeRawHtml, error, deferred, needsRefresh, onRefresh }: MarkdownPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!result || !containerRef.current || (!documentPath && !documentId)) return undefined;
    let active = true;
    const resolveImages = async () => {
      const images = Array.from(containerRef.current?.querySelectorAll<HTMLImageElement>('img[src]') ?? []);
      await Promise.all(images.map(async (image) => {
        const source = image.getAttribute('src');
        if (!source || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(source)) return;
        try {
          const resolved = documentPath
            ? await window.sora.readDocumentAttachment(documentPath, source)
            : await window.sora.readTemporaryAttachment(documentId!, source);
          if (active) image.src = resolved.dataUrl;
        } catch {
          // Keep the original relative path visible when an attachment cannot be read.
        }
      }));
    };
    void resolveImages();
    return () => {
      active = false;
    };
  }, [documentId, documentPath, result]);

  useEffect(() => {
    if (!result || !containerRef.current) return undefined;
    let active = true;
    const mermaidNodes = Array.from(
      containerRef.current.querySelectorAll<HTMLElement>('pre > code.language-mermaid'),
    );

    if (mermaidNodes.length === 0) return undefined;
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default' });

    const renderBlocks = async () => {
      for (const [index, codeNode] of mermaidNodes.entries()) {
        const pre = codeNode.parentElement;
        if (!pre) continue;
        const source = codeNode.textContent ?? '';
        try {
          const rendered = await mermaid.render(`sorawriter-mermaid-${index}`, source);
          if (!active) return;
          const replacement = document.createElement('div');
          replacement.className = 'mermaid-render';
          replacement.innerHTML = rendered.svg;
          pre.replaceWith(replacement);
        } catch {
          if (active) pre.classList.add('mermaid-render-failed');
        }
      }
    };

    void renderBlocks();
    return () => {
      active = false;
    };
  }, [result]);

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
        <div ref={containerRef} className="markdown-preview" dangerouslySetInnerHTML={{ __html: result.html }} />
      ) : (
        <p className="preview-notice">开始输入 Markdown…</p>
      )}
    </div>
  );
}

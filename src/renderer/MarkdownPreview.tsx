import { useEffect, useRef } from 'react';
import mermaid from 'mermaid';
import type { MarkdownRenderResult } from '../core/markdown.js';

export interface MarkdownPreviewProps {
  result?: MarkdownRenderResult;
  pending: boolean;
  error?: string;
  deferred?: boolean;
  needsRefresh?: boolean;
  onRefresh?(): void;
}

export function MarkdownPreview({ result, pending, error, deferred, needsRefresh, onRefresh }: MarkdownPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);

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

import { useEffect, useState } from 'react';
import { renderMarkdown, type MarkdownRenderResult } from '../core/markdown.js';

export function useMarkdownPreview(sourceText: string) {
  const [result, setResult] = useState<MarkdownRenderResult>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setPending(true);
    const timer = window.setTimeout(() => {
      void renderMarkdown(sourceText).then((nextResult) => {
        if (cancelled) return;
        setResult(nextResult);
        setPending(false);
      }).catch(() => {
        if (!cancelled) setPending(false);
      });
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sourceText]);

  return { result, pending };
}

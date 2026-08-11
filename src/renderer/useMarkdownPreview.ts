import { useEffect, useMemo, useRef, useState } from 'react';
import { renderMarkdown, type MarkdownRenderResult } from '../core/markdown.js';
import { getDocumentPerformanceProfile } from '../core/performance.js';

export function useMarkdownPreview(sourceText: string, options: { allowRawHtml?: boolean } = {}) {
  const [result, setResult] = useState<MarkdownRenderResult>();
  const [pending, setPending] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [error, setError] = useState<string>();
  const [refreshToken, setRefreshToken] = useState(0);
  const previousSourceRef = useRef<string | undefined>(undefined);
  const renderedSourceRef = useRef<string | undefined>(undefined);
  const renderedRawHtmlRef = useRef<boolean | undefined>(undefined);
  const lastRefreshTokenRef = useRef(0);
  const profile = useMemo(() => getDocumentPerformanceProfile(sourceText), [sourceText]);

  useEffect(() => {
    const allowRawHtml = options.allowRawHtml ?? false;
    const sourceChanged = previousSourceRef.current !== sourceText;
    const firstRender = previousSourceRef.current === undefined;
    previousSourceRef.current = sourceText;
    const deferLargeRefresh = profile.previewStrategy === 'deferred'
      && (sourceChanged || firstRender)
      && refreshToken === lastRefreshTokenRef.current;
    if (deferLargeRefresh) {
      setNeedsRefresh(true);
      setPending(false);
      // Never show a previous document's HTML while a large document is waiting
      // for an explicit refresh. Source mode remains available as the truth.
      if (renderedSourceRef.current !== sourceText || renderedRawHtmlRef.current !== allowRawHtml) setResult(undefined);
      return undefined;
    }

    lastRefreshTokenRef.current = refreshToken;
    setNeedsRefresh(false);
    setError(undefined);
    let cancelled = false;
    setPending(true);
    if (renderedSourceRef.current !== sourceText || renderedRawHtmlRef.current !== allowRawHtml) {
      setResult(undefined);
    }
    const abortController = new AbortController();
    const timer = window.setTimeout(() => {
      void renderMarkdown(sourceText, { allowRawHtml, signal: abortController.signal }).then((nextResult) => {
        if (cancelled) return;
        renderedSourceRef.current = sourceText;
        renderedRawHtmlRef.current = allowRawHtml;
        setResult(nextResult);
        setPending(false);
      }).catch((renderError: unknown) => {
        if (cancelled || (renderError instanceof Error && renderError.name === 'AbortError')) return;
        setError(renderError instanceof Error ? renderError.message : 'Preview rendering failed.');
        setPending(false);
      });
    }, profile.previewStrategy === 'deferred' ? 300 : 120);

    return () => {
      cancelled = true;
      abortController.abort();
      window.clearTimeout(timer);
    };
  }, [options.allowRawHtml, profile.previewStrategy, refreshToken, sourceText]);

  const visibleResult = renderedSourceRef.current === sourceText
    && renderedRawHtmlRef.current === (options.allowRawHtml ?? false)
    ? result
    : undefined;

  return {
    result: visibleResult,
    pending,
    error,
    needsRefresh,
    deferred: profile.previewStrategy === 'deferred',
    refresh: () => setRefreshToken((value) => value + 1),
  };
}

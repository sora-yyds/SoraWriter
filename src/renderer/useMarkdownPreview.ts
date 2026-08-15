import { useEffect, useMemo, useRef, useState } from 'react';
import { renderMarkdown, type MarkdownRenderResult } from '../core/markdown.js';
import { getDocumentPerformanceProfile } from '../core/performance.js';

export function useMarkdownPreview(sourceText: string, options: { extendedHtmlEnabled?: boolean; identityKey?: string } = {}) {
  const [result, setResult] = useState<MarkdownRenderResult>();
  const [pending, setPending] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [error, setError] = useState<string>();
  const [refreshToken, setRefreshToken] = useState(0);
  const previousSourceRef = useRef<string | undefined>(undefined);
  const previousIdentityRef = useRef<string | undefined>(undefined);
  const renderedSourceRef = useRef<string | undefined>(undefined);
  const renderedIdentityRef = useRef<string | undefined>(undefined);
  const renderedExtendedHtmlRef = useRef<boolean | undefined>(undefined);
  const lastRefreshTokenRef = useRef(0);
  const profile = useMemo(() => getDocumentPerformanceProfile(sourceText), [sourceText]);

  useEffect(() => {
    const extendedHtmlEnabled = options.extendedHtmlEnabled ?? false;
    const identityKey = options.identityKey;
    const sourceChanged = previousSourceRef.current !== sourceText;
    const identityChanged = previousIdentityRef.current !== identityKey;
    const firstRender = previousSourceRef.current === undefined;
    previousSourceRef.current = sourceText;
    previousIdentityRef.current = identityKey;
    const deferLargeRefresh = profile.previewStrategy === 'deferred'
      && (sourceChanged || identityChanged || firstRender)
      && refreshToken === lastRefreshTokenRef.current;
    if (deferLargeRefresh) {
      setNeedsRefresh(true);
      setPending(false);
      // Never show a previous document's HTML while a large document is waiting
      // for an explicit refresh. Source mode remains available as the truth.
      if (renderedSourceRef.current !== sourceText
        || renderedIdentityRef.current !== identityKey
        || renderedExtendedHtmlRef.current !== extendedHtmlEnabled) setResult(undefined);
      return undefined;
    }

    lastRefreshTokenRef.current = refreshToken;
    setNeedsRefresh(false);
    setError(undefined);
    let cancelled = false;
    setPending(true);
    // Keep the previous frame visible while the same document is reparsed.
    // Clearing it collapses the preview height and forces its scroll container
    // back to zero before the replacement HTML is ready.
    if (renderedIdentityRef.current !== identityKey || renderedExtendedHtmlRef.current !== extendedHtmlEnabled) {
      setResult(undefined);
    }
    const abortController = new AbortController();
    const timer = window.setTimeout(() => {
      void renderMarkdown(sourceText, { extendedHtmlEnabled, signal: abortController.signal }).then((nextResult) => {
        if (cancelled) return;
        renderedSourceRef.current = sourceText;
        renderedIdentityRef.current = identityKey;
        renderedExtendedHtmlRef.current = extendedHtmlEnabled;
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
  }, [options.extendedHtmlEnabled, options.identityKey, profile.previewStrategy, refreshToken, sourceText]);

  const visibleResult = renderedIdentityRef.current === options.identityKey
    && renderedExtendedHtmlRef.current === (options.extendedHtmlEnabled ?? false)
    ? result
    : undefined;

  return {
    result: visibleResult,
    pending: pending && !visibleResult,
    error,
    needsRefresh,
    deferred: profile.previewStrategy === 'deferred',
    refresh: () => setRefreshToken((value) => value + 1),
  };
}

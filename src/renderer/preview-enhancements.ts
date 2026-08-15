import mermaid from 'mermaid';

let mermaidRenderSequence = 0;

export type PreviewTheme = 'light' | 'dark';

/** The theme actually painted on screen, with `system` resolved against the OS. */
export function resolvePreviewTheme(): PreviewTheme {
  const explicitTheme = document.documentElement.dataset.theme;
  if (explicitTheme === 'dark') return 'dark';
  if (explicitTheme === 'light') return 'light';
  return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Mermaid bakes its palette into the generated SVG, so an already rendered
 * diagram can never follow a later theme switch. Callers observe the resolved
 * theme and re-run the enhancement pass instead.
 */
export function observePreviewTheme(onChange: (theme: PreviewTheme) => void): () => void {
  let current = resolvePreviewTheme();
  const notify = () => {
    const next = resolvePreviewTheme();
    if (next === current) return;
    current = next;
    onChange(next);
  };
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const media = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
  media?.addEventListener('change', notify);
  return () => {
    observer.disconnect();
    media?.removeEventListener('change', notify);
  };
}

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

// `mermaid.initialize` mutates module-global configuration, so concurrent
// renders with different palettes (the light-only HTML sandbox next to a dark
// preview) would race for the theme. Renders are queued instead.
let mermaidRenderQueue: Promise<unknown> = Promise.resolve();

function queueMermaidRender<Value>(render: () => Promise<Value>): Promise<Value> {
  const result = mermaidRenderQueue.then(render, render);
  mermaidRenderQueue = result.catch(() => undefined);
  return result;
}

async function renderMermaidSource(
  source: string,
  theme: PreviewTheme,
  index: number,
): Promise<HTMLElement> {
  const rendered = await queueMermaidRender(() => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: theme === 'dark' ? 'dark' : 'default',
    });
    return mermaid.render(`sorawriter-mermaid-${++mermaidRenderSequence}-${index}`, source);
  });
  const replacement = document.createElement('div');
  replacement.className = 'mermaid-render';
  // The source and theme are kept on the element so a later theme switch can
  // re-render the same diagram without reparsing the Markdown document.
  replacement.dataset.mermaidSource = source;
  replacement.dataset.mermaidTheme = theme;
  replacement.innerHTML = rendered.svg;
  return replacement;
}

async function renderMermaidBlocks(
  container: HTMLElement,
  isActive: () => boolean,
  requestedTheme?: PreviewTheme,
): Promise<void> {
  const mermaidNodes = Array.from(container.querySelectorAll<HTMLElement>('pre > code.language-mermaid'));
  if (mermaidNodes.length === 0) return;
  const theme = requestedTheme ?? resolvePreviewTheme();
  for (const [index, codeNode] of mermaidNodes.entries()) {
    const pre = codeNode.parentElement;
    if (!pre || !isActive()) return;
    const source = codeNode.textContent ?? '';
    try {
      const replacement = await renderMermaidSource(source, theme, index);
      if (!isActive()) return;
      pre.replaceWith(replacement);
    } catch {
      if (isActive()) pre.classList.add('mermaid-render-failed');
    }
  }
}

/**
 * Re-renders diagrams whose baked-in palette no longer matches the active
 * theme. Mermaid writes its colors into the SVG, so switching light/dark has
 * to regenerate the SVG rather than restyle it.
 */
export async function refreshMermaidTheme(
  container: HTMLElement,
  isActive: () => boolean,
  requestedTheme?: PreviewTheme,
): Promise<void> {
  const theme = requestedTheme ?? resolvePreviewTheme();
  const staleDiagrams = Array.from(container.querySelectorAll<HTMLElement>('.mermaid-render[data-mermaid-source]'))
    .filter((diagram) => diagram.dataset.mermaidTheme !== theme);
  for (const [index, diagram] of staleDiagrams.entries()) {
    if (!isActive()) return;
    const source = diagram.dataset.mermaidSource ?? '';
    try {
      const replacement = await renderMermaidSource(source, theme, index);
      if (!isActive() || !diagram.isConnected) return;
      diagram.replaceWith(replacement);
    } catch {
      // Keep the previous diagram visible; the source itself is unchanged.
    }
  }
}

export interface EnhancePreviewOptions {
  /**
   * Palette for generated diagrams. Surfaces with a fixed appearance (the raw
   * HTML sandbox is always light) pin this instead of following the app theme.
   */
  theme?: PreviewTheme;
}

export async function enhancePreview(
  container: HTMLElement,
  documentPath: string | undefined,
  documentId: string | undefined,
  isActive: () => boolean,
  options: EnhancePreviewOptions = {},
): Promise<void> {
  // Images and diagrams are independent enhancement tasks. A slow or missing
  // local image must never delay Mermaid rendering.
  await Promise.all([
    resolvePreviewImages(container, documentPath, documentId, isActive),
    renderMermaidBlocks(container, isActive, options.theme),
  ]);
}

import mermaid from 'mermaid';

let mermaidRenderSequence = 0;

function mermaidTheme(): 'default' | 'dark' {
  const explicitTheme = document.documentElement.dataset.theme;
  if (explicitTheme === 'dark') return 'dark';
  if (explicitTheme === 'light') return 'default';
  return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'default';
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

async function renderMermaidBlocks(container: HTMLElement, isActive: () => boolean): Promise<void> {
  const mermaidNodes = Array.from(container.querySelectorAll<HTMLElement>('pre > code.language-mermaid'));
  if (mermaidNodes.length === 0) return;
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: mermaidTheme() });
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

export async function enhancePreview(
  container: HTMLElement,
  documentPath: string | undefined,
  documentId: string | undefined,
  isActive: () => boolean,
): Promise<void> {
  // Images and diagrams are independent enhancement tasks. A slow or missing
  // local image must never delay Mermaid rendering.
  await Promise.all([
    resolvePreviewImages(container, documentPath, documentId, isActive),
    renderMermaidBlocks(container, isActive),
  ]);
}

/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow } = require('electron');

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitForWindow(timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const window = BrowserWindow.getAllWindows().find((candidate) => !candidate.isDestroyed());
    if (window) return window;
    await wait(100);
  }
  throw new Error('SoraWriter did not create a BrowserWindow within the rendering smoke timeout.');
}

async function waitFor(window, expression, timeoutMs = 8_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await window.webContents.executeJavaScript(expression)) return;
    await wait(100);
  }
  throw new Error(`Timed out waiting for rendering fixture: ${expression}`);
}

const smokeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sorawriter-rendering-smoke-'));
const userDataPath = path.join(smokeRoot, 'user-data');
const fixtureDirectory = path.join(smokeRoot, 'fixture');
const assetsDirectory = path.join(fixtureDirectory, 'assets');
const parentAssetsDirectory = path.join(smokeRoot, 'assets');
fs.mkdirSync(userDataPath, { recursive: true });
fs.mkdirSync(assetsDirectory, { recursive: true });
fs.mkdirSync(parentAssetsDirectory, { recursive: true });

const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const siblingImagePath = path.join(fixtureDirectory, 'sibling.png');
const assetImagePath = path.join(assetsDirectory, 'asset.png');
const absoluteImagePath = path.join(fixtureDirectory, 'absolute.png');
fs.writeFileSync(siblingImagePath, pixel);
fs.writeFileSync(assetImagePath, pixel);
fs.writeFileSync(absoluteImagePath, pixel);
fs.writeFileSync(path.join(parentAssetsDirectory, 'wide.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="240" viewBox="0 0 1600 240"><rect width="1600" height="240" fill="#6d28d9"/></svg>', 'utf8');

const fixturePath = path.join(fixtureDirectory, 'rendering.md');
fs.writeFileSync(fixturePath, [
  '---',
  'title: "Rendering fixture"',
  'author: "SoraWriter smoke"',
  'date: 2026-08-11',
  'tags:',
  '',
  '* markdown',
  '* gfm',
  '* katex',
  '* mermaid',
  '* test',
  '  draft: false',
  '',
  '---',
  '',
  '# Rendering fixture',
  '',
  ...Array.from({ length: 8 }, (_, index) => `Intro paragraph ${index + 1}. ${'Scrollable context. '.repeat(6)}`),
  '',
  '- [ ] Preview editable task',
  '- [x] Preview completed task',
  '',
  '| Name | Type | Status | Score |',
  '| --- | --- | --- | ---: |',
  '| CommonMark | Markdown | Pass | 100 |',
  '| GFM | Extension | Pass | 95 |',
  '| KaTeX | Math | Test | 90 |',
  '',
  '```javascript',
  'const answer = 42;',
  '```',
  '',
  'Inline math: $E = mc^2$.',
  '',
  '$$',
  '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}',
  '$$',
  '',
  '$$',
  'A = \\begin{pmatrix}',
  '1 & 2 & 3 \\\\',
  '4 & 5 & 6 \\\\',
  '7 & 8 & 9',
  '\\end{pmatrix}',
  '$$',
  '',
  '```mermaid',
  'flowchart TD',
  '  A[开始] --> B{Markdown 支持 Mermaid?}',
  '  B -->|是| C[渲染流程图]',
  '  B -->|否| D[显示 Mermaid 源代码]',
  '```',
  '',
  '```mermaid',
  'sequenceDiagram',
  '  participant User',
  '  participant Editor',
  '  User->>Editor: 输入 Markdown',
  '  Editor-->>User: 显示渲染结果',
  '```',
  '',
  '```mermaid',
  'classDiagram',
  '  class MarkdownDocument {',
  '    +String title',
  '    +render()',
  '  }',
  '```',
  '',
  '```mermaid',
  'stateDiagram-v2',
  '  [*] --> Draft',
  '  Draft --> Published',
  '```',
  '',
  '```mermaid',
  'pie title Markdown 功能占比',
  '  "CommonMark" : 60',
  '  "Mermaid" : 40',
  '```',
  '',
  '![sibling](./sibling.png)',
  '',
  '![asset](assets/asset.png)',
  '',
  `![absolute](${absoluteImagePath.replaceAll('\\\\', '\\\\')})`,
  '',
  '![parent-wide](../assets/wide.svg)',
  '',
  '<details><summary>Safe raw HTML</summary><p>Raw body</p></details>',
  '<label>Extended field <input type="text" placeholder="Type here"></label>',
  '<button type="button" onclick="alert(1)">Extended button</button>',
  '<script>window.__unsafeHtmlExecuted = true</script>',
  '<iframe src="https://attacker.invalid"></iframe>',
  '',
  ...Array.from({ length: 35 }, (_, index) => `## Section ${index + 1}\n\n${'Paragraph text. '.repeat(8)}`),
].join('\n'), 'utf8');

fs.writeFileSync(path.join(userDataPath, 'settings.json'), JSON.stringify({
  schemaVersion: 7,
  locale: 'en-US',
  theme: 'light',
  defaultMode: 'split',
  autoSaveEnabled: false,
  extendedHtmlEnabled: false,
  checkUpdatesOnStartup: false,
  recentFiles: [],
  snapshotDebounceMs: 1_500,
  snapshotMaxPerDocument: 10,
  snapshotRetentionDays: 7,
}, null, 2), 'utf8');

app.setPath('userData', userDataPath);

app.whenReady().then(async () => {
  await import(pathToFileURL(path.resolve(__dirname, '../.vite/build/main.js')).href);
  const window = await waitForWindow();
  await waitFor(window, `Boolean(document.querySelector('.brand'))`);
  app.emit('second-instance', {}, ['electron', fixturePath]);
  await waitFor(window, `document.querySelector('.brand span')?.textContent?.trim() === 'rendering.md'`);
  await waitFor(window, `Boolean(document.querySelector('.markdown-preview'))`);
  await wait(1_000);

  const initial = await window.webContents.executeJavaScript(`(() => ({
    highlighted: Boolean(document.querySelector('pre code.hljs .hljs-keyword')),
    highlightCss: [...document.styleSheets].some((sheet) => {
      try { return [...sheet.cssRules].some((rule) => rule.cssText.includes('.hljs-keyword')); } catch { return false; }
    }),
    katex: document.querySelectorAll('.katex').length,
    katexCss: [...document.styleSheets].some((sheet) => {
      try { return [...sheet.cssRules].some((rule) => rule.cssText.includes('.katex .katex-mathml')); } catch { return false; }
    }),
    mathLayout: (() => {
      const inlineMath = document.querySelector('.markdown-preview p .katex');
      const superscriptSizes = inlineMath
        ? [...inlineMath.querySelectorAll('.msupsub span')]
          .filter((node) => node.children.length === 0 && node.textContent?.trim())
          .map((node) => Number.parseFloat(getComputedStyle(node).fontSize))
        : [];
      const matrix = [...document.querySelectorAll('.markdown-preview .katex-display')]
        .find((node) => node.querySelector('mtable'));
      return {
        baseFontSize: inlineMath ? Number.parseFloat(getComputedStyle(inlineMath).fontSize) : 0,
        superscriptFontSize: superscriptSizes.length ? Math.min(...superscriptSizes) : 0,
        matrixRows: matrix?.querySelectorAll('mtable > mtr').length ?? 0,
      };
    })(),
    // Scoped to GFM task items: the default sanitize schema rewrites any other
    // raw <input> into a disabled checkbox, which is not a task control.
    taskCheckboxes: [...document.querySelectorAll('.markdown-preview .task-list-item input[type="checkbox"]')].map((input) => ({
      checked: input.checked,
      disabled: input.disabled,
    })),
    tableLayout: (() => {
      const wrapper = document.querySelector('.markdown-preview .markdown-table-scroll');
      const table = wrapper?.querySelector('table');
      const lastCell = table?.querySelector('tr > :last-child');
      const wrapperBounds = wrapper?.getBoundingClientRect();
      const tableBounds = table?.getBoundingClientRect();
      const lastCellBounds = lastCell?.getBoundingClientRect();
      return {
        wrapperWidth: wrapperBounds?.width ?? 0,
        tableWidth: tableBounds?.width ?? 0,
        rightGap: wrapperBounds && lastCellBounds ? wrapperBounds.right - lastCellBounds.right : -1,
        tableDisplay: table ? getComputedStyle(table).display : '',
      };
    })(),
    mermaidSvg: document.querySelectorAll('.mermaid-render svg').length,
    mermaidFailures: document.querySelectorAll('.mermaid-render-failed').length,
    sourceMermaidBlocks: document.querySelectorAll('pre > code.language-mermaid').length,
    siblingImage: document.querySelector('img[alt="sibling"]')?.getAttribute('src') ?? '',
    assetImage: document.querySelector('img[alt="asset"]')?.getAttribute('src') ?? '',
    absoluteImage: document.querySelector('img[alt="absolute"]')?.getAttribute('src') ?? '',
    parentWideImage: (() => {
      const image = document.querySelector('img[alt="parent-wide"]');
      const preview = document.querySelector('.markdown-preview');
      return {
        src: image?.getAttribute('src') ?? '',
        width: image?.getBoundingClientRect().width ?? 0,
        previewWidth: preview?.getBoundingClientRect().width ?? 0,
      };
    })(),
    rawHtmlNotice: [...document.querySelectorAll('.preview-notice')].some((node) => /raw html|原始 HTML/i.test(node.textContent ?? '')),
    safeRawHtmlRenderedByDefault: Boolean(document.querySelector('.markdown-preview details')),
    extendedRawHtmlRenderedByDefault: Boolean(document.querySelector('.markdown-preview input[type="text"], .markdown-preview button')),
    unsafeRawHtmlPresent: Boolean(document.querySelector('.markdown-preview script, .markdown-preview iframe, .markdown-preview [onclick]'))
      || window.__unsafeHtmlExecuted === true,
    rootScrollTop: document.scrollingElement?.scrollTop ?? -1,
    titlebarTop: document.querySelector('.titlebar')?.getBoundingClientRect().top ?? -1,
  }))()`);

  const problems = [];
  if (!initial.highlighted) problems.push('highlight markup was not generated');
  if (!initial.highlightCss) problems.push('highlight.js theme CSS was not loaded');
  if (initial.katex < 2) problems.push('KaTeX markup was not generated');
  if (!initial.katexCss) problems.push('KaTeX layout CSS was not loaded');
  if (!(initial.mathLayout.superscriptFontSize > 0 && initial.mathLayout.superscriptFontSize < initial.mathLayout.baseFontSize)) {
    problems.push(`KaTeX superscript did not render smaller than base math (${JSON.stringify(initial.mathLayout)})`);
  }
  if (initial.mathLayout.matrixRows !== 3) problems.push(`valid KaTeX matrix did not render three rows (${JSON.stringify(initial.mathLayout)})`);
  if (initial.taskCheckboxes.length !== 2 || initial.taskCheckboxes.some((task) => task.disabled)) {
    problems.push(`preview task checkboxes are not interactive (${JSON.stringify(initial.taskCheckboxes)})`);
  }
  if (initial.tableLayout.wrapperWidth <= 0
    || initial.tableLayout.tableWidth < initial.tableLayout.wrapperWidth - 2
    || Math.abs(initial.tableLayout.rightGap) > 2
    || initial.tableLayout.tableDisplay !== 'table') {
    problems.push(`preview table did not fill its themed scroll frame (${JSON.stringify(initial.tableLayout)})`);
  }
  if (initial.mermaidSvg !== 5 || initial.sourceMermaidBlocks !== 0 || initial.mermaidFailures !== 0) {
    problems.push(`Mermaid was not enhanced on initial open (${JSON.stringify({ svg: initial.mermaidSvg, source: initial.sourceMermaidBlocks, failed: initial.mermaidFailures })})`);
  }
  if (!initial.siblingImage.startsWith('data:image/')) problems.push('sibling relative image was not resolved on initial open');
  if (!initial.assetImage.startsWith('data:image/')) problems.push('assets relative image was not resolved on initial open');
  if (!initial.absoluteImage.startsWith('data:image/')) problems.push('absolute image was not resolved on initial open');
  if (!initial.parentWideImage.src.startsWith('data:image/')) problems.push('parent-directory relative image was not resolved on initial open');
  if (initial.parentWideImage.width <= 0 || initial.parentWideImage.width > initial.parentWideImage.previewWidth + 0.5) {
    problems.push(`preview image exceeded the available width (${JSON.stringify(initial.parentWideImage)})`);
  }
  if (initial.rawHtmlNotice || !initial.safeRawHtmlRenderedByDefault
    || initial.extendedRawHtmlRenderedByDefault || initial.unsafeRawHtmlPresent) {
    problems.push(`default raw HTML safety state is invalid (${JSON.stringify({
      notice: initial.rawHtmlNotice,
      safe: initial.safeRawHtmlRenderedByDefault,
      extended: initial.extendedRawHtmlRenderedByDefault,
      unsafe: initial.unsafeRawHtmlPresent,
    })})`);
  }

  // Mermaid bakes its palette into the generated SVG, so switching the theme has
  // to regenerate every diagram instead of restyling the existing markup.
  const readDiagramTheme = `(() => {
    const diagrams = [...document.querySelectorAll('.mermaid-render')];
    const label = document.querySelector('.mermaid-render .nodeLabel, .mermaid-render foreignObject span, .mermaid-render text');
    return {
      diagrams: diagrams.length,
      themes: [...new Set(diagrams.map((diagram) => diagram.dataset.mermaidTheme ?? ''))],
      labelColor: label ? getComputedStyle(label).color : '',
      documentTheme: document.documentElement.dataset.theme ?? '',
    };
  })()`;
  const diagramThemeBefore = await window.webContents.executeJavaScript(readDiagramTheme);
  await window.webContents.executeJavaScript(`(() => {
    const trigger = document.querySelector('.theme-control .select-dropdown-trigger');
    if (!(trigger instanceof HTMLElement)) throw new Error('Theme select trigger was not found.');
    trigger.click();
  })()`);
  await wait(80);
  await window.webContents.executeJavaScript(`(() => {
    const option = [...document.querySelectorAll('body > .select-dropdown-menu [role="option"]')]
      .find((candidate) => candidate.textContent?.trim().includes('Dark'));
    if (!(option instanceof HTMLElement)) throw new Error('Dark theme option was not found.');
    option.click();
  })()`);
  await waitFor(window, `document.documentElement.dataset.theme === 'dark'`);
  await waitFor(window, `[...document.querySelectorAll('.mermaid-render')].every((diagram) => diagram.dataset.mermaidTheme === 'dark')`);
  await wait(300);
  const diagramThemeAfter = await window.webContents.executeJavaScript(readDiagramTheme);
  if (diagramThemeBefore.diagrams !== 5
    || diagramThemeBefore.themes.join(',') !== 'light'
    || diagramThemeAfter.diagrams !== 5
    || diagramThemeAfter.themes.join(',') !== 'dark'
    || !diagramThemeBefore.labelColor
    || diagramThemeBefore.labelColor === diagramThemeAfter.labelColor) {
    problems.push(`Mermaid diagrams did not follow the theme switch (${JSON.stringify({ before: diagramThemeBefore, after: diagramThemeAfter })})`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const trigger = document.querySelector('.theme-control .select-dropdown-trigger');
    if (!(trigger instanceof HTMLElement)) throw new Error('Theme select trigger was not found.');
    trigger.click();
  })()`);
  await wait(80);
  await window.webContents.executeJavaScript(`(() => {
    const option = [...document.querySelectorAll('body > .select-dropdown-menu [role="option"]')]
      .find((candidate) => candidate.textContent?.trim().includes('Light'));
    if (!(option instanceof HTMLElement)) throw new Error('Light theme option was not found.');
    option.click();
  })()`);
  await waitFor(window, `[...document.querySelectorAll('.mermaid-render')].every((diagram) => diagram.dataset.mermaidTheme === 'light')`);
  await wait(300);

  const taskToggle = await window.webContents.executeJavaScript(`(() => {
    const preview = document.querySelector('.preview-pane');
    const checkbox = document.querySelector('.markdown-preview .task-list-item input[type="checkbox"]');
    if (!(preview instanceof HTMLElement) || !(checkbox instanceof HTMLInputElement)) throw new Error('Preview task checkbox was not found.');
    const item = checkbox.closest('li');
    if (!(item instanceof HTMLElement)) throw new Error('Preview task item was not found.');
    preview.scrollTop = Math.max(1, item.offsetTop - preview.clientHeight * 0.35);
    preview.dispatchEvent(new Event('scroll'));
    return { before: preview.scrollTop };
  })()`);
  await wait(150);
  taskToggle.before = await window.webContents.executeJavaScript(`document.querySelector('.preview-pane')?.scrollTop ?? -1`);
  taskToggle.sourceBefore = await window.webContents.executeJavaScript(`document.querySelector('.cm-scroller')?.scrollTop ?? -1`);
  await window.webContents.executeJavaScript(`(() => {
    const checkbox = document.querySelector('.markdown-preview .task-list-item input[type="checkbox"]');
    if (!(checkbox instanceof HTMLInputElement)) throw new Error('Preview task checkbox was not found.');
    checkbox.click();
  })()`);
  await waitFor(window, `[
    ...document.querySelectorAll('.cm-line')
  ].some((line) => line.textContent?.includes('- [x] Preview editable task'))`);
  await waitFor(window, `document.querySelector('.markdown-preview .task-list-item input[type="checkbox"]')?.checked === true`);
  Object.assign(taskToggle, await window.webContents.executeJavaScript(`(() => ({
    sourceUpdated: [...document.querySelectorAll('.cm-line')]
      .some((line) => line.textContent?.includes('- [x] Preview editable task')),
    previewChecked: document.querySelector('.markdown-preview .task-list-item input[type="checkbox"]')?.checked === true,
    after: document.querySelector('.preview-pane')?.scrollTop ?? -1,
    sourceAfter: document.querySelector('.cm-scroller')?.scrollTop ?? -1,
  }))()`));
  await window.webContents.executeJavaScript(`(() => {
    const undo = document.querySelector('button[title="Undo"]');
    if (!(undo instanceof HTMLButtonElement)) throw new Error('Undo button was not found.');
    undo.click();
  })()`);
  await waitFor(window, `[
    ...document.querySelectorAll('.cm-line')
  ].some((line) => line.textContent?.includes('- [ ] Preview editable task'))`);
  await waitFor(window, `document.querySelector('.markdown-preview .task-list-item input[type="checkbox"]')?.checked === false`);
  taskToggle.undoRestored = await window.webContents.executeJavaScript(`[
    ...document.querySelectorAll('.cm-line')
  ].some((line) => line.textContent?.includes('- [ ] Preview editable task'))`);
  if (!taskToggle.sourceUpdated || !taskToggle.previewChecked || !taskToggle.undoRestored) {
    problems.push(`preview task toggle did not use the undoable source transaction (${JSON.stringify(taskToggle)})`);
  }
  if (taskToggle.before <= 0 || Math.abs(taskToggle.after - taskToggle.before) > 2) {
    problems.push(`preview task toggle did not preserve its scroll position (${JSON.stringify(taskToggle)})`);
  }

  await window.webContents.executeJavaScript(`(() => {
    window.__outlineUsedNativeScroll = false;
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (...args) {
      window.__outlineUsedNativeScroll = true;
      return originalScrollIntoView.apply(this, args);
    };
    const button = [...document.querySelectorAll('.outline-pane button')].at(-1);
    if (!(button instanceof HTMLElement)) throw new Error('Last outline item was not found.');
    button.click();
  })()`);
  await wait(700);
  const outlineJump = await window.webContents.executeJavaScript(`(() => ({
    rootScrollTop: document.scrollingElement?.scrollTop ?? -1,
    bodyScrollTop: document.body.scrollTop,
    titlebarTop: document.querySelector('.titlebar')?.getBoundingClientRect().top ?? -1,
    previewScrollTop: document.querySelector('.preview-pane')?.scrollTop ?? -1,
    usedNativeScroll: window.__outlineUsedNativeScroll === true,
  }))()`);
  if (outlineJump.usedNativeScroll || outlineJump.rootScrollTop !== 0 || outlineJump.bodyScrollTop !== 0 || outlineJump.titlebarTop < 0 || outlineJump.previewScrollTop <= 0) {
    problems.push(`outline jump scrolled the application shell (${JSON.stringify(outlineJump)})`);
  }

  const sourceToPreview = await window.webContents.executeJavaScript(`(() => {
    const source = document.querySelector('.cm-scroller');
    const preview = document.querySelector('.preview-pane');
    if (!(source instanceof HTMLElement) || !(preview instanceof HTMLElement)) throw new Error('Split scroll containers were not found.');
    preview.scrollTop = 0;
    source.scrollTop = (source.scrollHeight - source.clientHeight) * 0.6;
    source.dispatchEvent(new Event('scroll'));
    return { sourceTop: source.scrollTop, previewTop: preview.scrollTop };
  })()`);
  await wait(150);
  sourceToPreview.previewTop = await window.webContents.executeJavaScript(`document.querySelector('.preview-pane')?.scrollTop ?? -1`);
  if (sourceToPreview.sourceTop <= 0 || sourceToPreview.previewTop <= 0) problems.push(`source-to-preview synchronized scrolling is missing (${JSON.stringify(sourceToPreview)})`);

  const previewToSource = await window.webContents.executeJavaScript(`(() => {
    const source = document.querySelector('.cm-scroller');
    const preview = document.querySelector('.preview-pane');
    if (!(source instanceof HTMLElement) || !(preview instanceof HTMLElement)) throw new Error('Split scroll containers were not found.');
    source.scrollTop = 0;
    preview.scrollTop = (preview.scrollHeight - preview.clientHeight) * 0.35;
    preview.dispatchEvent(new Event('scroll'));
    return { sourceTop: source.scrollTop, previewTop: preview.scrollTop };
  })()`);
  await wait(150);
  previewToSource.sourceTop = await window.webContents.executeJavaScript(`document.querySelector('.cm-scroller')?.scrollTop ?? -1`);
  if (previewToSource.previewTop <= 0 || previewToSource.sourceTop <= 0) problems.push(`preview-to-source synchronized scrolling is missing (${JSON.stringify(previewToSource)})`);

  const frontMatterAlignment = await window.webContents.executeJavaScript(`(() => {
    const source = document.querySelector('.cm-scroller');
    const preview = document.querySelector('.preview-pane');
    const previewHeading = document.querySelector('.markdown-preview h1');
    if (!(source instanceof HTMLElement) || !(preview instanceof HTMLElement) || !(previewHeading instanceof HTMLElement)) {
      throw new Error('Front Matter alignment containers were not found.');
    }
    source.scrollTop = 0;
    preview.scrollTop = 0;
    const expectedHeadingTop = previewHeading.getBoundingClientRect().top - preview.getBoundingClientRect().top;
    source.dispatchEvent(new Event('scroll'));
    return { expectedHeadingTop };
  })()`);
  await wait(150);
  frontMatterAlignment.sourceTop = await window.webContents.executeJavaScript(`(() => {
    const source = document.querySelector('.cm-scroller');
    if (!(source instanceof HTMLElement)) throw new Error('Source scroll container was not found.');
    const sourceHeading = [...document.querySelectorAll('.cm-line')]
      .find((line) => line.textContent?.trim() === '# Rendering fixture');
    if (!(sourceHeading instanceof HTMLElement)) throw new Error('Source heading after Front Matter was not found.');
    source.scrollTop = sourceHeading.offsetTop;
    source.dispatchEvent(new Event('scroll'));
    return source.scrollTop;
  })()`);
  await wait(150);
  Object.assign(frontMatterAlignment, await window.webContents.executeJavaScript(`(() => {
    const preview = document.querySelector('.preview-pane');
    const previewHeading = document.querySelector('.markdown-preview h1');
    return {
      previewTop: preview?.scrollTop ?? -1,
      actualHeadingTop: preview && previewHeading
        ? previewHeading.getBoundingClientRect().top - preview.getBoundingClientRect().top
        : -1,
    };
  })()`));
  if (frontMatterAlignment.sourceTop <= 0
    || Math.abs(frontMatterAlignment.actualHeadingTop - frontMatterAlignment.expectedHeadingTop) > 3) {
    problems.push(`Front Matter caused source-to-preview scroll drift (${JSON.stringify(frontMatterAlignment)})`);
  }

  await window.webContents.executeJavaScript(`(() => {
    const source = document.querySelector('.cm-scroller');
    if (!(source instanceof HTMLElement)) throw new Error('Source scroll container was not found.');
    source.scrollTop = (source.scrollHeight - source.clientHeight) * 0.55;
    source.dispatchEvent(new Event('scroll'));
  })()`);
  await wait(150);
  const previewRefreshScroll = await window.webContents.executeJavaScript(`(() => {
    const source = document.querySelector('.cm-scroller');
    const preview = document.querySelector('.preview-pane');
    const editor = document.querySelector('.cm-content');
    if (!(source instanceof HTMLElement) || !(preview instanceof HTMLElement) || !(editor instanceof HTMLElement)) throw new Error('Split edit containers were not found.');
    const sourceBounds = source.getBoundingClientRect();
    const targetLine = [...document.querySelectorAll('.cm-line')]
      .find((line) => {
        const bounds = line.getBoundingClientRect();
        return line.textContent?.startsWith('Paragraph text.')
          && bounds.top >= sourceBounds.top
          && bounds.bottom <= sourceBounds.bottom;
      });
    const textNode = targetLine?.firstChild;
    if (!(targetLine instanceof HTMLElement) || !(textNode instanceof Text)) throw new Error('Stable source edit target was not found.');
    window.__previewEditOriginal = targetLine.textContent;
    window.__previewEditExpected = targetLine.textContent + ' ';
    const selection = window.getSelection();
    const range = document.createRange();
    range.setStart(textNode, textNode.textContent?.length ?? 0);
    range.collapse(true);
    selection?.removeAllRanges();
    selection?.addRange(range);
    const before = preview.scrollTop;
    const samples = [];
    const sample = () => samples.push({ scrollHeight: preview.scrollHeight, scrollTop: preview.scrollTop });
    sample();
    const observer = new MutationObserver(sample);
    observer.observe(preview, { attributes: true, childList: true, subtree: true });
    window.__stopPreviewMotionSampling = () => {
      observer.disconnect();
      sample();
      return samples;
    };
    editor.focus();
    if (!document.execCommand('insertText', false, ' ')) throw new Error('Source edit command was rejected.');
    return { before };
  })()`);
  await waitFor(window, `[...document.querySelectorAll('.cm-line')].some((line) => line.textContent === window.__previewEditExpected)`);
  await wait(700);
  Object.assign(previewRefreshScroll, await window.webContents.executeJavaScript(`(() => {
    const samples = window.__stopPreviewMotionSampling?.() ?? [];
    const heights = samples.map((sample) => sample.scrollHeight);
    return {
      after: document.querySelector('.preview-pane')?.scrollTop ?? -1,
      samples: samples.length,
      minimumHeight: heights.length ? Math.min(...heights) : -1,
      maximumHeight: heights.length ? Math.max(...heights) : -1,
    };
  })()`));
  if (previewRefreshScroll.before <= 0 || Math.abs(previewRefreshScroll.after - previewRefreshScroll.before) > 2) {
    problems.push(`preview refresh did not preserve its scroll position (${JSON.stringify(previewRefreshScroll)})`);
  }
  if (previewRefreshScroll.samples < 2
    || previewRefreshScroll.maximumHeight - previewRefreshScroll.minimumHeight > 3) {
    problems.push(`preview refresh caused a visible layout collapse (${JSON.stringify(previewRefreshScroll)})`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const undo = document.querySelector('button[title="Undo"]');
    if (!(undo instanceof HTMLButtonElement)) throw new Error('Undo button was not found after preview refresh edit.');
    undo.click();
  })()`);
  await wait(300);

  // The settings dialog mounts on a later React commit, so each step waits for
  // its own target instead of querying the whole flow in one tick.
  await window.webContents.executeJavaScript(`(() => {
    const settings = document.querySelector('.settings-button');
    if (!(settings instanceof HTMLElement)) throw new Error('Settings button was not found.');
    settings.click();
  })()`);
  await waitFor(window, `Boolean(document.querySelector('#settings-extended-html'))`);
  await window.webContents.executeJavaScript(`(() => {
    const toggle = document.querySelector('#settings-extended-html');
    if (!(toggle instanceof HTMLElement)) throw new Error('Extended HTML toggle was not found.');
    toggle.click();
  })()`);
  await waitFor(window, `document.querySelector('#settings-extended-html')?.getAttribute('aria-checked') === 'true'`);
  await window.webContents.executeJavaScript(`(() => {
    const save = document.querySelector('.settings-footer .btn-save');
    if (!(save instanceof HTMLElement)) throw new Error('Settings save button was not found.');
    save.click();
  })()`);
  await waitFor(window, `(document.querySelector('iframe.raw-html-sandbox')?.getAttribute('srcdoc') ?? '').includes('Extended button')`);
  const extendedRawHtml = await window.webContents.executeJavaScript(`(() => {
    const frame = document.querySelector('iframe.raw-html-sandbox');
    const source = frame?.getAttribute('srcdoc') ?? '';
    return {
      hasDetails: source.includes('<details>') && source.includes('<summary>Safe raw HTML</summary>'),
      hasInput: source.includes('type="text"'),
      hasButton: source.includes('<button type="button">Extended button</button>'),
      hasScript: /<script[\\s>]/i.test(source),
      hasUnsafeAttributes: source.includes('onclick=') || source.includes('<iframe'),
      hasNotice: [...document.querySelectorAll('.preview-notice')].some((node) => /raw html|原始 HTML/i.test(node.textContent ?? '')),
      sandbox: frame?.getAttribute('sandbox') ?? null,
    };
  })()`);
  if (!extendedRawHtml.hasDetails || !extendedRawHtml.hasInput || !extendedRawHtml.hasButton
    || extendedRawHtml.hasScript || extendedRawHtml.hasUnsafeAttributes || extendedRawHtml.hasNotice
    || extendedRawHtml.sandbox !== '') {
    problems.push(`extended raw HTML sandbox output is invalid (${JSON.stringify(extendedRawHtml)})`);
  }

  // Live projections render diagrams through the same enhancement pass, so the
  // theme switch has to reach them as well.
  await window.webContents.executeJavaScript(`(() => {
    const button = [...document.querySelectorAll('.mode-button')].find((candidate) => candidate.textContent?.trim() === 'Live');
    if (!(button instanceof HTMLElement)) throw new Error('Live mode button was not found.');
    button.click();
  })()`);
  await waitFor(window, `document.querySelectorAll('.inline-editor-content .mermaid-render').length === 5`, 20_000);
  const readLiveDiagrams = `(() => {
    const diagrams = [...document.querySelectorAll('.inline-editor-content .mermaid-render')];
    const label = document.querySelector('.inline-editor-content .mermaid-render .nodeLabel, .inline-editor-content .mermaid-render foreignObject span, .inline-editor-content .mermaid-render text');
    return {
      diagrams: diagrams.length,
      themes: [...new Set(diagrams.map((diagram) => diagram.dataset.mermaidTheme ?? ''))],
      labelColor: label ? getComputedStyle(label).color : '',
      inlineMathProjections: document.querySelectorAll('[data-md-placeholder="内联渲染"] .katex').length,
    };
  })()`;
  const liveDiagramsLight = await window.webContents.executeJavaScript(readLiveDiagrams);
  await window.webContents.executeJavaScript(`(() => {
    const trigger = document.querySelector('.theme-control .select-dropdown-trigger');
    if (!(trigger instanceof HTMLElement)) throw new Error('Theme select trigger was not found.');
    trigger.click();
  })()`);
  await wait(80);
  await window.webContents.executeJavaScript(`(() => {
    const option = [...document.querySelectorAll('body > .select-dropdown-menu [role="option"]')]
      .find((candidate) => candidate.textContent?.trim().includes('Dark'));
    if (!(option instanceof HTMLElement)) throw new Error('Dark theme option was not found.');
    option.click();
  })()`);
  await waitFor(window, `[...document.querySelectorAll('.inline-editor-content .mermaid-render')].every((diagram) => diagram.dataset.mermaidTheme === 'dark')`, 20_000);
  await wait(300);
  const liveDiagramsDark = await window.webContents.executeJavaScript(readLiveDiagrams);
  if (liveDiagramsLight.diagrams !== 5
    || liveDiagramsLight.themes.join(',') !== 'light'
    || liveDiagramsLight.inlineMathProjections < 1
    || liveDiagramsDark.diagrams !== 5
    || liveDiagramsDark.themes.join(',') !== 'dark'
    || !liveDiagramsLight.labelColor
    || liveDiagramsLight.labelColor === liveDiagramsDark.labelColor) {
    problems.push(`Live diagrams did not follow the theme switch (${JSON.stringify({ light: liveDiagramsLight, dark: liveDiagramsDark })})`);
  }

  if (problems.length) throw new Error(`Rendering smoke failed:\n- ${problems.join('\n- ')}\nInitial state: ${JSON.stringify(initial)}`);
  console.log(JSON.stringify({
    initial,
    diagramThemeBefore,
    diagramThemeAfter,
    taskToggle,
    outlineJump,
    sourceToPreview,
    previewToSource,
    frontMatterAlignment,
    previewRefreshScroll,
    extendedRawHtml,
    liveDiagramsLight,
    liveDiagramsDark,
  }));
  app.exit(0);
}).catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  app.exit(1);
});

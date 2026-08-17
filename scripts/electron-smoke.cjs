/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, screen } = require('electron');

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitForWindow(timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const window = BrowserWindow.getAllWindows().find((candidate) => !candidate.isDestroyed());
    if (window) return window;
    await wait(100);
  }
  throw new Error('SoraWriter did not create a BrowserWindow within the smoke timeout.');
}

async function waitForCondition(window, expression, description, timeoutMs = 8_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await window.webContents.executeJavaScript(expression)) return;
    await wait(100);
  }
  throw new Error(`Timed out waiting for ${description}: ${expression}`);
}

async function readUi(window) {
  return window.webContents.executeJavaScript(`(() => ({
    title: document.title,
    brand: document.querySelector('.brand strong')?.textContent?.trim(),
    documentName: document.querySelector('.brand span')?.textContent?.trim(),
    modeButtons: [...document.querySelectorAll('.mode-button')].map((button) => ({
      label: button.textContent?.trim(),
      active: button.classList.contains('mode-button-active'),
    })),
    hasSourceEditor: Boolean(document.querySelector('.source-editor')),
    sourceText: document.querySelector('.cm-content')?.textContent ?? '',
    inlineText: document.querySelector('.inline-editor-content')?.textContent ?? '',
    hasSearchPanel: Boolean(document.querySelector('.cm-search')),
    hasReplaceField: Boolean(document.querySelector('.cm-search input[name="replace"]')),
    hasOutline: Boolean(document.querySelector('.outline-pane')),
    hasWelcomeActions: Boolean(document.querySelector('.welcome-actions')),
    hasRecoveryPanel: Boolean(document.querySelector('.recovery-panel')),
    recoveryItemCount: document.querySelectorAll('.recovery-item').length,
    hasRecoveryPreview: Boolean(document.querySelector('.recovery-preview')),
    recoveryPreviewText: document.querySelector('.recovery-preview')?.textContent ?? '',
    hasRawHtmlNotice: [...document.querySelectorAll('.preview-notice')].some((node) => /raw html|原始 HTML/i.test(node.textContent ?? '')),
    hasSafeRawHtml: [...document.querySelectorAll('.markdown-preview strong')].some((node) => node.textContent === 'safe raw block'),
    hasExtendedHtmlControl: Boolean(document.querySelector('.markdown-preview input[type="text"], .markdown-preview button[data-html-test]')),
    hasRawHtmlSandbox: Boolean(document.querySelector('iframe.raw-html-sandbox[sandbox]')),
    hasConflictBanner: Boolean(document.querySelector('.conflict-banner')),
    hasConflictDiff: Boolean(document.querySelector('.conflict-diff')),
    hasUpdateBanner: Boolean(document.querySelector('.update-banner')),
    hasInstallUpdateButton: [...document.querySelectorAll('.update-banner button')].some((button) => button.textContent?.includes('下载并安装')),
    operationError: document.querySelector('.error-banner')?.textContent?.trim() ?? '',
    hasDeferredPreviewNotice: [...document.querySelectorAll('.preview-notice')].some((node) => node.textContent?.includes('文档较大')),
    hasMarkdownPreview: Boolean(document.querySelector('.markdown-preview')),
    hasDataImage: Boolean(document.querySelector('.markdown-preview img[src^="data:image/"]')),
    placeholderCount: document.querySelectorAll('[data-md-placeholder]').length,
    placeholderTypes: [...document.querySelectorAll('[data-md-placeholder]')].map((node) => node.getAttribute('data-md-placeholder')),
    hasPlaceholderActionButtons: Boolean(document.querySelector('[data-md-placeholder] [data-md-actions], [data-md-edit-source], [data-md-open-full-source]')),
    liveComplexPreview: {
      frontMatter: Boolean(document.querySelector('[data-md-editor-kind="frontmatter"] textarea[data-md-source-text]')),
      table: Boolean(document.querySelector('[data-md-placeholder] .live-complex-preview table')),
      math: Boolean(document.querySelector('[data-md-placeholder] .live-complex-preview .katex')),
      mermaid: Boolean(document.querySelector('[data-md-placeholder] .live-complex-preview .mermaid-render svg')),
      editableCode: Boolean(document.querySelector('[data-md-editor-kind="code"] > [data-md-local-editor] textarea[data-md-source-text]')),
      highlightedEditableCode: Boolean(document.querySelector('[data-md-editor-kind="code"] [data-md-code-highlight] .hljs-keyword')),
      blockquote: Boolean(document.querySelector('[data-md-placeholder="引用"] .live-complex-preview blockquote blockquote')),
      unorderedList: Boolean(document.querySelector('[data-md-placeholder="列表"] .live-complex-preview ul li')),
      orderedList: Boolean(document.querySelector('[data-md-placeholder="列表"] .live-complex-preview ol li')),
    },
    liveStructuredBlocks: {
      quotePlaceholders: document.querySelectorAll('[data-md-placeholder="引用"]').length,
      listPlaceholders: document.querySelectorAll('[data-md-placeholder="列表"]').length,
      rootQuotes: document.querySelectorAll('[data-md-placeholder="引用"] .markdown-preview > blockquote').length,
      nestedQuotes: document.querySelectorAll('[data-md-placeholder="引用"] blockquote blockquote').length,
      quoteHasSourceMarker: (document.querySelector('[data-md-placeholder="引用"] .markdown-preview')?.textContent ?? '').includes('>'),
      rootLists: document.querySelectorAll('[data-md-placeholder="列表"] .markdown-preview > ul, [data-md-placeholder="列表"] .markdown-preview > ol').length,
      nestedLists: document.querySelectorAll('[data-md-placeholder="列表"] .markdown-preview ul ul, [data-md-placeholder="列表"] .markdown-preview ul ol').length,
      listHasSourceMarker: /(?:^|\\s)[*+-]\\s|(?:^|\\s)\\d+[.)]\\s/.test(document.querySelector('[data-md-placeholder="列表"] .markdown-preview')?.textContent ?? ''),
    },
    liveInlineSyntax: {
      math: Boolean(document.querySelector('[data-md-placeholder="内联渲染"] .katex')),
      image: Boolean(document.querySelector('[data-md-placeholder="内联渲染"] img')),
      footnoteReference: Boolean(document.querySelector('[data-md-placeholder="脚注引用"] sup a')),
      footnoteDefinition: Boolean(document.querySelector('[data-md-placeholder="脚注定义"] section[data-footnotes]')),
      // The template literal collapses one escape level, so the backslash the
      // rendered projection must NOT contain needs four of them here.
      escapedLiteral: [...document.querySelectorAll('[data-md-placeholder="内联渲染"] .markdown-preview')].some((node) =>
        node.textContent?.includes('*literal asterisk*') && !node.textContent?.includes('\\\\*literal asterisk*')),
    },
    liveTaskList: (() => {
      const block = document.querySelector('[data-md-placeholder="任务列表"]');
      const editor = block?.querySelector('[data-md-local-editor]');
      const checkbox = block?.querySelector('input[type="checkbox"]');
      return {
        count: document.querySelectorAll('[data-md-placeholder="任务列表"]').length,
        checked: checkbox instanceof HTMLInputElement ? checkbox.checked : undefined,
        enabled: checkbox instanceof HTMLInputElement ? !checkbox.disabled : false,
        sourceEditorHidden: editor instanceof HTMLElement ? getComputedStyle(editor).display === 'none' : false,
        editing: block instanceof HTMLElement ? block.dataset.mdEditing === 'true' : false,
      };
    })(),
    liveRawHtml: {
      count: document.querySelectorAll('[data-md-placeholder="原始 HTML"]').length,
      completeDetails: (document.querySelector('[data-md-placeholder="原始 HTML"] textarea')?.value ?? '').includes('</details>'),
    },
    liveComplexChrome: (() => {
      const nodes = [...document.querySelectorAll('[data-md-placeholder][data-md-renderable="true"]')];
      const isTransparent = (value) => value === 'transparent' || value === 'rgba(0, 0, 0, 0)';
      return {
        count: nodes.length,
        barePreview: nodes.length > 0 && nodes.every((node) => {
          const style = getComputedStyle(node);
          return style.borderTopWidth === '0px'
            && style.paddingTop === '0px'
            && style.paddingRight === '0px'
            && style.paddingBottom === '0px'
            && style.paddingLeft === '0px'
            && isTransparent(style.backgroundColor);
        }),
        labelsHidden: nodes.length > 0 && nodes.every((node) => {
          const heading = node.querySelector(':scope > strong');
          const state = node.querySelector(':scope > p');
          return heading && state
            && getComputedStyle(heading).display === 'none'
            && getComputedStyle(state).display === 'none';
        }),
        noActionButtons: nodes.length > 0 && nodes.every((node) => !node.querySelector('[data-md-actions], [data-md-edit-source], [data-md-open-full-source]')),
      };
    })(),
    csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') ?? '',
    requireType: typeof require,
    processType: typeof process,
    localeValue: document.querySelector('.locale-control select')?.value,
    themedSelectCount: document.querySelectorAll('.select-dropdown-trigger').length,
    visibleNativeSelectCount: [...document.querySelectorAll('.select-dropdown-native')].filter((select) => {
      const style = getComputedStyle(select);
      return style.opacity !== '0' && style.pointerEvents !== 'none';
    }).length,
    welcomeTitle: document.querySelector('.welcome-page h1')?.textContent?.trim(),
    firstToolbarButton: document.querySelector('.toolbar button')?.textContent?.trim(),
    status: document.querySelector('.statusbar span')?.textContent?.trim(),
  }))()`);
}

async function clickMode(window, label) {
  await window.webContents.executeJavaScript(`(() => {
    const button = [...document.querySelectorAll('.mode-button')].find((candidate) => candidate.textContent?.trim() === ${JSON.stringify(label)});
    if (!button) throw new Error('Mode button not found: ' + ${JSON.stringify(label)});
    button.click();
  })()`);
  await wait(150);
}

async function sendShortcut(window, key) {
  window.webContents.sendInputEvent({ type: 'keyDown', keyCode: key, modifiers: ['control'] });
  window.webContents.sendInputEvent({ type: 'keyUp', keyCode: key, modifiers: ['control'] });
  await wait(100);
}

const smokeUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'sorawriter-smoke-userdata-'));
const startupRecentDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'sorawriter-startup-recent-'));
const startupRecentPath = path.join(startupRecentDirectory, 'restart-recent.md');
fs.mkdirSync(path.join(smokeUserData, 'recovery'), { recursive: true });
fs.writeFileSync(startupRecentPath, '# Restart recent fixture\n\nOpened from persisted recent files.\n', 'utf8');
fs.writeFileSync(path.join(smokeUserData, 'settings.json'), JSON.stringify({
  schemaVersion: 7,
  locale: 'zh-CN',
  theme: 'system',
  defaultMode: 'split',
  autoSaveEnabled: false,
  extendedHtmlEnabled: false,
  checkUpdatesOnStartup: true,
  recentFiles: [{ filePath: startupRecentPath, lastOpenedAt: Date.now() }],
  snapshotDebounceMs: 1_500,
  snapshotMaxPerDocument: 10,
  snapshotRetentionDays: 7,
}, null, 2), 'utf8');
fs.writeFileSync(path.join(smokeUserData, 'recovery', 'smoke-recovery.json'), JSON.stringify({
  recoveryId: 'smoke-recovery',
  documentId: 'smoke-recovery-document',
  sourceText: '# Recovered draft\n\nThis draft is only a smoke fixture.\n',
  savedFingerprint: {},
  createdAt: Date.now() - 1_000,
  updatedAt: Date.now(),
}), 'utf8');
app.setPath('userData', smokeUserData);

app.whenReady().then(async () => {
  await import(pathToFileURL(path.resolve(__dirname, '../.vite/build/main.js')).href);
  ipcMain.removeHandler('updates:check');
  ipcMain.handle('updates:check', () => ({
    version: '9.9.9',
    name: 'SoraWriter Update Smoke',
    releaseUrl: 'https://github.com/sora-yyds/SoraWriter/releases/tag/v9.9.9',
    installer: {
      name: 'SoraWriter-9.9.9-Setup.exe',
      downloadUrl: 'https://github.com/sora-yyds/SoraWriter/releases/download/v9.9.9/SoraWriter-9.9.9-Setup.exe',
      size: 1,
      sha256: '0'.repeat(64),
    },
  }));
  const window = await waitForWindow();
  await wait(250);
  const workArea = screen.getPrimaryDisplay().workArea;
  const expectedStartupBounds = {
    width: Math.min(workArea.width, Math.max(900, Math.round(workArea.width * 0.7))),
    height: Math.min(workArea.height, Math.max(600, Math.round(workArea.height * 0.7))),
  };
  expectedStartupBounds.x = workArea.x + Math.round((workArea.width - expectedStartupBounds.width) / 2);
  expectedStartupBounds.y = workArea.y + Math.round((workArea.height - expectedStartupBounds.height) / 2);
  const startupBounds = window.getBounds();
  if (['x', 'y', 'width', 'height'].some((key) => Math.abs(startupBounds[key] - expectedStartupBounds[key]) > 2)) {
    throw new Error(`First-start window was not centered at 70% of the primary work area: ${JSON.stringify({ workArea, expectedStartupBounds, startupBounds })}`);
  }

  let initial = await readUi(window);
  const initialRecoveryDeadline = Date.now() + 3_000;
  while (Date.now() < initialRecoveryDeadline && !initial.hasRecoveryPanel) {
    await wait(100);
    initial = await readUi(window);
  }
  if (initial.title !== 'SoraWriter' || initial.brand !== 'SoraWriter') {
    throw new Error(`Unexpected initial UI: ${JSON.stringify(initial)}`);
  }
  if (initial.modeButtons.length !== 3 || !initial.hasOutline || !initial.hasWelcomeActions) {
    throw new Error(`Initial UI smoke failed: ${JSON.stringify(initial)}`);
  }
  if (!initial.hasRecoveryPanel || initial.recoveryItemCount !== 1) {
    throw new Error(`Recovery list smoke failed: ${JSON.stringify(initial)}`);
  }

  const autoUpdateDeadline = Date.now() + 3_000;
  let autoUpdateUi = initial;
  while (Date.now() < autoUpdateDeadline && !autoUpdateUi.hasUpdateBanner) {
    await wait(100);
    autoUpdateUi = await readUi(window);
  }
  if (!autoUpdateUi.hasUpdateBanner || !autoUpdateUi.hasInstallUpdateButton) {
    throw new Error(`Startup automatic update check smoke failed: ${JSON.stringify(autoUpdateUi)}`);
  }
  await window.webContents.executeJavaScript(`document.querySelector('.update-banner button:last-child')?.click()`);
  await wait(50);
  if (initial.requireType !== 'undefined' || initial.processType !== 'undefined' || !initial.csp.includes("default-src 'self'")) {
    throw new Error(`Renderer security smoke failed: ${JSON.stringify(initial)}`);
  }
  if (initial.themedSelectCount < 3 || initial.visibleNativeSelectCount !== 0) {
    throw new Error(`Themed select shell smoke failed: ${JSON.stringify(initial)}`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const trigger = document.querySelector('.locale-control .select-dropdown-trigger');
    if (!(trigger instanceof HTMLElement)) throw new Error('Themed locale trigger not found.');
    trigger.click();
  })()`);
  await wait(50);
  const themedSelectOpen = await window.webContents.executeJavaScript(`(() => {
    const trigger = document.querySelector('.locale-control .select-dropdown-trigger');
    const listbox = document.querySelector('body > .select-dropdown-menu');
    const options = listbox ? [...listbox.querySelectorAll('[role="option"]')] : [];
    return {
      expanded: trigger?.getAttribute('aria-expanded') === 'true',
      optionCount: options.length,
      hasSelected: options.some((option) => option.getAttribute('aria-selected') === 'true'),
      hasMenu: Boolean(listbox),
    };
  })()`);
  if (!themedSelectOpen.expanded || !themedSelectOpen.hasMenu || themedSelectOpen.optionCount !== 2 || !themedSelectOpen.hasSelected) {
    throw new Error(`Themed select popup smoke failed: ${JSON.stringify(themedSelectOpen)}`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const trigger = document.querySelector('.locale-control .select-dropdown-trigger');
    if (!(trigger instanceof HTMLElement)) throw new Error('Themed locale trigger disappeared.');
    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
  })()`);
  await wait(50);
  const themedSelectKeyboard = await window.webContents.executeJavaScript(`(() => ({
    expanded: document.querySelector('.locale-control .select-dropdown-trigger')?.getAttribute('aria-expanded') === 'true',
    activeDescendant: document.querySelector('.locale-control .select-dropdown-trigger')?.getAttribute('aria-activedescendant') ?? '',
  }))()`);
  if (!themedSelectKeyboard.expanded || !themedSelectKeyboard.activeDescendant) {
    throw new Error(`Themed select keyboard smoke failed: ${JSON.stringify(themedSelectKeyboard)}`);
  }
  await window.webContents.executeJavaScript(`document.querySelector('.locale-control .select-dropdown-trigger')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`);
  await wait(50);
  await window.webContents.executeJavaScript(`document.querySelector('.settings-button')?.click()`);
  await wait(50);
  const settingsSelectCount = await window.webContents.executeJavaScript(`document.querySelectorAll('.settings-panel .select-dropdown-trigger').length`);
  if (settingsSelectCount !== 5) throw new Error(`Settings themed select smoke failed: ${settingsSelectCount}`);
  await window.webContents.executeJavaScript(`document.querySelector('.settings-close')?.click()`);
  await wait(50);
  const applicationMenu = Menu.getApplicationMenu();
  const menuLabels = applicationMenu?.items.map((item) => item.label) ?? [];
  if (!menuLabels.includes('文件') || !menuLabels.includes('编辑') || !menuLabels.includes('帮助')) {
    throw new Error(`Fixed application menu smoke failed: ${JSON.stringify(menuLabels)}`);
  }
  const fileMenuLabels = applicationMenu?.items.find((item) => item.label === '文件')?.submenu?.items.map((item) => item.label) ?? [];
  if (!fileMenuLabels.includes('新建') || !fileMenuLabels.includes('打开') || !fileMenuLabels.includes('保存') || !fileMenuLabels.includes('另存为')) {
    throw new Error(`File command menu smoke failed: ${JSON.stringify(fileMenuLabels)}`);
  }
  const saveMenuItem = applicationMenu?.items.find((item) => item.label === '文件')?.submenu?.items.find((item) => item.label === '保存');
  if (saveMenuItem?.accelerator !== 'CmdOrCtrl+S') {
    throw new Error(`Fixed shortcut menu smoke failed: ${JSON.stringify(saveMenuItem?.accelerator)}`);
  }
  const updateMenuItem = applicationMenu?.items.find((item) => item.label === '帮助')?.submenu?.items.find((item) => item.label === '检查更新');
  if (!updateMenuItem?.click) throw new Error('Update menu command was not registered.');
  updateMenuItem.click(updateMenuItem, window, undefined);
  const updateDeadline = Date.now() + 3_000;
  let updateAvailable = await readUi(window);
  while (Date.now() < updateDeadline && !updateAvailable.hasUpdateBanner) {
    await wait(100);
    updateAvailable = await readUi(window);
  }
  if (!updateAvailable.hasUpdateBanner || !updateAvailable.hasInstallUpdateButton) {
    throw new Error(`Verified update UI smoke failed: ${JSON.stringify(updateAvailable)}`);
  }

  const recentOpenDeadline = Date.now() + 3_000;
  let recentOpenButtonFound = false;
  while (Date.now() < recentOpenDeadline && !recentOpenButtonFound) {
    recentOpenButtonFound = await window.webContents.executeJavaScript(`(() => {
      return [...document.querySelectorAll('.welcome-recent button, .recent-list button')]
        .some((button) => button.textContent?.trim() === 'restart-recent.md');
    })()`);
    if (!recentOpenButtonFound) await wait(100);
  }
  if (!recentOpenButtonFound) throw new Error('Persisted recent file button was not rendered.');
  await window.webContents.executeJavaScript(`(() => {
    const button = [...document.querySelectorAll('.welcome-recent button, .recent-list button')]
      .find((candidate) => candidate.textContent?.trim() === 'restart-recent.md');
    if (!button) throw new Error('Persisted recent file button was not found.');
    button.click();
  })()`);
  const recentOpen = await readUi(window);
  const recentOpenResultDeadline = Date.now() + 3_000;
  let recentOpened = recentOpen;
  while (Date.now() < recentOpenResultDeadline && recentOpened.documentName !== 'restart-recent.md') {
    await wait(100);
    recentOpened = await readUi(window);
  }
  if (recentOpened.documentName !== 'restart-recent.md' || !recentOpened.sourceText.includes('Opened from persisted recent files')) {
    throw new Error(`Persisted recent file open smoke failed: ${JSON.stringify(recentOpened)}`);
  }

  await window.webContents.executeJavaScript(`(() => {
    const button = document.querySelector('[data-recovery-action="preview"]');
    if (!button) throw new Error('Recovery preview button not found.');
    button.click();
  })()`);
  const recoveryPreviewDeadline = Date.now() + 3_000;
  let recoveryPreview = await readUi(window);
  while (Date.now() < recoveryPreviewDeadline && !recoveryPreview.hasRecoveryPreview) {
    await wait(100);
    recoveryPreview = await readUi(window);
  }
  if (!recoveryPreview.hasRecoveryPreview || !recoveryPreview.recoveryPreviewText.includes('Recovered draft')) {
    throw new Error(`Recovery preview smoke failed: ${JSON.stringify(recoveryPreview)}`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const button = document.querySelector('[data-recovery-action="restore"]');
    if (!button) throw new Error('Recovery restore button not found.');
    button.click();
  })()`);
  const recoveryRestoreDeadline = Date.now() + 3_000;
  let recoveryRestored = await readUi(window);
  while (Date.now() < recoveryRestoreDeadline && (!recoveryRestored.sourceText.includes('Recovered draft') || recoveryRestored.status !== '未保存')) {
    await wait(100);
    recoveryRestored = await readUi(window);
  }
  if (!recoveryRestored.sourceText.includes('Recovered draft') || recoveryRestored.status !== '未保存') {
    throw new Error(`Recovery restore smoke failed: ${JSON.stringify(recoveryRestored)}`);
  }
  await window.webContents.executeJavaScript(`(() => { window.confirm = () => true; return true; })()`);
  await window.webContents.executeJavaScript(`(() => {
    const button = document.querySelector('[data-recovery-action="discard"]');
    if (!button) throw new Error('Recovery discard button not found.');
    button.click();
  })()`);
  const recoveryDiscardDeadline = Date.now() + 3_000;
  let recoveryDiscarded = await readUi(window);
  while (Date.now() < recoveryDiscardDeadline && recoveryDiscarded.recoveryItemCount !== 0) {
    await wait(100);
    recoveryDiscarded = await readUi(window);
  }
  if (recoveryDiscarded.recoveryItemCount !== 0) {
    throw new Error(`Recovery discard smoke failed: ${JSON.stringify(recoveryDiscarded)}`);
  }

  const englishChange = await window.webContents.executeJavaScript(`(() => {
    const select = document.querySelector('.locale-control select');
    if (!select) throw new Error('Locale selector not found.');
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    if (!setter) throw new Error('Locale selector value setter not found.');
    setter.call(select, 'en-US');
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return { value: select.value };
  })()`);
  const localeDeadline = Date.now() + 3_000;
  let english = await readUi(window);
  while (Date.now() < localeDeadline && english.localeValue !== 'en-US') {
    await wait(100);
    english = await readUi(window);
  }
  if (english.localeValue !== 'en-US' || english.firstToolbarButton !== 'New') {
    throw new Error(`English fallback smoke failed: ${JSON.stringify({ english, englishChange })}`);
  }
  await window.webContents.executeJavaScript(`(() => {
    window.__sorawriterClosePrompts = [];
    window.confirm = (message) => {
      window.__sorawriterClosePrompts.push(String(message));
      return false;
    };
  })()`);
  window.webContents.send('app:close-request');
  const closePromptDeadline = Date.now() + 3_000;
  let englishClosePrompts = await window.webContents.executeJavaScript('window.__sorawriterClosePrompts ?? []');
  while (Date.now() < closePromptDeadline && englishClosePrompts.length < 2) {
    await wait(100);
    englishClosePrompts = await window.webContents.executeJavaScript('window.__sorawriterClosePrompts ?? []');
  }
  if (!englishClosePrompts.some((prompt) => prompt.includes('Choose OK to save'))
    || !englishClosePrompts.some((prompt) => prompt.includes('Discard unsaved changes'))) {
    throw new Error(`Close prompt did not use the active English locale: ${JSON.stringify(englishClosePrompts)}`);
  }
  await window.webContents.executeJavaScript('(() => { window.confirm = () => true; return true; })()');
  const chineseChange = await window.webContents.executeJavaScript(`(() => {
    const select = document.querySelector('.locale-control select');
    if (!select) throw new Error('Locale selector not found when restoring Chinese.');
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    if (!setter) throw new Error('Locale selector value setter not found when restoring Chinese.');
    setter.call(select, 'zh-CN');
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return { value: select.value };
  })()`);
  const chineseDeadline = Date.now() + 3_000;
  let chinese = await readUi(window);
  while (Date.now() < chineseDeadline && chinese.localeValue !== 'zh-CN') {
    await wait(100);
    chinese = await readUi(window);
  }
  if (chinese.localeValue !== 'zh-CN' || chinese.firstToolbarButton !== '新建') {
    throw new Error(`Chinese locale smoke failed: ${JSON.stringify({ chinese, chineseChange })}`);
  }

  const imeShortcutGuard = await window.webContents.executeJavaScript(`(() => {
    const dispatchShortcut = (options) => {
      const event = new KeyboardEvent('keydown', {
        key: 'z',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      });
      if (options.isComposing !== undefined) {
        Object.defineProperty(event, 'isComposing', { configurable: true, value: options.isComposing });
      }
      if (options.keyCode !== undefined) {
        Object.defineProperty(event, 'keyCode', { configurable: true, value: options.keyCode });
      }
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    return {
      composingPrevented: dispatchShortcut({ isComposing: true }),
      ime229Prevented: dispatchShortcut({ keyCode: 229 }),
      normalPrevented: dispatchShortcut({ isComposing: false, keyCode: 90 }),
    };
  })()`);
  if (imeShortcutGuard.composingPrevented || imeShortcutGuard.ime229Prevented || !imeShortcutGuard.normalPrevented) {
    throw new Error(`IME shortcut guard smoke failed: ${JSON.stringify(imeShortcutGuard)}`);
  }

  await clickMode(window, 'Live');
  const live = await readUi(window);
  if (!live.modeButtons.find((button) => button.label === 'Live' && button.active)) {
    throw new Error(`Live mode smoke failed: ${JSON.stringify(live)}`);
  }

  await clickMode(window, 'Source');
  const source = await readUi(window);
  if (!source.modeButtons.find((button) => button.label === 'Source' && button.active) || !source.hasSourceEditor) {
    throw new Error(`Source mode smoke failed: ${JSON.stringify(source)}`);
  }

  await clickMode(window, 'Split');
  const split = await readUi(window);
  if (!split.modeButtons.find((button) => button.label === 'Split' && button.active)) {
    throw new Error(`Split mode smoke failed: ${JSON.stringify(split)}`);
  }

  const fixtureDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'sorawriter-smoke-'));
  const fixturePath = path.join(fixtureDirectory, 'smoke.md');
  const lineEndingPath = path.join(fixtureDirectory, 'crlf.md');
  const imageFixturePath = path.join(fixtureDirectory, 'smoke-image.png');
  const absoluteImageFixturePath = path.join(fixtureDirectory, 'absolute-image.md');
  const exportedHtmlPath = path.join(fixtureDirectory, 'smoke-export.html');
  fs.writeFileSync(fixturePath, '# Smoke fixture\n\ninitial text\n', 'utf8');
  fs.writeFileSync(lineEndingPath, '\uFEFF# CRLF fixture\r\n\r\ninitial text\r\n', 'utf8');
  fs.writeFileSync(imageFixturePath, Buffer.from('smoke-image-bytes'));
  fs.writeFileSync(absoluteImageFixturePath, `# Absolute image\n\n![local](${imageFixturePath})\n`, 'utf8');
  const originalShowOpenDialog = dialog.showOpenDialog.bind(dialog);
  const originalShowSaveDialog = dialog.showSaveDialog.bind(dialog);
  dialog.showOpenDialog = async (browserWindow, options) => {
    if (options?.filters?.[0]?.name === 'Images') {
      return { canceled: false, filePaths: [imageFixturePath] };
    }
    return originalShowOpenDialog(browserWindow, options);
  };
  dialog.showSaveDialog = async (browserWindow, options) => {
    if (options?.filters?.[0]?.name === 'HTML') {
      return { canceled: false, filePath: exportedHtmlPath };
    }
    return originalShowSaveDialog(browserWindow, options);
  };
  app.emit('second-instance', {}, ['electron', fixturePath]);

  const deadline = Date.now() + 5_000;
  let opened = await readUi(window);
  while (Date.now() < deadline && (opened.documentName !== 'smoke.md' || opened.sourceText.length === 0)) {
    await wait(100);
    opened = await readUi(window);
  }
  if (opened.documentName !== 'smoke.md' || !opened.sourceText.includes('Smoke fixture')) {
    throw new Error(`Open flow smoke failed: ${JSON.stringify(opened)}`);
  }

  const clipboardOriginal = '# Smoke fixture\n\ninitial text\n';
  await clickMode(window, 'Source');
  await window.webContents.executeJavaScript(`(() => {
    const editor = document.querySelector('.cm-content');
    if (!editor) throw new Error('Clipboard source editor was not available.');
    editor.focus();
  })()`);
  await sendShortcut(window, 'A');
  await sendShortcut(window, 'C');
  const copiedText = clipboard.readText();
  if (copiedText !== clipboardOriginal) {
    throw new Error(`Copy smoke failed: ${JSON.stringify({ copiedText })}`);
  }
  clipboard.writeText('pasted clipboard text');
  await sendShortcut(window, 'V');
  let clipboardPasted = await readUi(window);
  if (!clipboardPasted.sourceText.includes('pasted clipboard text')) {
    throw new Error(`Paste smoke failed: ${JSON.stringify(clipboardPasted)}`);
  }
  await sendShortcut(window, 'A');
  await sendShortcut(window, 'X');
  const clipboardCut = await readUi(window);
  if (clipboardCut.sourceText !== '') {
    throw new Error(`Cut smoke failed: ${JSON.stringify(clipboardCut)}`);
  }
  clipboard.writeText(clipboardOriginal);
  await sendShortcut(window, 'V');
  clipboardPasted = await readUi(window);
  if (!clipboardPasted.sourceText.includes('Smoke fixture') || !clipboardPasted.sourceText.includes('initial text')) {
    throw new Error(`Clipboard restore smoke failed: ${JSON.stringify(clipboardPasted)}`);
  }

  const clipboardImageBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  clipboard.writeImage(nativeImage.createFromBuffer(clipboardImageBytes));
  const nativeClipboardImage = await window.webContents.executeJavaScript(`window.sora.readClipboardImage().then((image) => ({
    hasImage: Boolean(image),
    byteLength: image?.bytes?.byteLength ?? 0,
  }))`);
  if (!nativeClipboardImage.hasImage || nativeClipboardImage.byteLength === 0) {
    throw new Error(`Native clipboard image bridge smoke failed: ${JSON.stringify(nativeClipboardImage)}`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const editor = document.querySelector('.cm-content');
    if (!editor) throw new Error('Clipboard image paste target was not available.');
    const data = new DataTransfer();
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data });
    editor.dispatchEvent(event);
  })()`);
  const imagePasteDeadline = Date.now() + 5_000;
  let imagePasted = await readUi(window);
  while (Date.now() < imagePasteDeadline && !/assets\/clipboard-image(?:-\d+)?\.png/.test(imagePasted.sourceText)) {
    await wait(100);
    imagePasted = await readUi(window);
  }
  const pastedImageMatch = /assets\/clipboard-image(?:-\d+)?\.png/.exec(imagePasted.sourceText);
  const pastedImagePath = pastedImageMatch ? path.join(fixtureDirectory, pastedImageMatch[0].replaceAll('/', path.sep)) : undefined;
  if (!pastedImageMatch || !pastedImagePath || !fs.existsSync(pastedImagePath)) {
    throw new Error(`Clipboard image paste smoke failed: ${JSON.stringify({ imagePasted, pastedImagePath })}`);
  }

  app.emit('second-instance', {}, ['electron', lineEndingPath]);
  const lineEndingOpenDeadline = Date.now() + 5_000;
  let lineEndingOpened = await readUi(window);
  while (Date.now() < lineEndingOpenDeadline && (lineEndingOpened.documentName !== 'crlf.md' || !lineEndingOpened.sourceText.includes('CRLF fixture'))) {
    await wait(100);
    lineEndingOpened = await readUi(window);
  }
  if (lineEndingOpened.documentName !== 'crlf.md' || !lineEndingOpened.sourceText.includes('CRLF fixture')) {
    throw new Error(`CRLF open smoke failed: ${JSON.stringify(lineEndingOpened)}`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const editor = document.querySelector('.cm-content');
    if (!editor) throw new Error('CRLF source editor was not available.');
    editor.focus();
    if (!document.execCommand('insertText', false, ' edited')) throw new Error('CRLF edit command was rejected.');
  })()`);
  await window.webContents.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true }))`);
  const lineEndingSaveDeadline = Date.now() + 5_000;
  let lineEndingBytes = fs.readFileSync(lineEndingPath);
  while (Date.now() < lineEndingSaveDeadline && !lineEndingBytes.toString('utf8').includes(' edited')) {
    await wait(100);
    lineEndingBytes = fs.readFileSync(lineEndingPath);
  }
  const lineEndingText = lineEndingBytes.toString('utf8');
  const lineEndingWithoutCrlf = lineEndingText.replaceAll('\r\n', '');
  const lineEndingRoundtrip = {
    hasUtf8Bom: lineEndingBytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])),
    hasCrlf: lineEndingText.includes('\r\n'),
    hasLoneLf: lineEndingWithoutCrlf.includes('\n'),
    edited: lineEndingText.includes(' edited'),
  };
  if (!lineEndingRoundtrip.hasUtf8Bom || !lineEndingRoundtrip.hasCrlf || lineEndingRoundtrip.hasLoneLf || !lineEndingRoundtrip.edited) {
    throw new Error(`CRLF/BOM roundtrip smoke failed: ${JSON.stringify(lineEndingRoundtrip)}`);
  }
  app.emit('second-instance', {}, ['electron', fixturePath]);
  const fixtureAfterLineEndingDeadline = Date.now() + 5_000;
  let fixtureAfterLineEnding = await readUi(window);
  while (Date.now() < fixtureAfterLineEndingDeadline && (fixtureAfterLineEnding.documentName !== 'smoke.md' || !fixtureAfterLineEnding.sourceText.includes('Smoke fixture'))) {
    await wait(100);
    fixtureAfterLineEnding = await readUi(window);
  }
  if (fixtureAfterLineEnding.documentName !== 'smoke.md' || !fixtureAfterLineEnding.sourceText.includes('Smoke fixture')) {
    throw new Error(`Fixture reopen after CRLF smoke failed: ${JSON.stringify(fixtureAfterLineEnding)}`);
  }

  await window.webContents.executeJavaScript(`(() => {
    const button = [...document.querySelectorAll('button')].find((candidate) => candidate.textContent?.trim() === '插入图片');
    if (!button) throw new Error('Insert image button not found.');
    button.click();
  })()`);
  const attachmentDeadline = Date.now() + 5_000;
  let attachmentInserted = await readUi(window);
  while (Date.now() < attachmentDeadline && !attachmentInserted.sourceText.includes('assets/smoke-image.png')) {
    await wait(100);
    attachmentInserted = await readUi(window);
  }
  const copiedImagePath = path.join(fixtureDirectory, 'assets', 'smoke-image.png');
  if (!attachmentInserted.sourceText.includes('assets/smoke-image.png') || !fs.existsSync(copiedImagePath)) {
    throw new Error(`Attachment flow smoke failed: ${JSON.stringify({ attachmentInserted, copiedImagePath })}`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const button = [...document.querySelectorAll('button')].find((candidate) => candidate.textContent?.trim() === '导出 HTML');
    if (!button) throw new Error('Export HTML button not found.');
    button.click();
  })()`);
  const exportDeadline = Date.now() + 5_000;
  while (Date.now() < exportDeadline && !fs.existsSync(exportedHtmlPath)) await wait(100);
  const exportedHtml = fs.existsSync(exportedHtmlPath) ? fs.readFileSync(exportedHtmlPath, 'utf8') : '';
  if (!exportedHtml.includes('<!doctype html>') || !exportedHtml.includes('Smoke fixture') || exportedHtml.includes('<script')) {
    throw new Error(`HTML export smoke failed: ${JSON.stringify({ exportedHtmlPath, exportedHtml })}`);
  }

  await clickMode(window, 'Live');
  await window.webContents.executeJavaScript(`(() => {
    const paragraph = document.querySelector('.inline-editor-content [data-md-block="paragraph"]');
    if (!paragraph) throw new Error('Inline paragraph was not rendered.');
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(paragraph);
    selection?.removeAllRanges();
    selection?.addRange(range);
    if (!document.execCommand('insertText', false, 'live edit')) throw new Error('Inline edit command was rejected.');
  })()`);
  await wait(250);
  await clickMode(window, 'Source');
  const liveEdited = await readUi(window);
  if (!liveEdited.sourceText.includes('live edit') || !liveEdited.sourceText.includes('# Smoke fixture')) {
    throw new Error(`Inline source mapping smoke failed: ${JSON.stringify(liveEdited)}`);
  }

  await clickMode(window, 'Source');
  const focused = await window.webContents.executeJavaScript(`(() => {
    const editor = document.querySelector('.cm-content');
    editor?.focus();
    return Boolean(editor);
  })()`);
  if (!focused) throw new Error('Source editor was not available for edit smoke.');

  await window.webContents.executeJavaScript(`(() => {
    const editor = document.querySelector('.cm-content');
    editor?.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, bubbles: true, cancelable: true }));
  })()`);
  const searchDeadline = Date.now() + 3_000;
  let searchUi = await readUi(window);
  while (Date.now() < searchDeadline && (!searchUi.hasSearchPanel || !searchUi.hasReplaceField)) {
    await wait(100);
    searchUi = await readUi(window);
  }
  if (!searchUi.hasSearchPanel || !searchUi.hasReplaceField) {
    throw new Error(`Find/replace smoke failed to open the CodeMirror search panel: ${JSON.stringify(searchUi)}`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    const search = document.querySelector('.cm-search input[name="search"]');
    const replace = document.querySelector('.cm-search input[name="replace"]');
    const replaceAll = document.querySelector('.cm-search button[name="replaceAll"]');
    if (!setValue || !search || !replace || !replaceAll) throw new Error('CodeMirror replace controls not found.');
    setValue.call(search, 'live edit');
    search.dispatchEvent(new KeyboardEvent('keyup', { key: 't', bubbles: true }));
    setValue.call(replace, 'replaced text');
    replace.dispatchEvent(new KeyboardEvent('keyup', { key: 't', bubbles: true }));
    replaceAll.click();
    document.querySelector('.cm-search input[name="search"]')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  })()`);
  await wait(150);
  const replaced = await readUi(window);
  if (!replaced.sourceText.includes('replaced text') || replaced.sourceText.includes('live edit')) {
    throw new Error(`Find/replace smoke failed: ${JSON.stringify(replaced)}`);
  }
  await window.webContents.executeJavaScript(`document.execCommand('insertText', false, '\\nsmoke edit')`);

  const editDeadline = Date.now() + 3_000;
  let edited = await readUi(window);
  while (Date.now() < editDeadline && !edited.sourceText.includes('smoke edit')) {
    await wait(100);
    edited = await readUi(window);
  }
  if (!edited.sourceText.includes('smoke edit')) {
    throw new Error(`Edit flow smoke failed: ${JSON.stringify(edited)}`);
  }

  await window.webContents.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true }))`);
  const saveDeadline = Date.now() + 5_000;
  let savedSource = fs.readFileSync(fixturePath, 'utf8');
  while (Date.now() < saveDeadline && !savedSource.includes('smoke edit')) {
    await wait(100);
    savedSource = fs.readFileSync(fixturePath, 'utf8');
  }
  if (!savedSource.includes('smoke edit')) {
    throw new Error(`Save flow smoke failed: ${JSON.stringify({ edited, savedSource })}`);
  }

  await window.webContents.executeJavaScript(`(() => {
    const editor = document.querySelector('.cm-content');
    if (!editor) throw new Error('Source editor was not available for empty recovery smoke.');
    editor.focus();
    document.execCommand('selectAll');
    document.execCommand('delete');
  })()`);
  const emptyEditDeadline = Date.now() + 3_000;
  let emptied = await readUi(window);
  while (Date.now() < emptyEditDeadline && emptied.sourceText !== '') {
    await wait(100);
    emptied = await readUi(window);
  }
  if (emptied.sourceText !== '') {
    throw new Error(`Empty document edit smoke failed: ${JSON.stringify(emptied)}`);
  }
  const emptyRecoveryDeadline = Date.now() + 5_000;
  let emptyRecovery;
  let emptyRecoveryFile;
  while (Date.now() < emptyRecoveryDeadline && !emptyRecovery) {
    const recoveryDirectory = path.join(smokeUserData, 'recovery');
    for (const name of fs.readdirSync(recoveryDirectory)) {
      if (!name.endsWith('.json')) continue;
      const candidatePath = path.join(recoveryDirectory, name);
      try {
        const candidate = JSON.parse(fs.readFileSync(candidatePath, 'utf8'));
        if (candidate.documentId === fixturePath && candidate.sourceText === '') {
          emptyRecovery = candidate;
          emptyRecoveryFile = candidatePath;
          break;
        }
      } catch {
        // Ignore a snapshot while its atomic write is still in flight.
      }
    }
    if (!emptyRecovery) await wait(100);
  }
  if (!emptyRecovery) {
    throw new Error('Empty source text was not written to a recovery snapshot.');
  }
  if (emptyRecoveryFile) fs.unlinkSync(emptyRecoveryFile);
  app.emit('second-instance', {}, ['electron', fixturePath]);
  const reopenAfterEmptyDeadline = Date.now() + 5_000;
  let reopenedAfterEmpty = await readUi(window);
  while (Date.now() < reopenAfterEmptyDeadline && (reopenedAfterEmpty.documentName !== 'smoke.md' || !reopenedAfterEmpty.sourceText.includes('Smoke fixture'))) {
    await wait(100);
    reopenedAfterEmpty = await readUi(window);
  }
  if (reopenedAfterEmpty.documentName !== 'smoke.md' || !reopenedAfterEmpty.sourceText.includes('Smoke fixture')) {
    throw new Error(`Reopen after empty recovery smoke failed: ${JSON.stringify(reopenedAfterEmpty)}`);
  }

  await clickMode(window, 'Source');
  await window.webContents.executeJavaScript(`document.execCommand('insertText', false, '\\nlocal dirty')`);
  const conflictEditDeadline = Date.now() + 3_000;
  let conflictEdited = await readUi(window);
  while (Date.now() < conflictEditDeadline && !conflictEdited.sourceText.includes('local dirty')) {
    await wait(100);
    conflictEdited = await readUi(window);
  }
  if (!conflictEdited.sourceText.includes('local dirty')) {
    throw new Error(`Conflict setup edit smoke failed: ${JSON.stringify(conflictEdited)}`);
  }
  fs.writeFileSync(fixturePath, '# External version\n\nchanged outside SoraWriter\n', 'utf8');
  const conflictDeadline = Date.now() + 5_000;
  let conflict = await readUi(window);
  while (Date.now() < conflictDeadline && !conflict.hasConflictBanner) {
    await wait(100);
    conflict = await readUi(window);
  }
  if (!conflict.hasConflictBanner || conflict.status !== '外部冲突') {
    throw new Error(`External conflict smoke failed: ${JSON.stringify(conflict)}`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const button = [...document.querySelectorAll('button')].find((candidate) => candidate.textContent?.includes('查看只读差异'));
    if (!button) throw new Error('Conflict diff button not found.');
    button.click();
  })()`);
  const diffDeadline = Date.now() + 3_000;
  let conflictDiff = await readUi(window);
  while (Date.now() < diffDeadline && !conflictDiff.hasConflictDiff) {
    await wait(100);
    conflictDiff = await readUi(window);
  }
  if (!conflictDiff.hasConflictDiff) {
    throw new Error(`Conflict diff smoke failed: ${JSON.stringify(conflictDiff)}`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const button = [...document.querySelectorAll('button')].find((candidate) => candidate.textContent?.includes('重新加载外部版本'));
    if (!button) throw new Error('External reload button not found.');
    button.click();
  })()`);
  const reloadDeadline = Date.now() + 3_000;
  let reloaded = await readUi(window);
  while (Date.now() < reloadDeadline && (reloaded.hasConflictBanner || reloaded.status !== '已保存')) {
    await wait(100);
    reloaded = await readUi(window);
  }
  if (reloaded.hasConflictBanner || reloaded.status !== '已保存' || !reloaded.sourceText.includes('External version')) {
    throw new Error(`External reload smoke failed: ${JSON.stringify(reloaded)}`);
  }

  const rawFixturePath = path.join(fixtureDirectory, 'raw.md');
  const invalidUtf8Path = path.join(fixtureDirectory, 'invalid-utf8.md');
  const largeFixturePath = path.join(fixtureDirectory, 'large.md');
  const complexFixturePath = path.join(fixtureDirectory, 'complex.md');
  fs.writeFileSync(rawFixturePath, [
    '<div><strong>safe raw block</strong></div>',
    '<label>Extended field <input type="text" placeholder="Type here"></label>',
    '<button type="button" data-html-test="button" onclick="window.__blocked = true">Extended button</button>',
    '<script>window.__blocked = true</script>',
    '<iframe src="https://attacker.invalid"></iframe>',
    '',
  ].join('\n'), 'utf8');
  fs.writeFileSync(invalidUtf8Path, Buffer.from([0x23, 0xc3, 0x28]));
  fs.writeFileSync(largeFixturePath, Array.from({ length: 100_000 }, (_, index) => `Line ${index}`).join('\n'), 'utf8');
  fs.writeFileSync(complexFixturePath, [
    '---',
    'title: Complex smoke fixture',
    '---',
    '',
    '# Complex blocks',
    '',
    '$$',
    'x^2',
    '$$',
    '',
    '```mermaid',
    'graph TD; A-->B',
    '```',
    '',
    '```typescript',
    'const answer: number = 42;',
    '```',
    '',
    'Editable alpha',
    '',
    'Energy is $E = mc^2$.',
    '',
    `![local image](${imageFixturePath})`,
    '',
    'A note.[^1]',
    '',
    '[^1]: Footnote text.',
    '',
    '\\*literal asterisk*',
    '',
    '* [x] highlighted code',
    '* [ ] pending task',
    '',
    '> first quote',
    '>',
    '> > nested quote',
    '',
    '* first item',
    '* second item',
    '',
    '  * nested item',
    '',
    '1. ordered one',
    '2. ordered two',
    '',
    '| A | B |',
    '| - | - |',
    '| 1 | 2 |',
    '',
    '<details>',
    '<summary>Raw block</summary>',
    '',
    'raw HTML stays in source mode',
    '',
    '</details>',
    '',
  ].join('\n'), 'utf8');
  app.emit('second-instance', {}, ['electron', rawFixturePath]);
  const rawOpenDeadline = Date.now() + 5_000;
  let rawOpened = await readUi(window);
  while (Date.now() < rawOpenDeadline && (rawOpened.documentName !== 'raw.md' || !rawOpened.sourceText.includes('safe raw block'))) {
    await wait(100);
    rawOpened = await readUi(window);
  }
  if (rawOpened.documentName !== 'raw.md' || !rawOpened.sourceText.includes('safe raw block')) {
    throw new Error(`Raw HTML fixture open failed: ${JSON.stringify(rawOpened)}`);
  }
  await clickMode(window, 'Split');
  // ADR-031: HTML safety is an application setting, not a per-document trust
  // prompt. With the setting off, safe structures render inline and extended
  // controls stay out; turning it on moves the result into the script-free
  // sandbox frame.
  const rawDefaultDeadline = Date.now() + 5_000;
  let rawDefault = await readUi(window);
  while (Date.now() < rawDefaultDeadline && !rawDefault.hasSafeRawHtml) {
    await wait(100);
    rawDefault = await readUi(window);
  }
  if (!rawDefault.hasSafeRawHtml || rawDefault.hasRawHtmlNotice
    || rawDefault.hasExtendedHtmlControl || rawDefault.hasRawHtmlSandbox) {
    throw new Error(`Default raw HTML safety smoke failed: ${JSON.stringify(rawDefault)}`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const settings = document.querySelector('.settings-button');
    if (!(settings instanceof HTMLElement)) throw new Error('Settings button was not found.');
    settings.click();
  })()`);
  await waitForCondition(window, `Boolean(document.querySelector('#settings-extended-html'))`, 'Extended HTML toggle');
  await window.webContents.executeJavaScript(`(() => {
    const toggle = document.querySelector('#settings-extended-html');
    if (!(toggle instanceof HTMLElement)) throw new Error('Extended HTML toggle was not found.');
    toggle.click();
  })()`);
  await waitForCondition(
    window,
    `document.querySelector('#settings-extended-html')?.getAttribute('aria-checked') === 'true'`,
    'Extended HTML toggle enabled',
  );
  await window.webContents.executeJavaScript(`(() => {
    const save = document.querySelector('.settings-footer .btn-save');
    if (!(save instanceof HTMLElement)) throw new Error('Settings save button was not found.');
    save.click();
  })()`);
  const sandboxDeadline = Date.now() + 5_000;
  let rawSandbox = await readUi(window);
  while (Date.now() < sandboxDeadline && !rawSandbox.hasRawHtmlSandbox) {
    await wait(100);
    rawSandbox = await readUi(window);
  }
  if (!rawSandbox.hasRawHtmlSandbox) {
    throw new Error(`Raw HTML sandbox smoke failed: ${JSON.stringify(rawSandbox)}`);
  }
  // Restore the default so later Live assertions see the inline safe path.
  await window.webContents.executeJavaScript(`(() => {
    const settings = document.querySelector('.settings-button');
    if (!(settings instanceof HTMLElement)) throw new Error('Settings button was not found.');
    settings.click();
  })()`);
  await waitForCondition(window, `Boolean(document.querySelector('#settings-extended-html'))`, 'Extended HTML toggle');
  await window.webContents.executeJavaScript(`(() => {
    const toggle = document.querySelector('#settings-extended-html');
    if (!(toggle instanceof HTMLElement)) throw new Error('Extended HTML toggle was not found.');
    toggle.click();
  })()`);
  // The draft only reaches the save handler after React commits the toggle, so
  // saving in the same tick would persist the previous value.
  await waitForCondition(
    window,
    `document.querySelector('#settings-extended-html')?.getAttribute('aria-checked') === 'false'`,
    'Extended HTML toggle disabled',
  );
  await window.webContents.executeJavaScript(`(() => {
    const save = document.querySelector('.settings-footer .btn-save');
    if (!(save instanceof HTMLElement)) throw new Error('Settings save button was not found.');
    save.click();
  })()`);
  await waitForCondition(
    window,
    `!document.querySelector('iframe.raw-html-sandbox')`,
    'extended HTML sandbox removal',
  );

  app.emit('second-instance', {}, ['electron', invalidUtf8Path]);
  const invalidUtf8Deadline = Date.now() + 5_000;
  let invalidUtf8 = await readUi(window);
  while (Date.now() < invalidUtf8Deadline && !invalidUtf8.operationError.includes('UTF-8')) {
    await wait(100);
    invalidUtf8 = await readUi(window);
  }
  if (!invalidUtf8.operationError.includes('UTF-8') || invalidUtf8.documentName !== 'raw.md') {
    throw new Error(`Invalid UTF-8 rejection smoke failed: ${JSON.stringify(invalidUtf8)}`);
  }

  app.emit('second-instance', {}, ['electron', absoluteImageFixturePath]);
  const absoluteImageDeadline = Date.now() + 5_000;
  let absoluteImageOpened = await readUi(window);
  while (Date.now() < absoluteImageDeadline && (absoluteImageOpened.documentName !== 'absolute-image.md' || !absoluteImageOpened.hasDataImage)) {
    await wait(100);
    absoluteImageOpened = await readUi(window);
  }
  if (absoluteImageOpened.documentName !== 'absolute-image.md' || !absoluteImageOpened.hasDataImage) {
    throw new Error(`Windows absolute image preview smoke failed: ${JSON.stringify(absoluteImageOpened)}`);
  }

  app.emit('second-instance', {}, ['electron', largeFixturePath]);
  const largeOpenDeadline = Date.now() + 15_000;
  let largeOpened = await readUi(window);
  while (Date.now() < largeOpenDeadline && largeOpened.documentName !== 'large.md') {
    await wait(150);
    largeOpened = await readUi(window);
  }
  if (largeOpened.documentName !== 'large.md' || !largeOpened.hasDeferredPreviewNotice || largeOpened.hasMarkdownPreview) {
    throw new Error(`Large document preview deferral smoke failed: ${JSON.stringify(largeOpened)}`);
  }

  app.emit('second-instance', {}, ['electron', complexFixturePath]);
  const complexOpenDeadline = Date.now() + 5_000;
  let complexOpened = await readUi(window);
  while (Date.now() < complexOpenDeadline && complexOpened.documentName !== 'complex.md') {
    await wait(100);
    complexOpened = await readUi(window);
  }
  if (complexOpened.documentName !== 'complex.md' || !complexOpened.sourceText.includes('raw HTML stays in source mode')) {
    throw new Error(`Complex fixture open smoke failed: ${JSON.stringify(complexOpened)}`);
  }
  await clickMode(window, 'Live');
  const complexLiveDeadline = Date.now() + 5_000;
  let complexLive = await readUi(window);
  while (Date.now() < complexLiveDeadline && (!complexLive.placeholderTypes.includes('原始 HTML')
    || !Object.values(complexLive.liveComplexPreview).every(Boolean))) {
    await wait(100);
    complexLive = await readUi(window);
  }
  if (!complexLive.placeholderTypes.includes('原始 HTML')
    || !Object.values(complexLive.liveComplexPreview).every(Boolean)) {
    throw new Error(`Live complex rendered card smoke failed: ${JSON.stringify(complexLive)}`);
  }
  if (!complexLive.liveComplexChrome.barePreview
    || !complexLive.liveComplexChrome.labelsHidden
    || !complexLive.liveComplexChrome.noActionButtons
    || complexLive.hasPlaceholderActionButtons) {
    throw new Error(`Live complex bare preview smoke failed: ${JSON.stringify(complexLive.liveComplexChrome)}`);
  }
  // Adjacent lists separated only by a blank line belong to one source range, so
  // the fixture's unordered and ordered lists project as a single placeholder
  // that renders both root lists plus the nested one.
  if (complexLive.liveStructuredBlocks.quotePlaceholders !== 1
    || complexLive.liveStructuredBlocks.listPlaceholders !== 1
    || complexLive.liveStructuredBlocks.rootQuotes !== 1
    || complexLive.liveStructuredBlocks.nestedQuotes !== 1
    || complexLive.liveStructuredBlocks.quoteHasSourceMarker
    || complexLive.liveStructuredBlocks.rootLists !== 2
    || complexLive.liveStructuredBlocks.nestedLists !== 1
    || complexLive.liveStructuredBlocks.listHasSourceMarker) {
    throw new Error(`Live quote/list structure smoke failed: ${JSON.stringify(complexLive.liveStructuredBlocks)}`);
  }
  if (!Object.values(complexLive.liveInlineSyntax).every(Boolean)) {
    throw new Error(`Live inline syntax rendering smoke failed: ${JSON.stringify(complexLive.liveInlineSyntax)}`);
  }
  if (complexLive.liveTaskList.count !== 1
    || complexLive.liveTaskList.checked !== true
    || !complexLive.liveTaskList.enabled
    || !complexLive.liveTaskList.sourceEditorHidden
    || complexLive.liveTaskList.editing) {
    throw new Error(`Live task list chrome smoke failed: ${JSON.stringify(complexLive.liveTaskList)}`);
  }
  if (complexLive.liveRawHtml.count !== 1 || !complexLive.liveRawHtml.completeDetails) {
    throw new Error(`Live raw HTML grouping smoke failed: ${JSON.stringify(complexLive.liveRawHtml)}`);
  }
  // A pointer press inside a Live code block must reach the textarea and place a
  // caret, never select the whole block. The highlight layer sits on top of the
  // textarea, so it has to stay non-interactive for that to work; a synthetic
  // event dispatched on it would bypass `pointer-events` and prove nothing.
  const codeFocus = await window.webContents.executeJavaScript(`(() => {
    const block = document.querySelector('[data-md-editor-kind="code"]');
    const highlight = block?.querySelector('[data-md-code-highlight]');
    const textarea = block?.querySelector('textarea[data-md-source-text]');
    if (!(block instanceof HTMLElement) || !(highlight instanceof HTMLElement) || !(textarea instanceof HTMLTextAreaElement)) return null;
    const highlightInteractive = getComputedStyle(highlight).pointerEvents !== 'none';
    textarea.focus();
    return {
      highlightInteractive,
      focused: document.activeElement === textarea,
      editing: block.dataset.mdEditing === 'true',
      selectionStart: textarea.selectionStart,
      selectionEnd: textarea.selectionEnd,
      length: textarea.value.length,
    };
  })()`);
  if (!codeFocus?.focused || codeFocus.highlightInteractive || codeFocus.editing
    || codeFocus.selectionStart !== codeFocus.selectionEnd) {
    throw new Error(`Live code focus smoke failed: ${JSON.stringify(codeFocus)}`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const textarea = document.querySelector('[data-md-editor-kind="code"] textarea[data-md-source-text]');
    if (!(textarea instanceof HTMLTextAreaElement)) throw new Error('Editable Live code block not found.');
    textarea.focus();
    textarea.value = textarea.value.replace('42', '43');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }));
  })()`);
  await wait(200);
  const codeEditedInLive = await window.webContents.executeJavaScript(`(() => ({
    live: [...document.querySelectorAll('.mode-button')].some((button) => button.textContent?.trim() === 'Live' && button.classList.contains('mode-button-active')),
    value: document.querySelector('[data-md-editor-kind="code"] textarea[data-md-source-text]')?.value ?? '',
    highlighted: Boolean(document.querySelector('[data-md-editor-kind="code"] [data-md-code-highlight] .hljs-keyword')),
  }))()`);
  if (!codeEditedInLive.live || !codeEditedInLive.value.includes('43') || !codeEditedInLive.highlighted) {
    throw new Error(`Live direct code edit failed: ${JSON.stringify(codeEditedInLive)}`);
  }
  const localSourceOpened = await window.webContents.executeJavaScript(`(() => {
    const block = document.querySelector('[data-md-placeholder="数学公式"]');
    if (!(block instanceof HTMLElement)) return false;
    block.click();
    const textarea = block.querySelector('[data-md-source-text]');
    return block.getAttribute('data-md-editing') === 'true'
      && textarea instanceof HTMLTextAreaElement
      && textarea.value.includes('x^2')
      && textarea.compareDocumentPosition(block.querySelector('[data-md-preview]')) === Node.DOCUMENT_POSITION_FOLLOWING;
  })()`);
  if (!localSourceOpened) throw new Error('Live local source editor did not open for the math block.');
  await window.webContents.executeJavaScript(`(() => {
    const block = document.querySelector('[data-md-placeholder="数学公式"]');
    const textarea = block?.querySelector('[data-md-source-text]');
    if (!(textarea instanceof HTMLTextAreaElement)) throw new Error('Live local source textarea not found.');
    textarea.value = textarea.value.replace('x^2', 'x^3');
    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }));
  })()`);
  await wait(250);
  const localSourceApplied = await readUi(window);
  if (!localSourceApplied.modeButtons.find((button) => button.label === 'Live' && button.active)
    || !localSourceApplied.inlineText.includes('x3')) {
    throw new Error(`Live local source edit did not remain in Live: ${JSON.stringify(localSourceApplied)}`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const button = document.querySelector('button[title="撤销"]');
    if (!(button instanceof HTMLButtonElement) || button.disabled) throw new Error('Live local edit undo is unavailable.');
    button.click();
  })()`);
  await wait(200);
  const localSourceUndone = await window.webContents.executeJavaScript(`(() => ({
    live: [...document.querySelectorAll('.mode-button')].some((button) => button.textContent?.trim() === 'Live' && button.classList.contains('mode-button-active')),
    math: document.querySelector('[data-md-placeholder="数学公式"] .katex')?.textContent ?? '',
  }))()`);
  if (!localSourceUndone.live || !localSourceUndone.math.includes('x2')) {
    throw new Error(`Live local source edit undo failed: ${JSON.stringify(localSourceUndone)}`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const button = document.querySelector('button[title="重做"]');
    if (!(button instanceof HTMLButtonElement) || button.disabled) throw new Error('Live local edit redo is unavailable.');
    button.click();
  })()`);
  await wait(200);
  const localSourceRedone = await window.webContents.executeJavaScript(`(() => ({
    live: [...document.querySelectorAll('.mode-button')].some((button) => button.textContent?.trim() === 'Live' && button.classList.contains('mode-button-active')),
    math: document.querySelector('[data-md-placeholder="数学公式"] .katex')?.textContent ?? '',
  }))()`);
  if (!localSourceRedone.live || !localSourceRedone.math.includes('x3')) {
    throw new Error(`Live local source edit redo failed: ${JSON.stringify(localSourceRedone)}`);
  }
  const mermaidSourceAbovePreview = await window.webContents.executeJavaScript(`(() => {
    const block = document.querySelector('[data-md-editor-kind="mermaid"]');
    if (!(block instanceof HTMLElement)) return false;
    block.click();
    const textarea = block.querySelector('[data-md-source-text]');
    const preview = block.querySelector('[data-md-preview]');
    return textarea instanceof HTMLTextAreaElement
      && textarea.value.includes('graph TD')
      && preview instanceof HTMLElement
      && textarea.compareDocumentPosition(preview) === Node.DOCUMENT_POSITION_FOLLOWING;
  })()`);
  if (!mermaidSourceAbovePreview) throw new Error('Mermaid source editor did not open above its preview.');

  console.log(JSON.stringify({ initial, menuLabels, fileMenuLabels, updateAvailable, recentOpened, recoveryPreview, recoveryRestored, recoveryDiscarded, englishClosePrompts, imeShortcutGuard, live, source, split, opened, nativeClipboardImage, imagePasted, copiedText, clipboardPasted, clipboardCut, lineEndingOpened, lineEndingRoundtrip, fixtureAfterLineEnding, attachmentInserted, searchUi, replaced, edited, savedSource, emptied, emptyRecovery, reopenedAfterEmpty, conflictEdited, conflict, conflictDiff, reloaded, rawOpened, exportedHtmlPath, rawDefault, rawSandbox, invalidUtf8, absoluteImageOpened, largeOpened, complexLive, mermaidSourceAbovePreview }));
  app.exit(0);
}).catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  app.exit(1);
});

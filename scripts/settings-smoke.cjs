/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, screen } = require('electron');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForWindow(timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const window = BrowserWindow.getAllWindows().find((candidate) => !candidate.isDestroyed());
    if (window) return window;
    await wait(100);
  }
  throw new Error('SoraWriter did not create a BrowserWindow.');
}

async function readSettings(userDataPath) {
  return JSON.parse(await fs.promises.readFile(path.join(userDataPath, 'settings.json'), 'utf8'));
}

async function readUi(window) {
  return window.webContents.executeJavaScript(`(() => ({
    theme: document.documentElement.dataset.theme,
    mode: [...document.querySelectorAll('.mode-button')].find((button) => button.classList.contains('mode-button-active'))?.textContent?.trim(),
    locale: document.querySelector('.locale-control .select-dropdown-value')?.textContent?.trim(),
    settingsOpen: Boolean(document.querySelector('.settings-panel')),
    autoSave: document.querySelector('#settings-autosave')?.getAttribute('aria-checked'),
    extendedHtml: document.querySelector('#settings-extended-html')?.getAttribute('aria-checked'),
    checkUpdatesOnStartup: document.querySelector('#settings-check-updates')?.getAttribute('aria-checked'),
    maxSnapshots: document.querySelector('#settings-max')?.value,
    settingsValues: [...document.querySelectorAll('.settings-panel .select-dropdown-trigger')].map((button) => ({ id: button.id, value: button.textContent?.trim() })),
  }))()`);
}

async function choose(window, id, label) {
  await window.webContents.executeJavaScript(`(() => {
    const trigger = document.querySelector(${JSON.stringify(`#${id}`)});
    if (!(trigger instanceof HTMLElement)) throw new Error('Settings trigger not found: ' + ${JSON.stringify(id)});
    trigger.click();
  })()`);
  await wait(50);
  await window.webContents.executeJavaScript(`(() => {
    const option = [...document.querySelectorAll('body > .select-dropdown-menu [role="option"]')]
      .find((candidate) => candidate.textContent?.trim().includes(${JSON.stringify(label)}));
    if (!(option instanceof HTMLElement)) throw new Error('Settings option not found: ' + ${JSON.stringify(label)});
    option.click();
  })()`);
  await wait(50);
}

const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'sorawriter-settings-smoke-'));
const initialSettings = {
  schemaVersion: 7,
  locale: 'zh-CN',
  theme: 'system',
  defaultMode: 'split',
  autoSaveEnabled: false,
  extendedHtmlEnabled: false,
  checkUpdatesOnStartup: false,
  recentFiles: [],
  snapshotDebounceMs: 1_500,
  snapshotMaxPerDocument: 10,
  snapshotRetentionDays: 7,
};
app.setPath('userData', userDataPath);

app.whenReady().then(async () => {
  const workArea = screen.getPrimaryDisplay().workArea;
  const savedWindowState = {
    width: Math.min(workArea.width, Math.max(900, Math.round(workArea.width * 0.62))),
    height: Math.min(workArea.height, Math.max(600, Math.round(workArea.height * 0.62))),
    maximized: false,
  };
  savedWindowState.x = workArea.x + Math.round((workArea.width - savedWindowState.width) / 2);
  savedWindowState.y = workArea.y + Math.round((workArea.height - savedWindowState.height) / 2);
  fs.writeFileSync(path.join(userDataPath, 'settings.json'), JSON.stringify({
    ...initialSettings,
    windowState: savedWindowState,
  }, null, 2), 'utf8');
  await import(pathToFileURL(path.resolve(__dirname, '../.vite/build/main.js')).href);
  const window = await waitForWindow();
  const visibleDeadline = Date.now() + 5_000;
  while (Date.now() < visibleDeadline && !window.isVisible()) await wait(50);
  if (!window.isVisible()) throw new Error('SoraWriter window did not become visible for settings smoke.');
  await wait(100);

  const restoredBounds = window.getBounds();
  if (['x', 'y', 'width', 'height'].some((key) => Math.abs(restoredBounds[key] - savedWindowState[key]) > 2)) {
    throw new Error(`Saved window state was not restored: ${JSON.stringify({ savedWindowState, restoredBounds })}`);
  }
  const adjustedWindowState = {
    x: Math.min(workArea.x + workArea.width - Math.max(900, savedWindowState.width - 40), savedWindowState.x + 20),
    y: Math.min(workArea.y + workArea.height - Math.max(600, savedWindowState.height - 40), savedWindowState.y + 20),
    width: Math.max(900, savedWindowState.width - 40),
    height: Math.max(600, savedWindowState.height - 40),
    maximized: false,
  };
  window.setBounds(adjustedWindowState);
  const adjustedBounds = window.getBounds();
  const windowStateDeadline = Date.now() + 3_000;
  let persistedWindowState;
  while (Date.now() < windowStateDeadline) {
    try {
      persistedWindowState = (await readSettings(userDataPath)).windowState;
      if (persistedWindowState
        && ['x', 'y', 'width', 'height'].every((key) => Math.abs(persistedWindowState[key] - adjustedWindowState[key]) <= 2)) break;
    } catch {
      // Ignore an atomic write in progress.
    }
    await wait(50);
  }
  if (!persistedWindowState
    || ['x', 'y', 'width', 'height'].some((key) => Math.abs(persistedWindowState[key] - adjustedWindowState[key]) > 2)) {
    throw new Error(`Adjusted window state was not persisted: ${JSON.stringify({ adjustedWindowState, adjustedBounds, persistedWindowState })}`);
  }

  await window.webContents.executeJavaScript(`document.querySelector('.settings-button')?.click()`);
  await wait(100);
  const initial = await readUi(window);
  if (!initial.settingsOpen || initial.settingsValues.some(({ value }) => !value)) {
    throw new Error(`Settings controls are empty or dialog did not open: ${JSON.stringify(initial)}`);
  }

  await choose(window, 'settings-theme', '深色');
  await choose(window, 'settings-locale', 'English');
  await choose(window, 'settings-mode', 'Source');
  await choose(window, 'settings-debounce', '3 秒');
  await choose(window, 'settings-retention', '30 天');
  await window.webContents.executeJavaScript(`(() => {
    const toggle = document.querySelector('#settings-autosave');
    if (!(toggle instanceof HTMLElement)) throw new Error('Auto-save toggle not found.');
    toggle.click();
    const htmlToggle = document.querySelector('#settings-extended-html');
    if (!(htmlToggle instanceof HTMLElement)) throw new Error('Extended HTML toggle not found.');
    htmlToggle.click();
    const checkUpdatesToggle = document.querySelector('#settings-check-updates');
    if (!(checkUpdatesToggle instanceof HTMLElement)) throw new Error('Check-updates toggle not found.');
    checkUpdatesToggle.click();
    const input = document.querySelector('#settings-max');
    if (!(input instanceof HTMLInputElement)) throw new Error('Snapshot count input not found.');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, '20');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await wait(100);
  const edited = await readUi(window);
  if (edited.autoSave !== 'true' || edited.extendedHtml !== 'true' || edited.checkUpdatesOnStartup !== 'true' || edited.maxSnapshots !== '20'
    || !edited.settingsValues.some(({ id, value }) => id === 'settings-theme' && value.includes('深色'))
    || !edited.settingsValues.some(({ id, value }) => id === 'settings-locale' && value.includes('English'))
    || !edited.settingsValues.some(({ id, value }) => id === 'settings-mode' && value.includes('Source'))
    || !edited.settingsValues.some(({ id, value }) => id === 'settings-debounce' && value.includes('3 秒'))
    || !edited.settingsValues.some(({ id, value }) => id === 'settings-retention' && value.includes('30 天'))) {
    throw new Error(`Settings controls did not accept changes: ${JSON.stringify(edited)}`);
  }

  await window.webContents.executeJavaScript(`(() => {
    const save = [...document.querySelectorAll('.settings-footer button')].find((button) => button.textContent?.trim() === '保存设置');
    if (!(save instanceof HTMLElement)) throw new Error('Save settings button not found.');
    save.click();
  })()`);
  const saveDeadline = Date.now() + 3_000;
  let settings;
  while (Date.now() < saveDeadline) {
    try {
      settings = await readSettings(userDataPath);
      if (settings.theme === 'dark' && settings.defaultMode === 'source' && settings.autoSaveEnabled === true
        && settings.extendedHtmlEnabled === true && settings.checkUpdatesOnStartup === true && settings.snapshotDebounceMs === 3_000
        && settings.snapshotMaxPerDocument === 20 && settings.snapshotRetentionDays === 30) break;
    } catch {
      // Ignore an atomic write in progress.
    }
    await wait(50);
  }
  if (!settings || settings.locale !== 'en-US' || settings.theme !== 'dark' || settings.defaultMode !== 'source' || settings.autoSaveEnabled !== true
    || settings.extendedHtmlEnabled !== true || settings.checkUpdatesOnStartup !== true || settings.snapshotDebounceMs !== 3_000
    || settings.snapshotMaxPerDocument !== 20 || settings.snapshotRetentionDays !== 30) {
    throw new Error(`Settings were not persisted: ${JSON.stringify(settings)}`);
  }
  await window.reload();
  await wait(500);
  const reloaded = await readUi(window);
  if (reloaded.theme !== 'dark' || reloaded.mode !== 'Source' || reloaded.locale !== 'English') {
    throw new Error(`Persisted settings were not applied after reload: ${JSON.stringify(reloaded)}`);
  }

  await window.webContents.executeJavaScript(`document.querySelector('.settings-button')?.click()`);
  await wait(100);
  const persistedDialog = await readUi(window);
  if (!persistedDialog.settingsOpen || !persistedDialog.settingsValues.some(({ id, value }) => id === 'settings-theme' && value.includes('Dark'))
    || !persistedDialog.settingsValues.some(({ id, value }) => id === 'settings-locale' && value.includes('English'))
    || !persistedDialog.settingsValues.some(({ id, value }) => id === 'settings-mode' && value.includes('Source'))
    || !persistedDialog.settingsValues.some(({ id, value }) => id === 'settings-debounce' && value.includes('3 seconds'))
    || !persistedDialog.settingsValues.some(({ id, value }) => id === 'settings-retention' && value.includes('30 days'))
    || persistedDialog.extendedHtml !== 'true' || persistedDialog.checkUpdatesOnStartup !== 'true' || persistedDialog.maxSnapshots !== '20') {
    throw new Error(`Persisted settings were not loaded into the dialog: ${JSON.stringify(persistedDialog)}`);
  }
  await choose(window, 'settings-theme', 'System');
  await window.webContents.executeJavaScript(`(() => {
    const cancel = [...document.querySelectorAll('.settings-footer button')].find((button) => button.textContent?.trim() === 'Cancel');
    if (!(cancel instanceof HTMLElement)) throw new Error('Cancel settings button not found.');
    cancel.click();
  })()`);
  const afterCancel = await readSettings(userDataPath);
  if (afterCancel.theme !== 'dark') throw new Error(`Cancel changed persisted settings: ${JSON.stringify(afterCancel)}`);

  console.log(JSON.stringify({ savedWindowState, restoredBounds, adjustedWindowState, adjustedBounds, persistedWindowState, initial, edited, settings, reloaded, persistedDialog, afterCancel }));
  app.exit(0);
}).catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  app.exit(1);
});

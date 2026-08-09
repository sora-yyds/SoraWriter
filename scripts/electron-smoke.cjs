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
  throw new Error('SoraWriter did not create a BrowserWindow within the smoke timeout.');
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
    hasOutline: Boolean(document.querySelector('.outline-pane')),
    hasWelcomeActions: Boolean(document.querySelector('.welcome-actions')),
    hasRawHtmlTrustButton: [...document.querySelectorAll('button')].some((button) => button.textContent?.includes('信任此文档版本')),
    hasRawHtmlSandbox: Boolean(document.querySelector('iframe.raw-html-sandbox[sandbox]')),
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

const smokeUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'sorawriter-smoke-userdata-'));
app.setPath('userData', smokeUserData);

app.whenReady().then(async () => {
  await import(pathToFileURL(path.resolve(__dirname, '../.vite/build/main.js')).href);
  const window = await waitForWindow();
  await wait(250);

  const initial = await readUi(window);
  if (initial.title !== 'SoraWriter' || initial.brand !== 'SoraWriter') {
    throw new Error(`Unexpected initial UI: ${JSON.stringify(initial)}`);
  }
  if (initial.modeButtons.length !== 3 || !initial.hasOutline || !initial.hasWelcomeActions) {
    throw new Error(`Initial UI smoke failed: ${JSON.stringify(initial)}`);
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
  fs.writeFileSync(fixturePath, '# Smoke fixture\n\ninitial text\n', 'utf8');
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

  await clickMode(window, 'Source');
  const focused = await window.webContents.executeJavaScript(`(() => {
    const editor = document.querySelector('.cm-content');
    editor?.focus();
    return Boolean(editor);
  })()`);
  if (!focused) throw new Error('Source editor was not available for edit smoke.');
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

  const rawFixturePath = path.join(fixtureDirectory, 'raw.md');
  fs.writeFileSync(rawFixturePath, '<div><strong>safe raw block</strong></div><script>window.__blocked = true</script>\n', 'utf8');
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
  const rawTrustDeadline = Date.now() + 5_000;
  let rawTrust = await readUi(window);
  while (Date.now() < rawTrustDeadline && !rawTrust.hasRawHtmlTrustButton) {
    await wait(100);
    rawTrust = await readUi(window);
  }
  if (!rawTrust.hasRawHtmlTrustButton) {
    throw new Error(`Raw HTML trust prompt smoke failed: ${JSON.stringify(rawTrust)}`);
  }
  await window.webContents.executeJavaScript(`(() => {
    const button = [...document.querySelectorAll('button')].find((candidate) => candidate.textContent?.includes('信任此文档版本'));
    if (!button) throw new Error('Raw HTML trust button not found.');
    button.click();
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

  console.log(JSON.stringify({ initial, live, source, split, opened, edited, savedSource, rawOpened, rawTrust, rawSandbox }));
  app.exit(0);
}).catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  app.exit(1);
});

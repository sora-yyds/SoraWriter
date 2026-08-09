/* eslint-disable @typescript-eslint/no-require-imports */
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
    modeButtons: [...document.querySelectorAll('.mode-button')].map((button) => ({
      label: button.textContent?.trim(),
      active: button.classList.contains('mode-button-active'),
    })),
    hasSourceEditor: Boolean(document.querySelector('.source-editor')),
    hasOutline: Boolean(document.querySelector('.outline-pane')),
    hasWelcomeActions: Boolean(document.querySelector('.welcome-actions')),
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

  console.log(JSON.stringify({ initial, live, source, split }));
  app.exit(0);
}).catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  app.exit(1);
});

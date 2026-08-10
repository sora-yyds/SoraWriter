/* eslint-disable @typescript-eslint/no-require-imports */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const electronBinary = require('electron');
const expectedSourceText = '# Crash fixture\n\ninitial text\ncrash draft';

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitForWindow(timeoutMs = 15_000) {
  const { BrowserWindow } = require('electron');
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const window = BrowserWindow.getAllWindows().find((candidate) => !candidate.isDestroyed());
    if (window) return window;
    await wait(100);
  }
  throw new Error('SoraWriter did not create a BrowserWindow within the recovery smoke timeout.');
}

async function waitForRenderer(window, timeoutMs = 15_000) {
  if (!window.webContents.isLoading()) return;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      window.webContents.removeListener('did-finish-load', onLoad);
      reject(new Error('SoraWriter renderer did not finish loading within the recovery smoke timeout.'));
    }, timeoutMs);
    const onLoad = () => {
      clearTimeout(timer);
      resolve();
    };
    window.webContents.once('did-finish-load', onLoad);
  });
}

async function readUi(window) {
  if (window.isDestroyed() || window.webContents.isDestroyed()) return undefined;
  return window.webContents.executeJavaScript(`(() => ({
    documentName: document.querySelector('.brand span')?.textContent?.trim() ?? '',
    sourceText: [...document.querySelectorAll('.cm-content .cm-line')]
      .map((line) => line.textContent ?? '')
      .join('\\n'),
    hasRecoveryPanel: Boolean(document.querySelector('.recovery-panel')),
    recoveryPreviewText: document.querySelector('.recovery-preview')?.textContent ?? '',
    recoveryItemCount: document.querySelectorAll('.recovery-item').length,
  }))()`);
}

async function waitFor(description, predicate, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = await predicate();
    if (result) return result;
    await wait(100);
  }
  throw new Error(`Timed out waiting for ${description}.`);
}

async function runPhase(phase, userData, fixturePath) {
  const { app } = require('electron');
  console.error(`[recovery-smoke] pid=${process.pid} phase=${phase} starting`);
  app.setPath('userData', userData);
  await app.whenReady();
  await import(pathToFileURL(path.resolve(__dirname, '../.vite/build/main.js')).href);
  const window = await waitForWindow();
  await waitForRenderer(window);

  if (phase === 'write') {
    console.log(JSON.stringify({ phase, step: 'renderer-ready' }));
    app.emit('second-instance', {}, ['electron', fixturePath]);
    await waitFor('the crash fixture to open', async () => {
      const ui = await readUi(window);
      return ui && ui.documentName === 'crash.md' && ui.sourceText.includes('Crash fixture');
    });
    await window.webContents.executeJavaScript(`(() => {
      const editor = document.querySelector('.cm-content');
      if (!editor) throw new Error('Source editor not found.');
      editor.focus();
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      selection?.removeAllRanges();
      selection?.addRange(range);
      if (!document.execCommand('insertText', false, 'crash draft')) {
        throw new Error('Crash edit command was rejected.');
      }
    })()`);
    await waitFor('the dirty crash edit', async () => (await readUi(window))?.sourceText === expectedSourceText);
    const recoveryDirectory = path.join(userData, 'recovery');
    const snapshotPath = await waitFor('the recovery snapshot to be written', () => {
      try {
        const entry = fs.readdirSync(recoveryDirectory).find((name) => name.endsWith('.json'));
        return entry ? path.join(recoveryDirectory, entry) : undefined;
      } catch {
        return undefined;
      }
    }, 20_000);
    const snapshot = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
    if (snapshot.sourceText !== expectedSourceText) {
      throw new Error(`Recovery snapshot was not lossless: ${JSON.stringify(snapshot.sourceText)}`);
    }
    if (typeof snapshot.cursorOffset !== 'number' || typeof snapshot.scrollTop !== 'number') {
      throw new Error(`Recovery view state was not persisted: ${JSON.stringify({ cursorOffset: snapshot.cursorOffset, scrollTop: snapshot.scrollTop })}`);
    }
    fs.writeFileSync(path.join(userData, 'crash-ready.marker'), 'ready\n', 'utf8');
    console.log(JSON.stringify({ phase, step: 'snapshot-written' }));
    process.exit(137);
  }

  const recovered = await waitFor('the recovery panel after restart', async () => {
    const ui = await readUi(window);
    return ui && ui.hasRecoveryPanel && ui.recoveryItemCount > 0 ? ui : undefined;
  }, 20_000);
  await window.webContents.executeJavaScript(`(() => {
    const button = document.querySelector('[data-recovery-action="preview"]');
    if (!button) throw new Error('Recovery preview button not found.');
    button.click();
  })()`);
  const previewed = await waitFor('the recovery preview contents', async () => {
    const ui = await readUi(window);
    return ui && ui.recoveryPreviewText === expectedSourceText ? ui : undefined;
  });
  await window.webContents.executeJavaScript(`(() => {
    const button = document.querySelector('[data-recovery-action="restore"]');
    if (!button) throw new Error('Recovery restore button not found.');
    button.click();
  })()`);
  const restored = await waitFor('the recovered draft to become the active source', async () => {
    const ui = await readUi(window);
    return ui && ui.sourceText === expectedSourceText ? ui : undefined;
  });
  console.log(JSON.stringify({ phase, recovered, previewed, restored }));
  app.exit(0);
}

async function main() {
  if (process.platform !== 'win32') throw new Error('Crash recovery smoke must run on Windows.');
  const repositoryRoot = path.resolve(__dirname, '..');
  const smokeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sorawriter-recovery-smoke-'));
  const userData = path.join(smokeRoot, 'user-data');
  const fixturePath = path.join(smokeRoot, 'crash.md');
  fs.mkdirSync(userData, { recursive: true });
  fs.writeFileSync(fixturePath, '# Crash fixture\n\ninitial text\n', 'utf8');
  const scriptPath = path.resolve(__filename);
  const launch = (phase) => spawn(electronBinary, [scriptPath, phase, userData, fixturePath], {
    cwd: repositoryRoot,
    stdio: 'inherit',
    windowsHide: true,
  });
  let writer;
  let reader;
  try {
    writer = launch('write');
    const writerExit = await new Promise((resolve) => writer.once('exit', (code, signal) => resolve({ code, signal })));
    if (!fs.existsSync(path.join(userData, 'crash-ready.marker')) || writerExit.code !== 137) {
      throw new Error(`Crash phase exited unexpectedly: ${JSON.stringify(writerExit)}`);
    }
    await wait(1_000);
    reader = launch('read');
    const readerExit = await new Promise((resolve) => reader.once('exit', (code, signal) => resolve({ code, signal })));
    if (readerExit.code !== 0) throw new Error(`Recovery phase exited unexpectedly: ${JSON.stringify(readerExit)}`);
    console.log(JSON.stringify({ userData, writerExit, readerExit, crashRecoveryRestored: true }));
  } finally {
    if (writer && writer.exitCode === null) writer.kill();
    if (reader && reader.exitCode === null) reader.kill();
    await wait(500);
    fs.rmSync(smokeRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

if (process.argv[2] === 'write' || process.argv[2] === 'read') {
  runPhase(process.argv[2], process.argv[3], process.argv[4]).catch((error) => {
    console.error(error instanceof Error ? error.stack ?? error.message : String(error));
    try {
      require('electron').app.exit(1);
    } catch {
      process.exitCode = 1;
    }
  });
} else {
  main().catch((error) => {
    console.error(error instanceof Error ? error.stack ?? error.message : String(error));
    process.exitCode = 1;
  });
}

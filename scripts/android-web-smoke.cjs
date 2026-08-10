/* eslint-disable @typescript-eslint/no-require-imports */
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitFor(description, predicate, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = await predicate();
    if (result) return result;
    await wait(100);
  }
  throw new Error(`Timed out waiting for ${description}.`);
}

async function main() {
  const repositoryRoot = path.resolve(__dirname, '..');
  const assetIndex = path.join(repositoryRoot, 'android', 'app', 'src', 'main', 'assets', 'editor', 'index.html');
  if (!fs.existsSync(assetIndex)) throw new Error(`Android web bundle is missing: ${assetIndex}`);

  const calls = [];
  let window;
  app.commandLine.appendSwitch('disable-gpu');
  ipcMain.on('android-native-call', (_event, payload) => calls.push(payload));

  try {
    await app.whenReady();
    window = new BrowserWindow({
      show: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        partition: 'android-web-smoke',
        preload: path.join(repositoryRoot, 'scripts', 'android-web-smoke-preload.cjs'),
      },
    });
    await window.loadFile(assetIndex);
    await waitFor('Android web editor startup', () => window.webContents.executeJavaScript(
      "Boolean(document.querySelector('textarea[aria-label=\\\"Markdown 源码\\\"]'))",
    ));

    const csp = await window.webContents.executeJavaScript(
      "document.querySelector('meta[http-equiv=\\\"Content-Security-Policy\\\"]')?.content",
    );
    if (!csp || !csp.includes("connect-src 'none'")) throw new Error('Android web editor CSP is missing connect-src none.');

    await window.webContents.executeJavaScript(`(() => {
      const textarea = document.querySelector('textarea');
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(textarea, '# Android smoke\\n\\n- [x] offline');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    const snapshotCall = await waitFor('Android snapshot bridge call', () => calls.find((call) => call.method === 'saveSnapshot'));
    if (typeof snapshotCall.cursorStart !== 'number' || typeof snapshotCall.cursorEnd !== 'number' || typeof snapshotCall.scrollTop !== 'number') {
      throw new Error(`Android recovery view state was not persisted: ${JSON.stringify(snapshotCall)}`);
    }
    const snapshotCallCount = calls.filter((call) => call.method === 'saveSnapshot').length;
    await window.webContents.executeJavaScript("window.dispatchEvent(new PageTransitionEvent('pagehide'))");
    const flushedSnapshot = await waitFor('Android lifecycle snapshot bridge call', () => {
      const lifecycleCalls = calls.filter((call) => call.method === 'saveSnapshot');
      return lifecycleCalls.length > snapshotCallCount ? lifecycleCalls.at(-1) : undefined;
    });
    if (!flushedSnapshot || typeof flushedSnapshot.cursorStart !== 'number' || typeof flushedSnapshot.scrollTop !== 'number') {
      throw new Error(`Android lifecycle snapshot was not flushed: ${JSON.stringify(flushedSnapshot)}`);
    }

    await window.webContents.executeJavaScript("[...document.querySelectorAll('button')].find((button) => button.textContent === 'Preview')?.click()");
    await waitFor('offline Markdown preview', () => window.webContents.executeJavaScript(
      "document.querySelector('article.preview h1')?.textContent === 'Android smoke'",
    ));

    const openedPayload = {
      uri: 'content://com.android.providers.downloads.documents/document/smoke.md',
      displayName: 'smoke.md',
      sourceText: '# Opened document\n\ncontent',
      hasUtf8Bom: false,
      modifiedTimeMs: 1_700_000_000_000,
    };
    await window.webContents.executeJavaScript(
      `window.soraAndroid.receiveOpen(${JSON.stringify(JSON.stringify(openedPayload))})`,
    );
    await window.webContents.executeJavaScript("[...document.querySelectorAll('button')].find((button) => button.textContent === 'Source')?.click()");
    await waitFor('opened Android document', () => window.webContents.executeJavaScript(
      "document.querySelector('header span')?.textContent === 'smoke.md' && document.querySelector('textarea')?.value.includes('Opened document')",
    ));

    await window.webContents.executeJavaScript(`(() => {
      const textarea = document.querySelector('textarea');
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(textarea, '# Opened document\\n\\nchanged');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await waitFor('dirty Android source transaction', () => window.webContents.executeJavaScript(
      "document.querySelector('footer span')?.textContent === '未保存'",
    ));
    await window.webContents.executeJavaScript("[...document.querySelectorAll('button')].find((button) => button.textContent === '保存')?.click()");
    const saveCall = await waitFor('Android save bridge call', () => calls.find((call) => call.method === 'saveDocument'));
    if (saveCall.documentUri !== openedPayload.uri || !saveCall.sourceText.includes('changed')) {
      throw new Error('Android save bridge did not preserve the content URI or source text.');
    }

    const savedPayload = { ...openedPayload, sourceText: undefined, modifiedTimeMs: 1_700_000_000_100 };
    await window.webContents.executeJavaScript(
      `window.soraAndroid.receiveSave(${JSON.stringify(JSON.stringify(savedPayload))})`,
    );
    await waitFor('Android clean status', () => window.webContents.executeJavaScript(
      "document.querySelector('footer span')?.textContent === '已保存'",
    ));

    const saveCallCount = calls.filter((call) => call.method === 'saveDocument').length;
    await window.webContents.executeJavaScript(`(() => {
      const textarea = document.querySelector('textarea');
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(textarea, String.fromCharCode(0xd800));
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      [...document.querySelectorAll('button')].find((button) => button.textContent === '保存')?.click();
    })()`);
    await waitFor('Android lossy Unicode rejection', () => window.webContents.executeJavaScript(
      "document.querySelector('[role=\"alert\"]')?.textContent.includes('无法无损保存')",
    ));
    if (calls.filter((call) => call.method === 'saveDocument').length !== saveCallCount) {
      throw new Error('Android web layer forwarded lossy Unicode to the native save bridge.');
    }

    process.stdout.write(`${JSON.stringify({ csp, snapshotSaved: true, snapshotViewStateSaved: true, lifecycleSnapshotFlushed: true, previewRendered: true, openedUri: openedPayload.uri, savePreservedSource: true, lossyUnicodeRejected: true })}\n`);
  } finally {
    if (window && !window.isDestroyed()) window.destroy();
    ipcMain.removeAllListeners('android-native-call');
  }
}

main()
  .then(() => app.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.stack ?? error.message : String(error));
    app.exit(1);
  });

/* eslint-disable @typescript-eslint/no-require-imports */
const { contextBridge, ipcRenderer } = require('electron');

let snapshot = '';

const bridge = {
  openDocument() {
    ipcRenderer.send('android-native-call', { method: 'openDocument' });
  },
  saveDocument(sourceText, documentUri, suggestedName, hasUtf8Bom) {
    ipcRenderer.send('android-native-call', {
      method: 'saveDocument',
      sourceText,
      documentUri,
      suggestedName,
      hasUtf8Bom,
    });
  },
  saveSnapshot(snapshotJson) {
    snapshot = snapshotJson;
    const parsed = JSON.parse(snapshotJson);
    ipcRenderer.send('android-native-call', {
      method: 'saveSnapshot',
      byteLength: snapshotJson.length,
      cursorStart: parsed.cursorStart,
      cursorEnd: parsed.cursorEnd,
      scrollTop: parsed.scrollTop,
    });
  },
  loadSnapshot() {
    return snapshot;
  },
  clearSnapshot() {
    snapshot = '';
    ipcRenderer.send('android-native-call', { method: 'clearSnapshot' });
  },
  finishApp() {
    ipcRenderer.send('android-native-call', { method: 'finishApp' });
  },
};

contextBridge.exposeInMainWorld('SoraNative', bridge);

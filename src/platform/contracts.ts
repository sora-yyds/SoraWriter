import type { SourceDocument, VersionFingerprint } from '../core/document.js';

export interface FileReadResult {
  filePath: string;
  sourceText: string;
  encoding: SourceDocument['encoding'];
  lineEnding: SourceDocument['lineEnding'];
  hasUtf8Bom: boolean;
  fingerprint: VersionFingerprint;
}

export interface FileWriteResult {
  filePath: string;
  fingerprint: VersionFingerprint;
}

export interface SoraAppInfo {
  name: string;
  version: string;
}

export interface SoraBridge {
  getAppInfo(): Promise<SoraAppInfo>;
  openExternal(value: string): Promise<void>;
  openFileDialog(): Promise<string | undefined>;
  saveFileDialog(defaultPath?: string): Promise<string | undefined>;
  readFile(filePath: string): Promise<FileReadResult>;
  writeFileAtomic(filePath: string, sourceText: string, hasUtf8Bom?: boolean): Promise<FileWriteResult>;
}

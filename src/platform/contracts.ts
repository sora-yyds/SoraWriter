import type { SourceDocument, VersionFingerprint } from '../core/document.js';
import type { AttachmentCopyResult } from './attachments.js';
import type { RecoverySnapshot, RecoverySnapshotInput } from './recovery.js';
import type { AppSettings } from './settings.js';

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

export interface FileChangeEvent {
  filePath: string;
  eventType: 'change' | 'rename';
}

export interface SoraBridge {
  getAppInfo(): Promise<SoraAppInfo>;
  openExternal(value: string): Promise<void>;
  openFileDialog(): Promise<string | undefined>;
  saveFileDialog(defaultPath?: string): Promise<string | undefined>;
  readFile(filePath: string): Promise<FileReadResult>;
  writeFileAtomic(filePath: string, sourceText: string, hasUtf8Bom?: boolean): Promise<FileWriteResult>;
  getSettings(): Promise<AppSettings>;
  touchRecentFile(filePath: string): Promise<AppSettings>;
  listRecoverySnapshots(): Promise<RecoverySnapshot[]>;
  saveRecoverySnapshot(snapshot: RecoverySnapshotInput): Promise<RecoverySnapshot>;
  deleteRecoverySnapshot(recoveryId: string): Promise<void>;
  watchFile(filePath: string): Promise<void>;
  unwatchFile(filePath: string): Promise<void>;
  onFileChanged(listener: (event: FileChangeEvent) => void): () => void;
  onOpenFileRequest(listener: (filePath: string) => void): () => void;
  chooseAndCopyAttachment(documentPath: string): Promise<AttachmentCopyResult | undefined>;
}

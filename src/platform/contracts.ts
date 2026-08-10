import type { SourceDocument, VersionFingerprint } from '../core/document.js';
import type { AttachmentCopyResult, AttachmentReadResult } from './attachments.js';
import type { RecoverySnapshot, RecoverySnapshotInput } from './recovery.js';
import type { AppSettings, SettingsPatch } from './settings.js';
import type { UpdateInfo } from './updater.js';
import type { CommandId } from '../ui/commands.js';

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

export interface ClipboardImage {
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
}

export type SaveFileKind = 'markdown' | 'html' | 'diagnostics';

export type DiagnosticLogLevel = 'info' | 'warn' | 'error';

export interface FileChangeEvent {
  filePath: string;
  eventType: 'change' | 'rename';
}

export interface SoraBridge {
  getAppInfo(): Promise<SoraAppInfo>;
  openExternal(value: string): Promise<void>;
  openFileDialog(): Promise<string | undefined>;
  authorizeRecentFile(filePath: string): Promise<string>;
  getDroppedFilePath(file: File): Promise<string | undefined>;
  getDroppedImagePath(file: File): Promise<string | undefined>;
  readClipboardImage(): Promise<ClipboardImage | undefined>;
  saveFileDialog(defaultPath?: string, kind?: SaveFileKind): Promise<string | undefined>;
  readFile(filePath: string): Promise<FileReadResult>;
  writeFileAtomic(filePath: string, sourceText: string, hasUtf8Bom?: boolean): Promise<FileWriteResult>;
  getSettings(): Promise<AppSettings>;
  touchRecentFile(filePath: string): Promise<AppSettings>;
  updateSettings(patch: SettingsPatch): Promise<AppSettings>;
  trustRawHtmlDocument(key: string): Promise<AppSettings>;
  revokeRawHtmlDocument(key: string): Promise<AppSettings>;
  listRecoverySnapshots(): Promise<RecoverySnapshot[]>;
  saveRecoverySnapshot(snapshot: RecoverySnapshotInput): Promise<RecoverySnapshot>;
  deleteRecoverySnapshot(recoveryId: string): Promise<void>;
  watchFile(filePath: string): Promise<void>;
  unwatchFile(filePath: string): Promise<void>;
  onFileChanged(listener: (event: FileChangeEvent) => void): () => void;
  onOpenFileRequest(listener: (filePath: string) => void): () => void;
  onCommand(listener: (command: CommandId) => void): () => void;
  minimizeWindow(): Promise<void>;
  toggleMaximizeWindow(): Promise<boolean>;
  closeWindow(): Promise<void>;
  onWindowStateChange(listener: (maximized: boolean) => void): () => void;
  onCloseRequest(listener: () => void): () => void;
  respondToClose(allow: boolean): Promise<void>;
  chooseAndCopyAttachment(documentPath?: string, documentId?: string): Promise<AttachmentCopyResult | undefined>;
  copyAttachmentFromPath(sourcePath: string, documentPath?: string, documentId?: string): Promise<AttachmentCopyResult>;
  copyAttachmentBytes(bytes: Uint8Array, fileName: string, mimeType: string, documentPath?: string, documentId?: string): Promise<AttachmentCopyResult>;
  migrateTemporaryAttachments(documentId: string, documentPath: string): Promise<void>;
  readDocumentAttachment(documentPath: string, relativePath: string): Promise<AttachmentReadResult>;
  readTemporaryAttachment(documentId: string, relativePath: string): Promise<AttachmentReadResult>;
  readExternalImage(filePath: string): Promise<AttachmentReadResult>;
  exportDiagnostics(): Promise<string>;
  checkForUpdates(): Promise<UpdateInfo | undefined>;
  installUpdate(version: string): Promise<boolean>;
  logDiagnostic(level: DiagnosticLogLevel, message: string, context?: Record<string, unknown>): Promise<void>;
}

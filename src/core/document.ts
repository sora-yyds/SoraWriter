export type DocumentStatus =
  | 'new'
  | 'dirty'
  | 'saving'
  | 'clean'
  | 'save-failed'
  | 'external-conflict'
  | 'recovery-available'
  | 'read-only';

export interface DocumentIdentity {
  documentId: string;
  filePath?: string;
}

export interface VersionFingerprint {
  contentHash?: string;
  modifiedTimeMs?: number;
  inode?: string;
}

export interface SourceDocument {
  identity: DocumentIdentity;
  sourceText: string;
  status: DocumentStatus;
  version: VersionFingerprint;
  encoding: 'utf-8';
  lineEnding: 'lf' | 'crlf' | 'mixed';
}

export interface SourceTransaction {
  id: string;
  origin: 'source' | 'inline' | 'toolbar' | 'recovery' | 'ai';
  beforeText: string;
  afterText: string;
  timestamp: number;
}

export function createNewDocument(documentId: string): SourceDocument {
  return {
    identity: { documentId },
    sourceText: '',
    status: 'new',
    version: {},
    encoding: 'utf-8',
    lineEnding: 'lf',
  };
}

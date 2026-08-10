export type DocumentStatus =
  | 'new'
  | 'dirty'
  | 'saving'
  | 'clean'
  | 'save-failed'
  | 'external-conflict'
  | 'recovery-available'
  | 'read-only';

export type TransactionOrigin = 'source' | 'inline' | 'toolbar' | 'image' | 'recovery' | 'ai';

export interface SelectionState {
  anchor: number;
  head: number;
}

export interface DocumentIdentity {
  documentId: string;
  filePath?: string;
}

export interface VersionFingerprint {
  contentHash?: string;
  modifiedTimeMs?: number;
  inode?: string;
}

const fingerprintKeys: Array<keyof VersionFingerprint> = ['contentHash', 'modifiedTimeMs', 'inode'];

export function versionFingerprintChanged(before: VersionFingerprint, after: VersionFingerprint): boolean {
  return fingerprintKeys.some((key) => before[key] !== after[key]);
}

export interface SourceDocument {
  identity: DocumentIdentity;
  sourceText: string;
  status: DocumentStatus;
  version: VersionFingerprint;
  encoding: 'utf-8';
  hasUtf8Bom: boolean;
  lineEnding: 'lf' | 'crlf' | 'mixed';
  errorMessage?: string;
}

export interface SourceTransaction {
  id: string;
  origin: TransactionOrigin;
  beforeText: string;
  afterText: string;
  timestamp: number;
  selectionBefore?: SelectionState;
  selectionAfter?: SelectionState;
}

export interface DocumentSnapshot {
  document: SourceDocument;
  savedSourceText: string;
  undoDepth: number;
  redoDepth: number;
}

export type DocumentListener = (snapshot: DocumentSnapshot) => void;

const cloneDocument = (document: SourceDocument): SourceDocument => ({
  ...document,
  identity: { ...document.identity },
  version: { ...document.version },
});

const cloneSelection = (selection?: SelectionState): SelectionState | undefined =>
  selection ? { ...selection } : undefined;

const cloneTransaction = (transaction: SourceTransaction): SourceTransaction => ({
  ...transaction,
  selectionBefore: cloneSelection(transaction.selectionBefore),
  selectionAfter: cloneSelection(transaction.selectionAfter),
});

const createTransactionId = (): string => {
  const randomUuid = globalThis.crypto?.randomUUID;
  return randomUuid ? randomUuid.call(globalThis.crypto) : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

export class DocumentSession {
  private current: SourceDocument;

  private savedSourceText: string;

  private readonly undoStack: SourceTransaction[] = [];

  private readonly redoStack: SourceTransaction[] = [];

  private readonly listeners = new Set<DocumentListener>();

  public constructor(document: SourceDocument) {
    this.current = cloneDocument(document);
    this.savedSourceText = document.sourceText;
  }

  public get snapshot(): DocumentSnapshot {
    return {
      document: cloneDocument(this.current),
      savedSourceText: this.savedSourceText,
      undoDepth: this.undoStack.length,
      redoDepth: this.redoStack.length,
    };
  }

  public subscribe(listener: DocumentListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => this.listeners.delete(listener);
  }

  public applyText(
    afterText: string,
    origin: TransactionOrigin,
    selectionBefore?: SelectionState,
    selectionAfter?: SelectionState,
    timestamp = Date.now(),
  ): SourceTransaction | undefined {
    if (this.current.status === 'read-only' || afterText === this.current.sourceText) return undefined;

    const transaction: SourceTransaction = {
      id: createTransactionId(),
      origin,
      beforeText: this.current.sourceText,
      afterText,
      timestamp,
      selectionBefore: cloneSelection(selectionBefore),
      selectionAfter: cloneSelection(selectionAfter),
    };

    this.undoStack.push(transaction);
    this.redoStack.length = 0;
    this.setText(afterText);
    this.emit();
    return cloneTransaction(transaction);
  }

  public undo(): SourceTransaction | undefined {
    if (this.current.status === 'read-only') return undefined;
    const transaction = this.undoStack.pop();
    if (!transaction) return undefined;
    this.redoStack.push(transaction);
    this.setText(transaction.beforeText);
    this.emit();
    return cloneTransaction(transaction);
  }

  public redo(): SourceTransaction | undefined {
    if (this.current.status === 'read-only') return undefined;
    const transaction = this.redoStack.pop();
    if (!transaction) return undefined;
    this.undoStack.push(transaction);
    this.setText(transaction.afterText);
    this.emit();
    return cloneTransaction(transaction);
  }

  public markSaving(): void {
    if (this.current.status === 'read-only') return;
    this.current = { ...this.current, status: 'saving', errorMessage: undefined };
    this.emit();
  }

  public load(document: SourceDocument, savedSourceText = document.sourceText): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this.current = cloneDocument(document);
    this.savedSourceText = savedSourceText;
    this.emit();
  }

  public markSaved(filePath: string, version: VersionFingerprint, savedSourceText = this.current.sourceText): void {
    this.savedSourceText = savedSourceText;
    this.current = {
      ...this.current,
      identity: { documentId: filePath, filePath },
      status: this.current.sourceText === savedSourceText ? 'clean' : 'dirty',
      version: { ...version },
      errorMessage: undefined,
    };
    this.emit();
  }

  public markSaveFailed(errorMessage: string): void {
    this.current = {
      ...this.current,
      status: 'save-failed',
      errorMessage,
    };
    this.emit();
  }

  public markExternalConflict(): void {
    if (this.current.status === 'read-only') return;
    this.current = { ...this.current, status: 'external-conflict' };
    this.emit();
  }

  public reloadExternal(sourceText: string, version: VersionFingerprint): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this.savedSourceText = sourceText;
    this.current = {
      ...this.current,
      sourceText,
      status: 'clean',
      version: { ...version },
      errorMessage: undefined,
    };
    this.emit();
  }

  public recoverAsNew(sourceText: string, documentId = createTransactionId()): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this.savedSourceText = '';
    this.current = {
      ...this.current,
      identity: { documentId },
      sourceText,
      status: 'dirty',
      version: {},
      errorMessage: undefined,
    };
    this.emit();
  }

  public setReadOnly(readOnly: boolean): void {
    if (readOnly && this.current.status !== 'read-only') {
      this.current = { ...this.current, status: 'read-only' };
      this.emit();
      return;
    }
    if (!readOnly && this.current.status === 'read-only') {
      this.current = { ...this.current, status: this.statusForText() };
      this.emit();
    }
  }

  private setText(sourceText: string): void {
    this.current = {
      ...this.current,
      sourceText,
      status: this.statusForText(sourceText),
      errorMessage: undefined,
    };
  }

  private statusForText(sourceText = this.current.sourceText): DocumentStatus {
    if (!this.current.identity.filePath && sourceText === '') return 'new';
    return sourceText === this.savedSourceText ? 'clean' : 'dirty';
  }

  private emit(): void {
    const snapshot = this.snapshot;
    for (const listener of this.listeners) listener(snapshot);
  }
}

export function createNewDocument(documentId: string): SourceDocument {
  return {
    identity: { documentId },
    sourceText: '',
    status: 'new',
    version: {},
    encoding: 'utf-8',
    hasUtf8Bom: false,
    lineEnding: 'lf',
  };
}

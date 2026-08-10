import type { DocumentSnapshot, SourceDocument } from '../core/document.js';

export interface MobileRecoverySnapshot {
  schemaVersion: 1;
  sourceText: string;
  savedSourceText: string;
  documentUri?: string;
  displayName: string;
  hasUtf8Bom: boolean;
  cursorStart: number;
  cursorEnd: number;
  scrollTop: number;
  updatedAt: number;
}

export function isMobileDocumentUnsaved(snapshot: DocumentSnapshot): boolean {
  return ['dirty', 'saving', 'save-failed', 'external-conflict'].includes(snapshot.document.status);
}

export function mobileLineEndingOf(sourceText: string): SourceDocument['lineEnding'] {
  const hasCrlf = sourceText.includes('\r\n');
  const hasLf = /(^|[^\r])\n/.test(sourceText);
  return hasCrlf && hasLf ? 'mixed' : hasCrlf ? 'crlf' : 'lf';
}

export function isLosslessUtf8Text(sourceText: string): boolean {
  const bytes = new TextEncoder().encode(sourceText);
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) === sourceText;
  } catch {
    return false;
  }
}

export function parseMobileRecovery(value: string): MobileRecoverySnapshot | undefined {
  if (!value) return undefined;
  try {
    const parsed = JSON.parse(value) as Partial<MobileRecoverySnapshot>;
    if (
      parsed.schemaVersion !== 1
      || typeof parsed.sourceText !== 'string'
      || typeof parsed.savedSourceText !== 'string'
      || typeof parsed.displayName !== 'string'
      || typeof parsed.hasUtf8Bom !== 'boolean'
      || typeof parsed.cursorStart !== 'number'
      || typeof parsed.cursorEnd !== 'number'
      || (parsed.scrollTop !== undefined && typeof parsed.scrollTop !== 'number')
      || typeof parsed.updatedAt !== 'number'
      || (parsed.documentUri !== undefined && typeof parsed.documentUri !== 'string')
    ) return undefined;
    return { ...parsed, scrollTop: parsed.scrollTop ?? 0 } as MobileRecoverySnapshot;
  } catch {
    return undefined;
  }
}

export function createMobileRecoveredDocument(
  recovery: MobileRecoverySnapshot,
  unsavedDocumentId: string,
): SourceDocument {
  const identity = recovery.documentUri
    ? { documentId: recovery.documentUri, filePath: recovery.documentUri }
    : { documentId: unsavedDocumentId };
  return {
    identity,
    sourceText: recovery.sourceText,
    status: recovery.sourceText === recovery.savedSourceText ? 'clean' : 'dirty',
    version: {},
    encoding: 'utf-8',
    hasUtf8Bom: recovery.hasUtf8Bom,
    lineEnding: mobileLineEndingOf(recovery.sourceText),
  };
}

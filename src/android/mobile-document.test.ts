import { describe, expect, it } from 'vitest';
import { createNewDocument, DocumentSession } from '../core/document.js';
import {
  createMobileRecoveredDocument,
  isMobileDocumentUnsaved,
  mobileLineEndingOf,
  parseMobileRecovery,
  type MobileRecoverySnapshot,
} from './mobile-document.js';

const recovery = (patch: Partial<MobileRecoverySnapshot> = {}): MobileRecoverySnapshot => ({
  schemaVersion: 1,
  sourceText: '# draft\n',
  savedSourceText: '# saved\n',
  documentUri: 'content://documents/tree/sample.md',
  displayName: 'sample.md',
  hasUtf8Bom: false,
  cursorStart: 2,
  cursorEnd: 4,
  scrollTop: 120,
  updatedAt: 1_700_000_000_000,
  ...patch,
});

describe('Android mobile document model', () => {
  it('detects LF, CRLF, and mixed source without rewriting it', () => {
    expect(mobileLineEndingOf('one\ntwo\n')).toBe('lf');
    expect(mobileLineEndingOf('one\r\ntwo\r\n')).toBe('crlf');
    expect(mobileLineEndingOf('one\r\ntwo\n')).toBe('mixed');
  });

  it('accepts only schema-versioned recovery payloads', () => {
    expect(parseMobileRecovery(JSON.stringify(recovery()))).toEqual(recovery());
    expect(parseMobileRecovery(JSON.stringify({ ...recovery(), schemaVersion: 2 }))).toBeUndefined();
    expect(parseMobileRecovery(JSON.stringify({ ...recovery(), documentUri: 42 }))).toBeUndefined();
    expect(parseMobileRecovery('{broken')).toBeUndefined();
  });

  it('uses the authorized content URI as saved-document identity', () => {
    const document = createMobileRecoveredDocument(recovery({ hasUtf8Bom: true }), 'unsaved-id');
    expect(document.identity).toEqual({
      documentId: 'content://documents/tree/sample.md',
      filePath: 'content://documents/tree/sample.md',
    });
    expect(document.status).toBe('dirty');
    expect(document.sourceText).toBe('# draft\n');
    expect(document.hasUtf8Bom).toBe(true);
  });

  it('keeps unsaved recovery identity private to the application', () => {
    const document = createMobileRecoveredDocument(recovery({ documentUri: undefined }), 'unsaved-id');
    expect(document.identity).toEqual({ documentId: 'unsaved-id' });
  });

  it('classifies source transactions as unsaved until saved', () => {
    const session = new DocumentSession(createNewDocument('mobile-new'));
    expect(isMobileDocumentUnsaved(session.snapshot)).toBe(false);
    session.applyText('draft', 'source');
    expect(isMobileDocumentUnsaved(session.snapshot)).toBe(true);
    session.markSaved('content://documents/draft.md', {}, 'draft');
    expect(isMobileDocumentUnsaved(session.snapshot)).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { createNewDocument, DocumentSession, versionFingerprintChanged } from './document.js';

describe('document core', () => {
  it('compares all available version fingerprint signals', () => {
    const baseline = { contentHash: 'hash-1', modifiedTimeMs: 1, inode: '10' };

    expect(versionFingerprintChanged(baseline, { ...baseline })).toBe(false);
    expect(versionFingerprintChanged(baseline, { ...baseline, contentHash: 'hash-2' })).toBe(true);
    expect(versionFingerprintChanged(baseline, { ...baseline, modifiedTimeMs: 2 })).toBe(true);
    expect(versionFingerprintChanged(baseline, { ...baseline, inode: '11' })).toBe(true);
  });

  it('creates a new unsaved Markdown document with explicit state', () => {
    expect(createNewDocument('test-document')).toEqual({
      identity: { documentId: 'test-document' },
      sourceText: '',
      status: 'new',
      version: {},
      encoding: 'utf-8',
      hasUtf8Bom: false,
      lineEnding: 'lf',
    });
  });

  it('keeps undo and redo in the source transaction history', () => {
    const session = new DocumentSession(createNewDocument('test-document'));

    session.applyText('# Hello', 'source');
    session.applyText('# Hello\n\nWorld', 'source');
    expect(session.snapshot.document.sourceText).toBe('# Hello\n\nWorld');
    expect(session.snapshot.document.status).toBe('dirty');

    session.undo();
    expect(session.snapshot.document.sourceText).toBe('# Hello');
    session.undo();
    expect(session.snapshot.document.sourceText).toBe('');
    expect(session.snapshot.document.status).toBe('new');

    session.redo();
    expect(session.snapshot.document.sourceText).toBe('# Hello');
    session.redo();
    expect(session.snapshot.document.sourceText).toBe('# Hello\n\nWorld');
  });

  it('marks a saved version clean and detects later edits', () => {
    const session = new DocumentSession(createNewDocument('test-document'));
    session.applyText('Hello', 'source');
    session.markSaved('C:/notes/hello.md', { contentHash: 'hash-1', modifiedTimeMs: 1 });

    expect(session.snapshot.document.status).toBe('clean');
    expect(session.snapshot.document.identity.documentId).toBe('C:/notes/hello.md');
    expect(session.snapshot.document.identity.filePath).toBe('C:/notes/hello.md');

    session.applyText('Hello again', 'source');
    expect(session.snapshot.document.status).toBe('dirty');
  });

  it('keeps edits made during an asynchronous save dirty', () => {
    const session = new DocumentSession(createNewDocument('test-document'));
    session.applyText('before save', 'source');
    session.markSaving();
    session.applyText('after save started', 'source');
    session.markSaved('C:/notes.md', { contentHash: 'before' }, 'before save');

    expect(session.snapshot.document.status).toBe('dirty');
    expect(session.snapshot.savedSourceText).toBe('before save');
    expect(session.snapshot.document.sourceText).toBe('after save started');
  });

  it('can restore a draft with its stable temporary identity', () => {
    const session = new DocumentSession(createNewDocument('test-document'));

    session.recoverAsNew('draft', 'recovery-document');

    expect(session.snapshot.document.identity).toEqual({ documentId: 'recovery-document' });
    expect(session.snapshot.document.status).toBe('dirty');
  });
});

import { describe, expect, it } from 'vitest';
import { createNewDocument } from './document.js';

describe('document core', () => {
  it('creates a new unsaved Markdown document with explicit state', () => {
    expect(createNewDocument('test-document')).toEqual({
      identity: { documentId: 'test-document' },
      sourceText: '',
      status: 'new',
      version: {},
      encoding: 'utf-8',
      lineEnding: 'lf',
    });
  });
});

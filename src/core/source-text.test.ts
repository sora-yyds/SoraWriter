import { describe, expect, it } from 'vitest';
import {
  computeMinimalTextChange,
  normalizedOffsetToRawOffset,
  normalizeLineEndings,
  rawOffsetToNormalizedOffset,
  restoreLineEndings,
} from './source-text.js';

describe('source text line ending preservation', () => {
  it('reduces an external source transaction to the smallest CodeMirror change', () => {
    expect(computeMinimalTextChange('- [ ] task\nnext', '- [x] task\nnext')).toEqual({
      from: 3,
      to: 4,
      insert: 'x',
    });
    expect(computeMinimalTextChange('same', 'same')).toBeUndefined();
  });

  it('normalizes editor text without changing raw source offsets', () => {
    const sourceText = 'one\r\ntwo\r\nthree';

    expect(normalizeLineEndings(sourceText)).toBe('one\ntwo\nthree');
    expect(rawOffsetToNormalizedOffset(5, sourceText)).toBe(4);
    expect(normalizedOffsetToRawOffset(4, sourceText)).toBe(5);
  });

  it('restores CRLF for edited CodeMirror text', () => {
    const sourceText = 'one\r\ntwo\r\nthree';

    expect(restoreLineEndings('one\ntwo changed\nthree', sourceText)).toBe('one\r\ntwo changed\r\nthree');
    expect(restoreLineEndings('one\ntwo\ninserted\nthree', sourceText)).toBe('one\r\ntwo\r\ninserted\r\nthree');
  });

  it('keeps mixed line ending order for existing lines', () => {
    const sourceText = 'one\r\ntwo\nthree\r\nfour';

    expect(restoreLineEndings('one\ntwo\nthree\nfour', sourceText)).toBe(sourceText);
  });
});

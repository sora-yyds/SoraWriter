import { describe, expect, it } from 'vitest';
import { getDocumentPerformanceProfile, PREVIEW_LINE_LIMIT, PREVIEW_SOURCE_BYTE_LIMIT } from './performance.js';

describe('document performance profile', () => {
  it('keeps ordinary documents on realtime preview', () => {
    expect(getDocumentPerformanceProfile('# title\n\ntext')).toMatchObject({
      lineCount: 3,
      previewStrategy: 'realtime',
    });
  });

  it('defers preview at the agreed size baseline', () => {
    const largeByBytes = 'x'.repeat(PREVIEW_SOURCE_BYTE_LIMIT);
    const largeByLines = Array.from({ length: PREVIEW_LINE_LIMIT }, () => 'x').join('\n');
    expect(getDocumentPerformanceProfile(largeByBytes).previewStrategy).toBe('deferred');
    expect(getDocumentPerformanceProfile(largeByLines).previewStrategy).toBe('deferred');
  });
});

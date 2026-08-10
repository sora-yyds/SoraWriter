import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './markdown.js';
import { getDocumentPerformanceProfile, PREVIEW_LINE_LIMIT, PREVIEW_SOURCE_BYTE_LIMIT } from './performance.js';

describe('Markdown performance baseline', () => {
  it('keeps the 1 MB / 100k-line baseline on deferred preview', () => {
    const sourceText = Array.from({ length: PREVIEW_LINE_LIMIT }, (_, index) => `Line ${index}`).join('\n');

    expect(sourceText.length).toBeGreaterThan(PREVIEW_SOURCE_BYTE_LIMIT);
    expect(getDocumentPerformanceProfile(sourceText)).toMatchObject({
      lineCount: PREVIEW_LINE_LIMIT,
      previewStrategy: 'deferred',
    });
  });

  it('renders a representative source document within the realtime smoke budget', async () => {
    const sourceText = Array.from({ length: 10_000 }, (_, index) => `Line ${index}`).join('\n');

    const startedAt = performance.now();
    const result = await renderMarkdown(sourceText);
    const elapsedMs = performance.now() - startedAt;

    expect(result.html.length).toBeGreaterThan(sourceText.length);
    expect(elapsedMs).toBeLessThan(5_000);
  }, 10_000);
});

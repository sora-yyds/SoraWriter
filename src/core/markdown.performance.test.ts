import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './markdown.js';

describe('Markdown performance baseline', () => {
  it('renders a representative source document within the smoke budget', async () => {
    const sourceText = Array.from({ length: 10_000 }, (_, index) => `Line ${index}`).join('\n');

    const startedAt = performance.now();
    const result = await renderMarkdown(sourceText);
    const elapsedMs = performance.now() - startedAt;

    expect(result.html.length).toBeGreaterThan(sourceText.length);
    expect(elapsedMs).toBeLessThan(5_000);
  }, 10_000);
});

import { describe, expect, it } from 'vitest';
import { previewToSourceScroll, sourceToPreviewScroll } from './scroll-sync.js';

describe('Split scroll synchronization', () => {
  it('keeps the preview at its first rendered block while Source crosses hidden Front Matter', () => {
    const anchors = [
      { sourceTop: 400, previewTop: 0 },
      { sourceTop: 1_400, previewTop: 900 },
    ];

    expect(sourceToPreviewScroll(200, 5_000, 4_000, anchors)).toBe(0);
    expect(sourceToPreviewScroll(400, 5_000, 4_000, anchors)).toBe(0);
    expect(sourceToPreviewScroll(900, 5_000, 4_000, anchors)).toBe(450);
    expect(previewToSourceScroll(0, 5_000, 4_000, anchors)).toBe(400);
    expect(previewToSourceScroll(450, 5_000, 4_000, anchors)).toBe(900);
  });

  it('uses the final scroll ranges after the last semantic anchor', () => {
    const anchors = [{ sourceTop: 0, previewTop: 0 }];

    expect(sourceToPreviewScroll(5_000, 5_000, 4_000, anchors)).toBe(4_000);
    expect(previewToSourceScroll(4_000, 5_000, 4_000, anchors)).toBe(5_000);
  });

  it('falls back to proportional scrolling when no rendered anchor exists', () => {
    expect(sourceToPreviewScroll(2_500, 5_000, 4_000, [])).toBe(2_000);
    expect(previewToSourceScroll(2_000, 5_000, 4_000, [])).toBe(2_500);
  });
});

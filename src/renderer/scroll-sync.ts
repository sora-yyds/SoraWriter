export interface ScrollAnchor {
  sourceTop: number;
  previewTop: number;
}

const interpolate = (value: number, fromStart: number, fromEnd: number, toStart: number, toEnd: number): number => {
  if (fromEnd <= fromStart) return toStart;
  const ratio = Math.max(0, Math.min(1, (value - fromStart) / (fromEnd - fromStart)));
  return toStart + ratio * (toEnd - toStart);
};

function normalizeAnchors(anchors: ScrollAnchor[], sourceRange: number, previewRange: number): ScrollAnchor[] {
  const sorted = anchors
    .filter(({ sourceTop, previewTop }) => Number.isFinite(sourceTop) && Number.isFinite(previewTop))
    .map(({ sourceTop, previewTop }) => ({
      sourceTop: Math.max(0, Math.min(sourceRange, sourceTop)),
      previewTop: Math.max(0, Math.min(previewRange, previewTop)),
    }))
    .sort((left, right) => left.sourceTop - right.sourceTop || left.previewTop - right.previewTop);
  if (sorted.length === 0) return [];
  const monotonic: ScrollAnchor[] = [];
  for (const anchor of sorted) {
    const previous = monotonic.at(-1);
    if (previous && (anchor.sourceTop <= previous.sourceTop || anchor.previewTop < previous.previewTop)) continue;
    monotonic.push(anchor);
  }
  const last = monotonic.at(-1);
  if (!last || last.sourceTop < sourceRange || last.previewTop < previewRange) {
    monotonic.push({ sourceTop: sourceRange, previewTop: previewRange });
  }
  return monotonic;
}

export function sourceToPreviewScroll(
  sourceTop: number,
  sourceRange: number,
  previewRange: number,
  anchors: ScrollAnchor[],
): number {
  const points = normalizeAnchors(anchors, sourceRange, previewRange);
  const first = points[0];
  if (!first) return sourceRange > 0 ? sourceTop / sourceRange * previewRange : 0;
  if (sourceTop <= first.sourceTop) return first.previewTop;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1]!;
    const current = points[index]!;
    if (sourceTop <= current.sourceTop) {
      return interpolate(sourceTop, previous.sourceTop, current.sourceTop, previous.previewTop, current.previewTop);
    }
  }
  return previewRange;
}

export function previewToSourceScroll(
  previewTop: number,
  sourceRange: number,
  previewRange: number,
  anchors: ScrollAnchor[],
): number {
  const points = normalizeAnchors(anchors, sourceRange, previewRange);
  const first = points[0];
  if (!first) return previewRange > 0 ? previewTop / previewRange * sourceRange : 0;
  if (previewTop <= first.previewTop) return first.sourceTop;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1]!;
    const current = points[index]!;
    if (previewTop <= current.previewTop) {
      return interpolate(previewTop, previous.previewTop, current.previewTop, previous.sourceTop, current.sourceTop);
    }
  }
  return sourceRange;
}

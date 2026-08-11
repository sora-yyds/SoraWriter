export function normalizeLineEndings(sourceText: string): string {
  return sourceText.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
}

export interface MinimalTextChange {
  from: number;
  to: number;
  insert: string;
}

export function computeMinimalTextChange(currentText: string, nextText: string): MinimalTextChange | undefined {
  if (currentText === nextText) return undefined;
  const sharedLimit = Math.min(currentText.length, nextText.length);
  let from = 0;
  while (from < sharedLimit && currentText[from] === nextText[from]) from += 1;

  let currentEnd = currentText.length;
  let nextEnd = nextText.length;
  while (currentEnd > from && nextEnd > from && currentText[currentEnd - 1] === nextText[nextEnd - 1]) {
    currentEnd -= 1;
    nextEnd -= 1;
  }
  return { from, to: currentEnd, insert: nextText.slice(from, nextEnd) };
}

export function rawOffsetToNormalizedOffset(rawOffset: number, rawSourceText: string): number {
  const clampedOffset = Math.max(0, Math.min(rawOffset, rawSourceText.length));
  return normalizeLineEndings(rawSourceText.slice(0, clampedOffset)).length;
}

export function normalizedOffsetToRawOffset(normalizedOffset: number, rawSourceText: string): number {
  const targetOffset = Math.max(0, normalizedOffset);
  let rawOffset = 0;
  let currentOffset = 0;
  while (rawOffset < rawSourceText.length && currentOffset < targetOffset) {
    if (rawSourceText[rawOffset] === '\r' && rawSourceText[rawOffset + 1] === '\n') {
      rawOffset += 2;
    } else {
      rawOffset += 1;
    }
    currentOffset += 1;
  }
  return rawOffset;
}

function sourceLineEndings(rawSourceText: string): string[] {
  return rawSourceText.match(/\r\n|\r|\n/g) ?? [];
}

export function restoreLineEndings(nextNormalizedText: string, previousRawSourceText: string): string {
  const endings = sourceLineEndings(previousRawSourceText);
  const fallback = endings.at(-1) ?? '\n';
  let endingIndex = 0;
  return normalizeLineEndings(nextNormalizedText).replaceAll('\n', () => endings[endingIndex++] ?? fallback);
}

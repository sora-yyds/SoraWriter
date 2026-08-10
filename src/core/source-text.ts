export function normalizeLineEndings(sourceText: string): string {
  return sourceText.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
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

export const PREVIEW_SOURCE_BYTE_LIMIT = 1_000_000;
export const PREVIEW_LINE_LIMIT = 100_000;

export interface DocumentPerformanceProfile {
  sourceBytes: number;
  lineCount: number;
  previewStrategy: 'realtime' | 'deferred';
}

function countLines(sourceText: string): number {
  if (sourceText.length === 0) return 0;
  let lineCount = 1;
  for (let index = 0; index < sourceText.length; index += 1) {
    const character = sourceText[index];
    if (character === '\n') lineCount += 1;
    else if (character === '\r') {
      lineCount += 1;
      if (sourceText[index + 1] === '\n') index += 1;
    }
  }
  return lineCount;
}

export function getDocumentPerformanceProfile(sourceText: string): DocumentPerformanceProfile {
  const sourceBytes = new TextEncoder().encode(sourceText).byteLength;
  const lineCount = countLines(sourceText);
  const previewStrategy = sourceBytes >= PREVIEW_SOURCE_BYTE_LIMIT || lineCount >= PREVIEW_LINE_LIMIT
    ? 'deferred'
    : 'realtime';
  return { sourceBytes, lineCount, previewStrategy };
}

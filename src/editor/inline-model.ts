export type InlineBlockKind = 'heading' | 'paragraph' | 'placeholder';

export interface InlineBlock {
  kind: InlineBlockKind;
  startOffset: number;
  endOffset: number;
  sourceText: string;
  content: string;
  level?: number;
  placeholderType?: string;
}

interface Line {
  text: string;
  startOffset: number;
  endOffset: number;
}

function splitLines(sourceText: string): Line[] {
  const lines: Line[] = [];
  let offset = 0;
  for (const match of sourceText.matchAll(/([^\r\n]*)(\r\n|\n|\r|$)/g)) {
    const full = match[0] ?? '';
    const text = match[1] ?? '';
    const newline = match[2] ?? '';
    if (!full && offset >= sourceText.length) break;
    lines.push({ text, startOffset: offset, endOffset: offset + text.length });
    offset += full.length;
    if (!newline && offset >= sourceText.length) break;
  }
  return lines;
}

function placeholderBlock(lines: Line[], placeholderType: string): InlineBlock {
  const first = lines[0]!;
  const last = lines.at(-1)!;
  const sourceText = lines.map((line) => line.text).join('\n');
  return {
    kind: 'placeholder',
    startOffset: first.startOffset,
    endOffset: last.endOffset,
    sourceText,
    content: sourceText.slice(0, 120),
    placeholderType,
  };
}

export function parseInlineBlocks(sourceText: string): InlineBlock[] {
  const lines = splitLines(sourceText);
  const blocks: InlineBlock[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (!line.text.trim()) continue;

    const heading = /^(#{1,6})\s+(.*)$/.exec(line.text);
    if (heading) {
      blocks.push({
        kind: 'heading',
        startOffset: line.startOffset,
        endOffset: line.endOffset,
        sourceText: line.text,
        content: heading[2] ?? '',
        level: heading[1]?.length ?? 1,
      });
      continue;
    }

    const fence = /^\s*(```+|~~~+)(.*)$/.exec(line.text);
    if (fence) {
      const marker = fence[1] ?? '```';
      const fenceLines = [line];
      for (index += 1; index < lines.length; index += 1) {
        fenceLines.push(lines[index]!);
        if (lines[index]!.text.trim().startsWith(marker)) break;
      }
      blocks.push(placeholderBlock(fenceLines, '代码块/图表'));
      continue;
    }

    if (line.text.trim() === '---' || /^\s*\$\$/.test(line.text)) {
      const marker = line.text.trim() === '---' ? '---' : '$$';
      const blockLines = [line];
      for (index += 1; index < lines.length; index += 1) {
        blockLines.push(lines[index]!);
        if (lines[index]!.text.trim().startsWith(marker)) break;
      }
      blocks.push(placeholderBlock(blockLines, marker === '---' ? 'Front Matter' : '数学公式'));
      continue;
    }

    if (/^\s*(?:>|[-+*]\s|\d+[.)]\s|\|)/.test(line.text)) {
      blocks.push(placeholderBlock([line], '复杂 Markdown 块'));
      continue;
    }

    blocks.push({
      kind: 'paragraph',
      startOffset: line.startOffset,
      endOffset: line.endOffset,
      sourceText: line.text,
      content: line.text,
    });
  }

  return blocks;
}

export function serializeInlineBlock(block: Pick<InlineBlock, 'kind' | 'content' | 'level'>): string {
  if (block.kind === 'heading') return `${'#'.repeat(block.level ?? 1)} ${block.content}`;
  return block.content;
}

export function applyInlineBlockEdit(sourceText: string, block: InlineBlock, content: string): string {
  const replacement = serializeInlineBlock({ kind: block.kind, content, level: block.level });
  return `${sourceText.slice(0, block.startOffset)}${replacement}${sourceText.slice(block.endOffset)}`;
}

export type InlineBlockKind = 'heading' | 'paragraph' | 'list-item' | 'blockquote' | 'placeholder';

export interface InlineBlock {
  kind: InlineBlockKind;
  startOffset: number;
  endOffset: number;
  sourceText: string;
  content: string;
  level?: number;
  marker?: string;
  placeholderType?: string;
  renderable?: boolean;
}

export type InlineMarkName = 'bold' | 'italic' | 'strike' | 'code' | 'link';

export interface InlineMark {
  type: InlineMarkName;
  attrs?: { href?: string };
}

export interface InlineSegment {
  text: string;
  marks: InlineMark[];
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

function placeholderBlock(lines: Line[], placeholderType: string, renderable = true): InlineBlock {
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
    renderable,
  };
}

function looksLikeRawHtml(lineText: string): boolean {
  const trimmed = lineText.trim();
  return trimmed.startsWith('<!--')
    || /<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^>]*|\/?)>/.test(trimmed);
}

function closesRawHtmlBlock(lineText: string): boolean {
  return lineText.includes('-->') || /<\/[A-Za-z][A-Za-z0-9-]*\s*>/.test(lineText);
}

function findClosingLine(lines: Line[], startIndex: number, marker: string): number | undefined {
  for (let candidate = startIndex + 1; candidate < lines.length; candidate += 1) {
    if (lines[candidate]!.text.trim() === marker) return candidate;
  }
  return undefined;
}

export function parseInlineBlocks(sourceText: string): InlineBlock[] {
  const lines = splitLines(sourceText);
  const blocks: InlineBlock[] = [];
  const firstContentLineIndex = lines.findIndex((line) => Boolean(line.text.trim()));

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

    if (line.text.trim() === '---') {
      const closingIndex = index === firstContentLineIndex ? findClosingLine(lines, index, '---') : undefined;
      if (closingIndex !== undefined) {
        blocks.push(placeholderBlock(lines.slice(index, closingIndex + 1), 'Front Matter', false));
        index = closingIndex;
      } else {
        blocks.push(placeholderBlock([line], '复杂 Markdown 块'));
      }
      continue;
    }

    if (/^\s*\$\$/.test(line.text)) {
      const isSingleLineFormula = /^\s*\$\$.+\$\$\s*$/.test(line.text);
      const closingIndex = isSingleLineFormula ? index : findClosingLine(lines, index, '$$');
      if (closingIndex !== undefined) {
        blocks.push(placeholderBlock(lines.slice(index, closingIndex + 1), '数学公式'));
        index = closingIndex;
      } else {
        blocks.push(placeholderBlock([line], '数学公式'));
      }
      continue;
    }

    if (looksLikeRawHtml(line.text)) {
      const htmlLines = [line];
      if (!closesRawHtmlBlock(line.text)) {
        for (index += 1; index < lines.length; index += 1) {
          const nextLine = lines[index]!;
          if (!nextLine.text.trim()) break;
          htmlLines.push(nextLine);
          if (closesRawHtmlBlock(nextLine.text)) break;
        }
      }
      blocks.push(placeholderBlock(htmlLines, '原始 HTML', false));
      continue;
    }

    const listItem = /^(\s*(?:[-+*]|\d+[.)])\s+)(.*)$/.exec(line.text);
    if (listItem) {
      blocks.push({
        kind: 'list-item',
        startOffset: line.startOffset,
        endOffset: line.endOffset,
        sourceText: line.text,
        content: listItem[2] ?? '',
        marker: listItem[1] ?? '- ',
      });
      continue;
    }

    const blockquote = /^(\s*>\s?)(.*)$/.exec(line.text);
    if (blockquote) {
      blocks.push({
        kind: 'blockquote',
        startOffset: line.startOffset,
        endOffset: line.endOffset,
        sourceText: line.text,
        content: blockquote[2] ?? '',
        marker: blockquote[1] ?? '> ',
      });
      continue;
    }

    if (/^\s*(?:\|)/.test(line.text)) {
      const tableLines = [line];
      while (index + 1 < lines.length && /^\s*\|/.test(lines[index + 1]!.text)) {
        index += 1;
        tableLines.push(lines[index]!);
      }
      blocks.push(placeholderBlock(tableLines, '复杂 Markdown 块'));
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

export function serializeInlineBlock(block: Pick<InlineBlock, 'kind' | 'content' | 'level' | 'marker'>): string {
  if (block.kind === 'heading') return `${'#'.repeat(block.level ?? 1)} ${block.content}`;
  if (block.kind === 'list-item' || block.kind === 'blockquote') return `${block.marker ?? ''}${block.content}`;
  return block.content;
}

const safeLinkPattern = /^(?:https?:|mailto:|\/|\.\/|\.\.\/)/i;

function pushSegment(segments: InlineSegment[], text: string, marks: InlineMark[] = []): void {
  if (!text) return;
  const previous = segments.at(-1);
  if (previous && JSON.stringify(previous.marks) === JSON.stringify(marks)) {
    previous.text += text;
  } else {
    segments.push({ text, marks: marks.map((mark) => ({ ...mark, attrs: mark.attrs ? { ...mark.attrs } : undefined })) });
  }
}

export function parseInlineSegments(markdown: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  let cursor = 0;
  while (cursor < markdown.length) {
    const rest = markdown.slice(cursor);
    const link = /^\[([^\]\n]+)\]\(([^)\s]+)\)/.exec(rest);
    if (link) {
      const href = link[2] ?? '';
      if (safeLinkPattern.test(href)) {
        pushSegment(segments, link[1] ?? '', [{ type: 'link', attrs: { href } }]);
        cursor += link[0].length;
        continue;
      }
    }

    const mark = rest.match(/^(\*\*|__|~~|`|\*|_)(.+?)\1/);
    if (mark) {
      const marker = mark[1] ?? '';
      const text = mark[2] ?? '';
      const type: InlineMarkName = marker === '**' || marker === '__'
        ? 'bold'
        : marker === '~~'
          ? 'strike'
          : marker === '`'
            ? 'code'
            : 'italic';
      pushSegment(segments, text, [{ type }]);
      cursor += mark[0].length;
      continue;
    }

    const nextMarker = rest.search(/[*_`~[]/);
    const length = nextMarker < 0 ? rest.length : Math.max(1, nextMarker);
    pushSegment(segments, rest.slice(0, length));
    cursor += length;
  }
  return segments;
}

export function serializeInlineSegments(segments: InlineSegment[]): string {
  return segments.map((segment) => {
    let value = segment.text;
    for (const mark of [...segment.marks].reverse()) {
      if (mark.type === 'bold') value = `**${value}**`;
      else if (mark.type === 'italic') value = `*${value}*`;
      else if (mark.type === 'strike') value = `~~${value}~~`;
      else if (mark.type === 'code') value = `\`${value}\``;
      else if (mark.type === 'link' && mark.attrs?.href) value = `[${value}](${mark.attrs.href})`;
    }
    return value;
  }).join('');
}

export function applyInlineBlockEdit(sourceText: string, block: InlineBlock, content: string): string {
  const replacement = serializeInlineBlock({
    kind: block.kind,
    content,
    level: block.level,
    marker: block.marker,
  });
  return `${sourceText.slice(0, block.startOffset)}${replacement}${sourceText.slice(block.endOffset)}`;
}

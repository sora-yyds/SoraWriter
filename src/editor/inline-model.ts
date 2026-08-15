import { hasInlineMath } from '../core/inline-math.js';
import { restoreLineEndings } from '../core/source-text.js';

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
  editorKind?: InlineSourceEditorKind;
  language?: string;
  renderable?: boolean;
}

export type InlineSourceEditorKind = 'code' | 'mermaid' | 'math' | 'frontmatter' | 'source' | 'task-list' | 'projection';

export type InlineMarkName = 'bold' | 'italic' | 'strike' | 'code' | 'link';

export interface InlineMark {
  type: InlineMarkName;
  attrs?: { href?: string; marker?: string };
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

function placeholderBlock(
  lines: Line[],
  placeholderType: string,
  renderable = true,
  editorKind: InlineSourceEditorKind = 'source',
): InlineBlock {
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
    editorKind,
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

function rawHtmlBlockEnd(lines: Line[], startIndex: number): number {
  const firstLine = lines[startIndex]!.text;
  if (firstLine.trim().startsWith('<!--')) {
    for (let candidate = startIndex; candidate < lines.length; candidate += 1) {
      if (lines[candidate]!.text.includes('-->')) return candidate;
    }
    return startIndex;
  }

  const rootTag = /^\s*<([A-Za-z][A-Za-z0-9-]*)(?:\s|>)/.exec(firstLine)?.[1];
  if (!rootTag || /\/>\s*$/.test(firstLine)) return startIndex;
  const closingTag = new RegExp(`</${rootTag}\\s*>`, 'i');
  for (let candidate = startIndex; candidate < lines.length; candidate += 1) {
    if (closingTag.test(lines[candidate]!.text)) return candidate;
  }
  return closesRawHtmlBlock(firstLine) ? startIndex : startIndex;
}

function findClosingLine(lines: Line[], startIndex: number, marker: string): number | undefined {
  for (let candidate = startIndex + 1; candidate < lines.length; candidate += 1) {
    if (lines[candidate]!.text.trim() === marker) return candidate;
  }
  return undefined;
}

// CommonMark backslash escapes: a backslash before ASCII punctuation.
const escapedPunctuationPattern = /\\[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;

const blockquoteLinePattern = /^\s*>/;
const listItemLinePattern = /^\s*(?:[-+*]|\d+[.)])\s+/;
const taskItemLinePattern = /^(?: {0,3})(?:[-+*]|\d{1,9}[.)])[ \t]+\[[ xX]\](?:[ \t]+|$)/;

function inlineProjectionType(lineText: string): string | undefined {
  if (/^\s*\[\^[^\]\n]+\]:/.test(lineText)) return '脚注定义';
  if (/\[\^[^\]\n]+\]/.test(lineText)) return '脚注引用';
  if (/!\[[^\]\n]*\]\(/.test(lineText)
    || /(?:https?:\/\/|www\.)[^\s<]+/i.test(lineText)) {
    return '内联渲染';
  }
  // Inline math cannot survive the inline mark model: `$...$` has no mark and
  // would stay visible as literal source. Detection matches the renderer's own
  // tokenizer so Live and Split agree on which paragraphs contain math.
  if (hasInlineMath(lineText)) return '内联渲染';
  // A backslash escape has no mark either. Keeping it in the mark model would
  // both show the backslash and let the escaped delimiter form a mark, so
  // `\*text*` would render as italic in Live and as literal text in Split.
  if (escapedPunctuationPattern.test(lineText)) return '内联渲染';
  return undefined;
}

function collectListLines(lines: Line[], startIndex: number): { lines: Line[]; endIndex: number } {
  const collected = [lines[startIndex]!];
  let endIndex = startIndex;
  for (let candidate = startIndex + 1; candidate < lines.length;) {
    const line = lines[candidate]!;
    if (listItemLinePattern.test(line.text) || /^\s+\S/.test(line.text)) {
      collected.push(line);
      endIndex = candidate;
      candidate += 1;
      continue;
    }
    if (line.text.trim()) break;

    let nextContent = candidate + 1;
    while (nextContent < lines.length && !lines[nextContent]!.text.trim()) nextContent += 1;
    const continuation = lines[nextContent];
    if (!continuation || (!listItemLinePattern.test(continuation.text) && !/^\s+\S/.test(continuation.text))) break;
    while (candidate < nextContent) {
      collected.push(lines[candidate]!);
      endIndex = candidate;
      candidate += 1;
    }
  }
  return { lines: collected, endIndex };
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
      const language = (fence[2] ?? '').trim().toLowerCase();
      const fenceLines = [line];
      for (index += 1; index < lines.length; index += 1) {
        fenceLines.push(lines[index]!);
        if (lines[index]!.text.trim().startsWith(marker)) break;
      }
      blocks.push(placeholderBlock(
        fenceLines,
        language === 'mermaid' ? '图表' : '代码块',
        true,
        language === 'mermaid' ? 'mermaid' : 'code',
      ));
      blocks.at(-1)!.language = language;
      continue;
    }

    if (line.text.trim() === '---') {
      const closingIndex = index === firstContentLineIndex ? findClosingLine(lines, index, '---') : undefined;
      if (closingIndex !== undefined) {
        blocks.push(placeholderBlock(lines.slice(index, closingIndex + 1), 'Front Matter', true, 'frontmatter'));
        blocks.at(-1)!.language = 'yaml';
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
        blocks.push(placeholderBlock(lines.slice(index, closingIndex + 1), '数学公式', true, 'math'));
        index = closingIndex;
      } else {
        blocks.push(placeholderBlock([line], '数学公式', true, 'math'));
      }
      continue;
    }

    if (looksLikeRawHtml(line.text)) {
      const closingIndex = rawHtmlBlockEnd(lines, index);
      const htmlLines = lines.slice(index, closingIndex + 1);
      index = closingIndex;
      blocks.push(placeholderBlock(htmlLines, '原始 HTML', true));
      continue;
    }

    if (listItemLinePattern.test(line.text)) {
      const list = collectListLines(lines, index);
      const contentLines = list.lines.filter((candidate) => candidate.text.trim());
      const isTaskList = contentLines.length > 0 && contentLines.every((candidate) => taskItemLinePattern.test(candidate.text));
      blocks.push(placeholderBlock(
        list.lines,
        isTaskList ? '任务列表' : '列表',
        true,
        isTaskList ? 'task-list' : 'source',
      ));
      index = list.endIndex;
      continue;
    }

    if (blockquoteLinePattern.test(line.text)) {
      const quoteLines = [line];
      while (index + 1 < lines.length && blockquoteLinePattern.test(lines[index + 1]!.text)) {
        index += 1;
        quoteLines.push(lines[index]!);
      }
      blocks.push(placeholderBlock(quoteLines, '引用'));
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

    const projectionType = inlineProjectionType(line.text);
    if (projectionType) {
      blocks.push(placeholderBlock([line], projectionType, true, 'projection'));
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

    const boldItalic = rest.match(/^(\*\*\*|___)(.+?)\1/);
    if (boldItalic) {
      const outer = boldItalic[1] ?? '***';
      const boldMarker = outer === '***' ? '**' : '__';
      const italicMarker = outer === '***' ? '*' : '_';
      pushSegment(segments, boldItalic[2] ?? '', [
        { type: 'bold', attrs: { marker: boldMarker } },
        { type: 'italic', attrs: { marker: italicMarker } },
      ]);
      cursor += boldItalic[0].length;
      continue;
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
      pushSegment(segments, text, [{ type, attrs: { marker } }]);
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
      if (mark.type === 'bold') { const marker = mark.attrs?.marker ?? '**'; value = `${marker}${value}${marker}`; }
      else if (mark.type === 'italic') { const marker = mark.attrs?.marker ?? '*'; value = `${marker}${value}${marker}`; }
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

export function applyInlineSourceRangeEdit(
  sourceText: string,
  startOffset: number,
  endOffset: number,
  nextNormalizedSource: string,
): string {
  const previousSource = sourceText.slice(startOffset, endOffset);
  const replacement = restoreLineEndings(nextNormalizedSource, previousSource);
  return `${sourceText.slice(0, startOffset)}${replacement}${sourceText.slice(endOffset)}`;
}

function fencedBodyRange(normalizedSource: string): { from: number; to: number } | undefined {
  const firstBreak = normalizedSource.indexOf('\n');
  const lastBreak = normalizedSource.lastIndexOf('\n');
  if (firstBreak < 0 || lastBreak <= firstBreak) return undefined;
  const closingLine = normalizedSource.slice(lastBreak + 1).trim();
  if (!/^(?:```+|~~~+)\s*$/.test(closingLine)) return undefined;
  return { from: firstBreak + 1, to: lastBreak };
}

function frontMatterBodyRange(normalizedSource: string): { from: number; to: number } | undefined {
  const firstBreak = normalizedSource.indexOf('\n');
  const lastBreak = normalizedSource.lastIndexOf('\n');
  if (firstBreak < 0 || lastBreak <= firstBreak || normalizedSource.slice(lastBreak + 1).trim() !== '---') return undefined;
  return { from: firstBreak + 1, to: lastBreak };
}

export function shouldExitInlineSourceEditor(
  value: string,
  selectionStart: number,
  selectionEnd: number,
): boolean {
  if (selectionStart !== selectionEnd) return false;
  if (selectionEnd !== value.length) return false;
  return value.endsWith('\n');
}

export function inlineSourceEditorValue(rawBlockSource: string, editorKind: InlineSourceEditorKind): string {
  const normalized = rawBlockSource.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
  if (editorKind !== 'code' && editorKind !== 'mermaid' && editorKind !== 'frontmatter') return normalized;
  const range = editorKind === 'frontmatter' ? frontMatterBodyRange(normalized) : fencedBodyRange(normalized);
  return range ? normalized.slice(range.from, range.to) : normalized;
}

export function applyInlineEditorEdit(
  sourceText: string,
  startOffset: number,
  endOffset: number,
  nextEditorValue: string,
  editorKind: InlineSourceEditorKind,
): string {
  const previousRawSource = sourceText.slice(startOffset, endOffset);
  if (editorKind !== 'code' && editorKind !== 'mermaid' && editorKind !== 'frontmatter') {
    return applyInlineSourceRangeEdit(sourceText, startOffset, endOffset, nextEditorValue);
  }

  const normalized = previousRawSource.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
  const range = editorKind === 'frontmatter' ? frontMatterBodyRange(normalized) : fencedBodyRange(normalized);
  if (!range) return applyInlineSourceRangeEdit(sourceText, startOffset, endOffset, nextEditorValue);
  const nextNormalizedSource = `${normalized.slice(0, range.from)}${nextEditorValue}${normalized.slice(range.to)}`;
  return applyInlineSourceRangeEdit(sourceText, startOffset, endOffset, nextNormalizedSource);
}

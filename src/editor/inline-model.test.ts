import { describe, expect, it } from 'vitest';
import {
  applyInlineBlockEdit,
  parseInlineBlocks,
  parseInlineSegments,
  serializeInlineSegments,
} from './inline-model.js';

describe('inline source model', () => {
  it('maps headings and paragraphs back to exact source ranges', () => {
    const source = '# Title\r\n\r\nBody';
    const blocks = parseInlineBlocks(source);
    expect(blocks.map((block) => block.kind)).toEqual(['heading', 'paragraph']);
    expect(applyInlineBlockEdit(source, blocks[0]!, 'Renamed')).toBe('# Renamed\r\n\r\nBody');
    expect(applyInlineBlockEdit(source, blocks[1]!, 'Changed')).toBe('# Title\r\n\r\nChanged');
  });

  it('keeps complex blocks as non-editable placeholders', () => {
    const blocks = parseInlineBlocks('```mermaid\ngraph TD; A-->B\n```\n\nText');
    expect(blocks[0]?.kind).toBe('placeholder');
    expect(blocks[0]?.placeholderType).toBe('代码块/图表');
    expect(blocks[1]?.kind).toBe('paragraph');
  });

  it('maps safe inline marks and links without rewriting source', () => {
    const source = 'Use **bold**, *italic*, `code`, ~~old~~ and [docs](https://example.com).';
    const segments = parseInlineSegments(source);
    expect(segments.some((segment) => segment.marks.some((mark) => mark.type === 'bold'))).toBe(true);
    expect(serializeInlineSegments(segments)).toBe(source);
  });
});

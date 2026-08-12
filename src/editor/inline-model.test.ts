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
    expect(blocks[0]?.renderable).toBe(true);
    expect(blocks[1]?.kind).toBe('paragraph');
  });

  it('keeps raw HTML blocks as source-only placeholders', () => {
    const blocks = parseInlineBlocks('<div class="notice">\nunsafe content\n</div>\n\n<https://example.com>');

    expect(blocks[0]).toMatchObject({ kind: 'placeholder', placeholderType: '原始 HTML', renderable: false });
    expect(blocks[0]?.sourceText).toContain('unsafe content');
    expect(blocks[1]).toMatchObject({ kind: 'paragraph', content: '<https://example.com>' });
  });

  it('maps safe inline marks and links without rewriting source', () => {
    const source = 'Use **bold**, *italic*, `code`, ~~old~~ and [docs](https://example.com).';
    const segments = parseInlineSegments(source);
    expect(segments.some((segment) => segment.marks.some((mark) => mark.type === 'bold'))).toBe(true);
    expect(serializeInlineSegments(segments)).toBe(source);
  });

  it('keeps simple lists and blockquotes editable with their source markers', () => {
    const blocks = parseInlineBlocks('- **one**\n> quote\n\n| A | B |');
    expect(blocks[0]).toMatchObject({ kind: 'list-item', marker: '- ', content: '**one**' });
    expect(blocks[1]).toMatchObject({ kind: 'blockquote', marker: '> ', content: 'quote' });
    expect(blocks[2]?.kind).toBe('placeholder');
    expect(blocks[2]?.renderable).toBe(true);

    expect(applyInlineBlockEdit('- **one**\n> quote', blocks[0]!, 'two')).toBe('- two\n> quote');
    expect(applyInlineBlockEdit('- **one**\n> quote', blocks[1]!, 'updated')).toBe('- **one**\n> updated');
  });

  it('recognizes front matter only at the beginning and limits its source range', () => {
    const source = '\n---\ntitle: Notes\n---\n\n# Heading\n\n---\n\nBody';
    const blocks = parseInlineBlocks(source);

    expect(blocks[0]).toMatchObject({
      kind: 'placeholder',
      placeholderType: 'Front Matter',
      renderable: false,
      sourceText: '---\ntitle: Notes\n---',
    });
    expect(blocks[1]).toMatchObject({ kind: 'heading', content: 'Heading' });
    expect(blocks[2]).toMatchObject({ kind: 'placeholder', placeholderType: '复杂 Markdown 块', sourceText: '---' });
    expect(blocks[3]).toMatchObject({ kind: 'paragraph', content: 'Body' });
  });

  it('does not let an unclosed front matter marker consume the document', () => {
    const blocks = parseInlineBlocks('---\n# Still visible\n\nParagraph');
    expect(blocks.map((block) => block.kind)).toEqual(['placeholder', 'heading', 'paragraph']);
    expect(blocks[0]?.placeholderType).toBe('复杂 Markdown 块');
  });

  it('groups consecutive table rows into one source-only placeholder', () => {
    const blocks = parseInlineBlocks('| A | B |\n| - | - |\n| 1 | 2 |\n\nAfter');
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toMatchObject({
      kind: 'placeholder',
      placeholderType: '复杂 Markdown 块',
      renderable: true,
      sourceText: '| A | B |\n| - | - |\n| 1 | 2 |',
    });
    expect(blocks[1]).toMatchObject({ kind: 'paragraph', content: 'After' });
  });
});

import { describe, expect, it } from 'vitest';
import {
  applyInlineBlockEdit,
  applyInlineEditorEdit,
  applyInlineSourceRangeEdit,
  inlineSourceEditorValue,
  parseInlineBlocks,
  parseInlineSegments,
  serializeInlineSegments,
  shouldExitInlineSourceEditor,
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
    expect(blocks[0]?.placeholderType).toBe('图表');
    expect(blocks[0]?.editorKind).toBe('mermaid');
    expect(blocks[0]?.renderable).toBe(true);
    expect(blocks[1]?.kind).toBe('paragraph');
  });

  it('keeps raw HTML blocks as safe rendered projections', () => {
    const blocks = parseInlineBlocks('<div class="notice">\nunsafe content\n</div>\n\n<https://example.com>');

    expect(blocks[0]).toMatchObject({ kind: 'placeholder', placeholderType: '原始 HTML', renderable: true });
    expect(blocks[0]?.sourceText).toContain('unsafe content');
    expect(blocks[1]).toMatchObject({
      kind: 'placeholder',
      placeholderType: '内联渲染',
      editorKind: 'projection',
      sourceText: '<https://example.com>',
    });
  });

  it('maps safe inline marks and links without rewriting source', () => {
    const source = 'Use **bold**, *italic*, `code`, ~~old~~ and [docs](https://example.com).';
    const segments = parseInlineSegments(source);
    expect(segments.some((segment) => segment.marks.some((mark) => mark.type === 'bold'))).toBe(true);
    expect(serializeInlineSegments(segments)).toBe(source);
  });

  it('preserves nested emphasis delimiters without leaving marker text behind', () => {
    const source = 'This is ***bold italic***, __bold__, and _italic_.';
    const segments = parseInlineSegments(source);

    expect(segments.find((segment) => segment.text === 'bold italic')?.marks.map((mark) => mark.type))
      .toEqual(['bold', 'italic']);
    expect(serializeInlineSegments(segments)).toBe(source);
  });

  it('groups nested lists and blockquotes into lossless rendered projections', () => {
    const source = [
      '> first',
      '>',
      '> > nested',
      '',
      '* one',
      '* two',
      '',
      '  * nested',
      '  * another',
      '',
      'Paragraph',
    ].join('\n');
    const blocks = parseInlineBlocks(source);

    expect(blocks[0]).toMatchObject({
      kind: 'placeholder',
      placeholderType: '引用',
      renderable: true,
      sourceText: '> first\n>\n> > nested',
    });
    expect(blocks[1]).toMatchObject({
      kind: 'placeholder',
      placeholderType: '列表',
      renderable: true,
      sourceText: '* one\n* two\n\n  * nested\n  * another',
    });
    expect(blocks[2]).toMatchObject({ kind: 'paragraph', content: 'Paragraph' });
  });

  it('keeps task lists interactive without exposing a local source editor', () => {
    const blocks = parseInlineBlocks('* [x] highlighted code\n* [ ] pending task\n\nAfter');

    expect(blocks[0]).toMatchObject({
      kind: 'placeholder',
      placeholderType: '任务列表',
      editorKind: 'task-list',
      renderable: true,
      sourceText: '* [x] highlighted code\n* [ ] pending task',
    });
    expect(blocks[1]).toMatchObject({ kind: 'paragraph', content: 'After' });
  });

  it('projects inline math while keeping escapes editable inside a paragraph', () => {
    const source = [
      'Energy is $E = mc^2$.',
      '![logo](./logo.png)',
      'A note.[^1]',
      '[^1]: Footnote text.',
      '\\*literal asterisk*',
      'https://example.com',
    ].join('\n');
    const blocks = parseInlineBlocks(source);

    expect(blocks.map((block) => block.placeholderType)).toEqual([
      '内联渲染',
      '内联渲染',
      '脚注引用',
      '脚注定义',
      '内联渲染',
      '内联渲染',
    ]);
    expect(blocks[0]).toMatchObject({
      kind: 'placeholder',
      editorKind: 'projection',
      sourceText: 'Energy is $E = mc^2$.',
    });
    // A backslash escape has no inline mark, so the mark model would keep the
    // backslash visible and still let the escaped `*` form an italic run.
    expect(blocks[4]).toMatchObject({
      kind: 'placeholder',
      editorKind: 'projection',
      sourceText: '\\*literal asterisk*',
    });
  });

  it('leaves currency and code spans as editable paragraphs', () => {
    const source = [
      'The price is $5.',
      'Code `$x$` only.',
    ].join('\n');
    const blocks = parseInlineBlocks(source);

    expect(blocks.map((block) => block.kind)).toEqual(['paragraph', 'paragraph']);
    for (const block of blocks) {
      expect(serializeInlineSegments(parseInlineSegments(block.content))).toBe(block.content);
    }
  });

  it('exits a local source editor only from an empty trailing line', () => {
    expect(shouldExitInlineSourceEditor('x^2', 3, 3)).toBe(false);
    expect(shouldExitInlineSourceEditor('x^2\n', 4, 4)).toBe(true);
    expect(shouldExitInlineSourceEditor('x^2\n', 2, 2)).toBe(false);
    expect(shouldExitInlineSourceEditor('x^2\n', 0, 4)).toBe(false);
  });

  it('keeps a paired raw HTML element in one exact projection', () => {
    const source = '<details>\n<summary>More</summary>\n\nBody\n\n</details>\n\nAfter';
    const blocks = parseInlineBlocks(source);

    expect(blocks[0]).toMatchObject({
      kind: 'placeholder',
      placeholderType: '原始 HTML',
      sourceText: '<details>\n<summary>More</summary>\n\nBody\n\n</details>',
    });
    expect(blocks[1]).toMatchObject({ kind: 'paragraph', content: 'After' });
  });

  it('preserves block line endings when a Live textarea normalizes them', () => {
    const source = 'Before\r\n\r\n```ts\r\nconst value = 1;\r\n```\r\n\r\nAfter';
    const startOffset = source.indexOf('```ts');
    const endOffset = source.indexOf('\r\n\r\nAfter');

    expect(applyInlineSourceRangeEdit(
      source,
      startOffset,
      endOffset,
      '```ts\nconst value = 2;\n```',
    )).toBe('Before\r\n\r\n```ts\r\nconst value = 2;\r\n```\r\n\r\nAfter');
  });

  it('edits the body of fenced code without exposing or rewriting its fence', () => {
    const source = 'Before\r\n\r\n```typescript\r\nconst value = 1;\r\n```\r\n\r\nAfter';
    const block = parseInlineBlocks(source).find((candidate) => candidate.editorKind === 'code');
    expect(block).toMatchObject({ placeholderType: '代码块', editorKind: 'code' });
    expect(inlineSourceEditorValue(block!.sourceText, 'code')).toBe('const value = 1;');
    expect(applyInlineEditorEdit(source, block!.startOffset, block!.endOffset, 'const value = 2;', 'code'))
      .toBe('Before\r\n\r\n```typescript\r\nconst value = 2;\r\n```\r\n\r\nAfter');
  });

  it('recognizes front matter only at the beginning and limits its source range', () => {
    const source = '\n---\ntitle: Notes\n---\n\n# Heading\n\n---\n\nBody';
    const blocks = parseInlineBlocks(source);

    expect(blocks[0]).toMatchObject({
      kind: 'placeholder',
      placeholderType: 'Front Matter',
      editorKind: 'frontmatter',
      language: 'yaml',
      renderable: true,
      sourceText: '---\ntitle: Notes\n---',
    });
    expect(blocks[1]).toMatchObject({ kind: 'heading', content: 'Heading' });
    expect(blocks[2]).toMatchObject({ kind: 'placeholder', placeholderType: '复杂 Markdown 块', sourceText: '---' });
    expect(blocks[3]).toMatchObject({ kind: 'paragraph', content: 'Body' });
  });

  it('edits the YAML body of Front Matter without exposing or rewriting delimiters', () => {
    const source = '---\r\ntitle: Before\r\n---\r\n\r\nBody';
    const block = parseInlineBlocks(source)[0]!;

    expect(inlineSourceEditorValue(block.sourceText, 'frontmatter')).toBe('title: Before');
    expect(applyInlineEditorEdit(source, block.startOffset, block.endOffset, 'title: After', 'frontmatter'))
      .toBe('---\r\ntitle: After\r\n---\r\n\r\nBody');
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

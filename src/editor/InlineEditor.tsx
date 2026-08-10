import { useEffect, useRef, type MouseEvent } from 'react';
import { Mark, Node, mergeAttributes } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { EditorContent, useEditor } from '@tiptap/react';
import {
  applyInlineBlockEdit,
  parseInlineBlocks,
  parseInlineSegments,
  serializeInlineSegments,
  type InlineBlock,
  type InlineMarkName,
} from './inline-model.js';
import { createTranslator, type Locale } from '../renderer/i18n.js';

const MarkdownBold = Mark.create({
  name: 'markdownBold',
  parseHTML: () => [{ tag: 'strong' }, { tag: 'b' }],
  renderHTML: () => ['strong', 0],
});

const MarkdownDocument = Node.create({
  name: 'doc',
  topNode: true,
  content: 'block+',
});

const MarkdownText = Node.create({
  name: 'text',
  group: 'inline',
});

const MarkdownItalic = Mark.create({
  name: 'markdownItalic',
  parseHTML: () => [{ tag: 'em' }, { tag: 'i' }],
  renderHTML: () => ['em', 0],
});

const MarkdownStrike = Mark.create({
  name: 'markdownStrike',
  parseHTML: () => [{ tag: 's' }, { tag: 'del' }],
  renderHTML: () => ['s', 0],
});

const MarkdownCode = Mark.create({
  name: 'markdownCode',
  excludes: '_',
  parseHTML: () => [{ tag: 'code' }],
  renderHTML: () => ['code', 0],
});

const MarkdownLink = Mark.create({
  name: 'markdownLink',
  inclusive: false,
  addAttributes: () => ({ href: { default: '' } }),
  parseHTML: () => [{ tag: 'a[href]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'a',
    mergeAttributes(HTMLAttributes, {
      target: '_blank',
      rel: 'noreferrer noopener',
    }),
    0,
  ],
});

const MarkdownBlock = Node.create({
  name: 'markdownBlock',
  group: 'block',
  content: 'inline*',
  defining: true,
  addAttributes: () => ({
    kind: { default: 'paragraph' },
    level: { default: 0 },
    marker: { default: '' },
    startOffset: { default: 0 },
    endOffset: { default: 0 },
    sourceText: { default: '' },
  }),
  parseHTML: () => [{ tag: 'p[data-md-block]' }],
  renderHTML: ({ node, HTMLAttributes }) => {
    const tag = node.attrs.kind === 'heading'
      ? `h${node.attrs.level}`
      : node.attrs.kind === 'blockquote'
        ? 'blockquote'
        : 'p';
    return [tag, mergeAttributes(HTMLAttributes, {
      'data-md-block': node.attrs.kind,
      ...(node.attrs.marker ? { 'data-md-marker': node.attrs.marker } : {}),
    }), 0];
  },
});

const MarkdownPlaceholder = Node.create({
  name: 'markdownPlaceholder',
  group: 'block',
  atom: true,
  selectable: true,
  isolating: true,
  addAttributes: () => ({
    placeholderType: { default: '复杂 Markdown 块' },
    placeholderHeading: { default: '复杂内容：复杂 Markdown 块' },
    placeholderState: { default: '状态：仅显示占位，源码仍保持不变。' },
    editSourceLabel: { default: '编辑源码' },
    sourceText: { default: '' },
    startOffset: { default: 0 },
    endOffset: { default: 0 },
  }),
  parseHTML: () => [{ tag: 'div[data-md-placeholder]' }],
  renderHTML: ({ node, HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, {
      'data-md-placeholder': node.attrs.placeholderType,
      'data-md-start-offset': String(node.attrs.startOffset),
      'data-md-end-offset': String(node.attrs.endOffset),
    }),
    ['strong', {}, String(node.attrs.placeholderHeading ?? node.attrs.placeholderType)],
    ['p', {}, String(node.attrs.placeholderState ?? '')],
    ['p', {}, String(node.attrs.sourceText ?? '').slice(0, 160)],
    ['button', { type: 'button', 'data-md-edit-source': 'true' }, String(node.attrs.editSourceLabel ?? '编辑源码')],
  ],
});

const extensions = [
  MarkdownDocument,
  MarkdownText,
  MarkdownBold,
  MarkdownItalic,
  MarkdownStrike,
  MarkdownCode,
  MarkdownLink,
  MarkdownBlock,
  MarkdownPlaceholder,
];

const markTypeByInlineName: Record<InlineMarkName, string> = {
  bold: 'markdownBold',
  italic: 'markdownItalic',
  strike: 'markdownStrike',
  code: 'markdownCode',
  link: 'markdownLink',
};

const inlineNameByMarkType: Record<string, InlineMarkName | undefined> = {
  markdownBold: 'bold',
  markdownItalic: 'italic',
  markdownStrike: 'strike',
  markdownCode: 'code',
  markdownLink: 'link',
};

function createInlineNodes(markdown: string) {
  return parseInlineSegments(markdown).map((segment) => ({
    type: 'text',
    text: segment.text,
    marks: segment.marks.map((mark) => ({
      type: markTypeByInlineName[mark.type],
      ...(mark.attrs ? { attrs: mark.attrs } : {}),
    })),
  }));
}

function serializeNodeContent(node: ProseMirrorNode): string {
  const segments: Array<{ text: string; marks: Array<{ type: InlineMarkName; attrs?: { href?: string } }> }> = [];
  node.forEach((child) => {
    const marks = child.marks.flatMap((mark) => {
      const type = inlineNameByMarkType[mark.type.name];
      return type ? [{ type, attrs: typeof mark.attrs.href === 'string' ? { href: mark.attrs.href } : undefined }] : [];
    });
    segments.push({ text: child.textContent, marks });
  });
  return serializeInlineSegments(segments);
}

function createInlineContent(sourceText: string, locale: Locale) {
  const t = createTranslator(locale);
  const blocks = parseInlineBlocks(sourceText);
  if (blocks.length === 0) {
    return { type: 'doc', content: [{ type: 'markdownBlock', attrs: { sourceText: '' } }] };
  }
  return {
    type: 'doc',
    content: blocks.map((block) => {
      if (block.kind === 'placeholder') {
        return {
          type: 'markdownPlaceholder',
          attrs: {
            placeholderType: block.placeholderType,
            placeholderHeading: t('placeholder.content', {
              type: block.placeholderType === '代码块/图表'
                ? t('placeholder.codeChart')
                : block.placeholderType === '数学公式'
                  ? t('placeholder.math')
                  : block.placeholderType === 'Front Matter'
                    ? t('placeholder.frontMatter')
                    : block.placeholderType === '原始 HTML'
                      ? t('placeholder.rawHtml')
                      : t('placeholder.complex'),
            }),
            placeholderState: t('placeholder.state'),
            editSourceLabel: t('placeholder.editSource'),
            sourceText: block.sourceText,
            startOffset: block.startOffset,
            endOffset: block.endOffset,
          },
        };
      }
      return {
        type: 'markdownBlock',
        attrs: {
          kind: block.kind,
          level: block.level ?? 0,
          marker: block.marker ?? '',
          startOffset: block.startOffset,
          endOffset: block.endOffset,
          sourceText: block.sourceText,
        },
        content: block.content ? createInlineNodes(block.content) : undefined,
      };
    }),
  };
}

export interface InlineEditorProps {
  sourceText: string;
  onSourceTextChange(sourceText: string): void;
  onEditSource?(startOffset: number, endOffset: number): void;
  locale: Locale;
}

export function InlineEditor({ sourceText, onSourceTextChange, onEditSource, locale }: InlineEditorProps) {
  const sourceTextRef = useRef(sourceText);
  const suppressUpdatesRef = useRef(false);
  sourceTextRef.current = sourceText;

  const editor = useEditor({
    extensions,
    content: createInlineContent(sourceText, locale),
    editorProps: {
      attributes: {
        class: 'inline-editor-content',
        spellcheck: 'true',
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      if (suppressUpdatesRef.current) return;
      const changedBlocks: Array<{ block: InlineBlock; content: string }> = [];
      currentEditor.state.doc.descendants((node) => {
        if (node.type.name !== 'markdownBlock') return;
        const original = String(node.attrs.sourceText ?? '');
        const expectedContent = node.attrs.kind === 'heading'
          ? original.replace(/^#{1,6}\s+/, '')
          : node.attrs.kind === 'list-item' || node.attrs.kind === 'blockquote'
            ? original.slice(String(node.attrs.marker ?? '').length)
            : original;
        const content = serializeNodeContent(node);
        if (content === expectedContent) return;
        changedBlocks.push({
          block: {
            kind: node.attrs.kind,
            startOffset: node.attrs.startOffset,
            endOffset: node.attrs.endOffset,
            sourceText: original,
            content: original,
            level: node.attrs.level,
            marker: node.attrs.marker,
          },
          content,
        });
      });

      if (changedBlocks.length !== 1) return;
      const changed = changedBlocks[0]!;
      onSourceTextChange(applyInlineBlockEdit(sourceTextRef.current, changed.block, changed.content));
    },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const expected = JSON.stringify(createInlineContent(sourceText, locale));
    const current = JSON.stringify(editor.getJSON());
    if (expected === current) return;
    suppressUpdatesRef.current = true;
    editor.commands.setContent(createInlineContent(sourceText, locale), false);
    suppressUpdatesRef.current = false;
  }, [editor, locale, sourceText]);

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-md-edit-source]');
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    const placeholder = target.closest<HTMLElement>('[data-md-placeholder]');
    const startOffset = Number(placeholder?.dataset.mdStartOffset);
    const endOffset = Number(placeholder?.dataset.mdEndOffset);
    if (Number.isFinite(startOffset) && Number.isFinite(endOffset)) onEditSource?.(startOffset, endOffset);
  };

  return (
    <div className="inline-editor-shell" onClick={handleClick}>
      <EditorContent editor={editor} />
    </div>
  );
}

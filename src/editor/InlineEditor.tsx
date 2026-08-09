import { useEffect, useRef } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import { applyInlineBlockEdit, parseInlineBlocks, type InlineBlock } from './inline-model.js';

const MarkdownBlock = Node.create({
  name: 'markdownBlock',
  group: 'block',
  content: 'inline*',
  defining: true,
  addAttributes: () => ({
    kind: { default: 'paragraph' },
    level: { default: 0 },
    startOffset: { default: 0 },
    endOffset: { default: 0 },
    sourceText: { default: '' },
  }),
  parseHTML: () => [{ tag: 'p[data-md-block]' }],
  renderHTML: ({ node, HTMLAttributes }) => {
    const tag = node.attrs.kind === 'heading' ? `h${node.attrs.level}` : 'p';
    return [tag, mergeAttributes(HTMLAttributes, { 'data-md-block': node.attrs.kind }), 0];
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
    sourceText: { default: '' },
    startOffset: { default: 0 },
    endOffset: { default: 0 },
  }),
  parseHTML: () => [{ tag: 'div[data-md-placeholder]' }],
  renderHTML: ({ node, HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-md-placeholder': node.attrs.placeholderType }),
    `复杂内容：${node.attrs.placeholderType}（请切换 Source 编辑）`,
  ],
});

const extensions = [MarkdownBlock, MarkdownPlaceholder];

function createInlineContent(sourceText: string) {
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
          startOffset: block.startOffset,
          endOffset: block.endOffset,
          sourceText: block.sourceText,
        },
        content: block.content ? [{ type: 'text', text: block.content }] : undefined,
      };
    }),
  };
}

export interface InlineEditorProps {
  sourceText: string;
  onSourceTextChange(sourceText: string): void;
}

export function InlineEditor({ sourceText, onSourceTextChange }: InlineEditorProps) {
  const sourceTextRef = useRef(sourceText);
  const suppressUpdatesRef = useRef(false);
  sourceTextRef.current = sourceText;

  const editor = useEditor({
    extensions,
    content: createInlineContent(sourceText),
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
        const content = node.textContent;
        if (content === original) return;
        changedBlocks.push({
          block: {
            kind: node.attrs.kind,
            startOffset: node.attrs.startOffset,
            endOffset: node.attrs.endOffset,
            sourceText: original,
            content: original,
            level: node.attrs.level,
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
    const expected = JSON.stringify(createInlineContent(sourceText));
    const current = JSON.stringify(editor.getJSON());
    if (expected === current) return;
    suppressUpdatesRef.current = true;
    editor.commands.setContent(createInlineContent(sourceText), false);
    suppressUpdatesRef.current = false;
  }, [editor, sourceText]);

  return <EditorContent editor={editor} />;
}

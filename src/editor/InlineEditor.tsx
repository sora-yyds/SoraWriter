import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { Extension, Mark, Node as TiptapNode, mergeAttributes } from '@tiptap/core';
import type { Mark as ProseMirrorMark, Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { EditorContent, useEditor } from '@tiptap/react';
import hljs from 'highlight.js';
import {
  applyInlineBlockEdit,
  applyInlineEditorEdit,
  inlineSourceEditorValue,
  parseInlineBlocks,
  parseInlineSegments,
  serializeInlineSegments,
  shouldExitInlineSourceEditor,
  type InlineBlock,
  type InlineMarkName,
} from './inline-model.js';
import { createTranslator, type Locale } from '../renderer/i18n.js';
import { renderMarkdown } from '../core/markdown.js';
import { updateTaskItemMarker } from '../core/markdown.js';
import {
  enhancePreview,
  observePreviewTheme,
  resolvePreviewTheme,
  type PreviewTheme,
} from '../renderer/preview-enhancements.js';

const MarkdownBold = Mark.create({
  name: 'markdownBold',
  parseHTML: () => [{ tag: 'strong' }, { tag: 'b' }],
  renderHTML: () => ['strong', 0],
});

const MarkdownDocument = TiptapNode.create({
  name: 'doc',
  topNode: true,
  content: 'block+',
});

const MarkdownText = TiptapNode.create({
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

const revealableMarkNames = ['markdownLink', 'markdownBold', 'markdownItalic', 'markdownStrike', 'markdownCode'];

function markDelimiters(mark: ProseMirrorMark): { open: string; close: string } {
  switch (mark.type.name) {
    case 'markdownBold': { const marker = typeof mark.attrs.marker === 'string' ? mark.attrs.marker : '**'; return { open: marker, close: marker }; }
    case 'markdownItalic': { const marker = typeof mark.attrs.marker === 'string' ? mark.attrs.marker : '*'; return { open: marker, close: marker }; }
    case 'markdownStrike': return { open: '~~', close: '~~' };
    case 'markdownCode': return { open: '`', close: '`' };
    case 'markdownLink': return { open: '[', close: `](${typeof mark.attrs.href === 'string' ? mark.attrs.href : ''})` };
    default: return { open: '', close: '' };
  }
}

const RevealMarkdownMarks = Extension.create({
  name: 'revealMarkdownMarks',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations(state) {
            const { doc, selection } = state;
            if (!selection.empty) return DecorationSet.empty;
            const cursor = selection.from;
            const decorations: Decoration[] = [];
            const seen = new Set<string>();

            doc.descendants((node, blockPos) => {
              if (node.type.name !== 'markdownBlock') return false;
              const contentFrom = blockPos + 1;
              const contentTo = contentFrom + node.content.size;
              if (cursor < contentFrom || cursor > contentTo) return false;

              const children: Array<{ child: ProseMirrorNode; from: number; to: number }> = [];
              let cursor2 = contentFrom;
              node.forEach((child) => {
                children.push({ child, from: cursor2, to: cursor2 + child.nodeSize });
                cursor2 += child.nodeSize;
              });

              const touching = children.filter((entry) => cursor >= entry.from && cursor <= entry.to);
              for (const entry of touching) {
                for (const markName of revealableMarkNames) {
                  const mark = entry.child.marks.find((candidate) => candidate.type.name === markName);
                  if (!mark) continue;

                  let from = entry.from;
                  let to = entry.to;
                  let startIndex = children.indexOf(entry);
                  let endIndex = startIndex;
                  while (startIndex > 0 && mark.isInSet(children[startIndex - 1]!.child.marks)) {
                    startIndex -= 1;
                    from = children[startIndex]!.from;
                  }
                  while (endIndex < children.length - 1 && mark.isInSet(children[endIndex + 1]!.child.marks)) {
                    endIndex += 1;
                    to = children[endIndex]!.to;
                  }

                  const key = `${markName}:${from}:${to}`;
                  if (seen.has(key)) continue;
                  seen.add(key);

                  const priority = revealableMarkNames.indexOf(markName);
                  const { open, close } = markDelimiters(mark);
                  if (open) decorations.push(Decoration.widget(from, () => {
                    const span = globalThis.document.createElement('span');
                    span.className = 'md-reveal-token';
                    span.contentEditable = 'false';
                    span.textContent = open;
                    return span;
                  }, { side: -100 + priority, ignoreSelection: true }));
                  if (close) decorations.push(Decoration.widget(to, () => {
                    const span = globalThis.document.createElement('span');
                    span.className = 'md-reveal-token';
                    span.contentEditable = 'false';
                    span.textContent = close;
                    return span;
                  }, { side: 100 - priority, ignoreSelection: true }));
                  if (markName !== 'markdownCode') {
                    decorations.push(Decoration.inline(from, to, { class: 'md-reveal-active' }));
                  }
                }
              }
              return false;
            });

            return DecorationSet.create(doc, decorations);
          },
        },
      }),
    ];
  },
});

const MarkdownBlock = TiptapNode.create({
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
      'data-md-start-offset': String(node.attrs.startOffset),
      ...(node.attrs.marker ? { 'data-md-marker': node.attrs.marker } : {}),
    }), 0];
  },
});

const MarkdownPlaceholder = TiptapNode.create({
  name: 'markdownPlaceholder',
  group: 'block',
  atom: true,
  selectable: false,
  isolating: true,
  addAttributes: () => ({
    placeholderType: { default: '复杂 Markdown 块' },
    placeholderHeading: { default: '复杂内容：复杂 Markdown 块' },
    placeholderState: { default: '状态：仅显示占位，源码仍保持不变。' },
    editorKind: { default: 'source' },
    editorValue: { default: '' },
    language: { default: '' },
    sourceEditorLabel: { default: '区块 Markdown 源码' },
    renderable: { default: false },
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
      'data-md-renderable': node.attrs.renderable ? 'true' : 'false',
      'data-md-editor-kind': String(node.attrs.editorKind ?? 'source'),
      ...(node.attrs.language ? { 'data-md-language': String(node.attrs.language) } : {}),
      tabindex: '0',
      contenteditable: 'false',
    }),
    ['strong', {}, String(node.attrs.placeholderHeading ?? node.attrs.placeholderType)],
    ['p', {}, String(node.attrs.placeholderState ?? '')],
    ['div', { class: 'live-local-source-editor', 'data-md-local-editor': 'true' },
      ['span', { class: 'live-code-language', 'data-md-language-label': 'true' }, String(node.attrs.language ?? '')],
      ['pre', { class: 'live-code-highlight', 'data-md-code-highlight': 'true', 'aria-hidden': 'true' },
        ['code', { class: 'hljs' }],
      ],
      ['textarea', {
        'data-md-source-text': 'true',
        'aria-label': String(node.attrs.sourceEditorLabel ?? '区块 Markdown 源码'),
        spellcheck: 'false',
        rows: Math.min(18, Math.max(3, String(node.attrs.editorValue ?? '').split(/\r?\n/).length + 1)),
        value: String(node.attrs.editorValue ?? ''),
      }],
    ],
    ['div', { class: 'live-complex-preview', 'data-md-preview': 'true' }],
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
  RevealMarkdownMarks,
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

// remark drops footnote definitions that nothing references, so a definition
// projected on its own renders to empty HTML. Synthesizing one reference per
// label makes the definition list render; the reference paragraph is stripped
// from the result afterwards.
function footnoteReferences(definitionSource: string): string {
  const labels = [...definitionSource.matchAll(/^\s*\[\^([^\]\n]+)\]:/gm)].map((match) => match[1]);
  return labels.map((label) => `[^${label}]`).join(' ');
}

function editorContentMatchesSource(doc: ProseMirrorNode, sourceText: string): boolean {
  const blocks = parseInlineBlocks(sourceText);
  if (doc.childCount !== blocks.length) return false;
  for (let index = 0; index < blocks.length; index += 1) {
    const node = doc.child(index);
    const block = blocks[index]!;
    if (block.kind === 'placeholder') {
      if (node.type.name !== 'markdownPlaceholder'
        || String(node.attrs.sourceText ?? '') !== block.sourceText) return false;
      continue;
    }
    if (node.type.name !== 'markdownBlock'
      || node.attrs.kind !== block.kind
      || serializeNodeContent(node) !== block.content) return false;
  }
  return true;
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
            placeholderState: block.placeholderType === 'Front Matter'
              ? t('placeholder.metadataState')
              : block.renderable
                ? t('placeholder.previewState')
                : t('placeholder.sourceOnlyState'),
            editorKind: block.editorKind ?? 'source',
            editorValue: inlineSourceEditorValue(block.sourceText, block.editorKind ?? 'source'),
            language: block.language ?? '',
            sourceEditorLabel: t('placeholder.sourceEditorLabel'),
            renderable: block.renderable ?? false,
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
  locale: Locale;
  documentPath?: string;
  documentId?: string;
  extendedHtmlEnabled?: boolean;
}

export function InlineEditor({ sourceText, onSourceTextChange, locale, documentPath, documentId, extendedHtmlEnabled = false }: InlineEditorProps) {
  const sourceTextRef = useRef(sourceText);
  const suppressUpdatesRef = useRef(false);
  const pendingFocusBlockIndexRef = useRef<number | null>(null);
  const [previewTheme, setPreviewTheme] = useState<PreviewTheme>(() => resolvePreviewTheme());
  sourceTextRef.current = sourceText;

  useEffect(() => observePreviewTheme(setPreviewTheme), []);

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
      const currentBlocks = parseInlineBlocks(sourceTextRef.current).filter((block) => block.kind !== 'placeholder');
      let editableBlockIndex = 0;
      currentEditor.state.doc.descendants((node) => {
        if (node.type.name !== 'markdownBlock') return;
        const block = currentBlocks[editableBlockIndex];
        editableBlockIndex += 1;
        if (!block) return;
        const content = serializeNodeContent(node);
        if (content !== block.content) changedBlocks.push({ block, content });
      });

      if (changedBlocks.length !== 1) return;
      const changed = changedBlocks[0]!;
      const nextSourceText = applyInlineBlockEdit(sourceTextRef.current, changed.block, changed.content);
      sourceTextRef.current = nextSourceText;
      onSourceTextChange(nextSourceText);
    },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (editorContentMatchesSource(editor.state.doc, sourceText)) {
      if (pendingFocusBlockIndexRef.current !== null) focusPendingBlock();
      return;
    }
    const previousSelection = editor.state.selection;
    suppressUpdatesRef.current = true;
    editor.commands.setContent(createInlineContent(sourceText, locale), false);
    const maximumPosition = Math.max(1, editor.state.doc.content.size - 1);
    editor.commands.setTextSelection({
      from: Math.min(previousSelection.from, maximumPosition),
      to: Math.min(previousSelection.to, maximumPosition),
    });
    suppressUpdatesRef.current = false;
    if (pendingFocusBlockIndexRef.current !== null) focusPendingBlock();
  }, [editor, locale, sourceText]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return undefined;
    let active = true;
    const renderComplexBlocks = async () => {
      const blocks = parseInlineBlocks(sourceText);
      const footnoteDefinitions = blocks
        .filter((candidate) => candidate.placeholderType === '脚注定义')
        .map((candidate) => candidate.sourceText)
        .join('\n\n');
      const placeholders = Array.from(editor.view.dom.querySelectorAll<HTMLElement>('[data-md-placeholder]'));
      await Promise.all(placeholders.map(async (placeholder) => {
        const startOffset = Number(placeholder.dataset.mdStartOffset);
        const endOffset = Number(placeholder.dataset.mdEndOffset);
        const block = blocks.find((candidate) => candidate.kind === 'placeholder'
          && candidate.startOffset === startOffset
          && candidate.endOffset === endOffset);
        const preview = placeholder.querySelector<HTMLElement>('[data-md-preview]');
        if (!block || !preview) return;
        const textarea = placeholder.querySelector<HTMLTextAreaElement>('[data-md-source-text]');
        if (textarea && placeholder.dataset.mdEditing !== 'true' && document.activeElement !== textarea) {
          textarea.value = inlineSourceEditorValue(block.sourceText, block.editorKind ?? 'source');
        }
        if ((block.editorKind === 'code' || block.editorKind === 'frontmatter') && textarea) {
          const highlight = placeholder.querySelector<HTMLElement>('[data-md-code-highlight] code');
          const updateHighlight = () => {
            if (!highlight) return;
            const language = block.language && hljs.getLanguage(block.language) ? block.language : undefined;
            highlight.innerHTML = language
              ? hljs.highlight(textarea.value, { language }).value
              : hljs.highlightAuto(textarea.value).value;
          };
          updateHighlight();
          textarea.oninput = updateHighlight;
          textarea.onscroll = () => {
            const layer = highlight?.parentElement;
            if (layer) {
              layer.scrollTop = textarea.scrollTop;
              layer.scrollLeft = textarea.scrollLeft;
            }
          };
        }

        if (block.editorKind === 'code' || block.editorKind === 'frontmatter') {
          preview.replaceChildren();
          preview.dataset.state = 'ready';
          return;
        }

        const renderExtendedHtml = block.placeholderType === '原始 HTML' && extendedHtmlEnabled;
        if (!block.renderable) {
          preview.replaceChildren();
          return;
        }

        preview.dataset.state = 'pending';
        try {
          // A reference alone cannot resolve its label and a definition alone
          // renders to nothing, so each projection is rendered against the pair
          // and keeps only its own half of the output.
          const renderSource = block.placeholderType === '脚注引用' && footnoteDefinitions
            ? `${block.sourceText}\n\n${footnoteDefinitions}`
            : block.placeholderType === '脚注定义'
              ? `${footnoteReferences(block.sourceText)}\n\n${block.sourceText}`
              : block.sourceText;
          const result = await renderMarkdown(renderSource, { extendedHtmlEnabled: renderExtendedHtml });
          if (!active) return;
          if (renderExtendedHtml) {
            const prepared = document.createElement('div');
            prepared.innerHTML = result.html;
            // The sandbox frame ships its own fixed light stylesheet.
            await enhancePreview(prepared, documentPath, documentId, () => active, { theme: 'light' });
            if (!active) return;
            const frame = document.createElement('iframe');
            frame.className = 'live-raw-html-sandbox';
            frame.title = createTranslator(locale)('preview.sandboxTitle');
            frame.setAttribute('sandbox', '');
            frame.referrerPolicy = 'no-referrer';
            frame.srcdoc = `<!doctype html><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob: http: https:; style-src 'unsafe-inline'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"><style>body{margin:0;padding:12px;color:#20252b;font:15px/1.7 Georgia,serif}img{max-width:100%}pre{overflow:auto}</style>${prepared.innerHTML}`;
            preview.replaceChildren(frame);
          } else {
            const prepared = document.createElement('div');
            prepared.className = 'markdown-preview';
            prepared.innerHTML = result.html;
            if (block.placeholderType === '脚注引用') {
              prepared.querySelector('section[data-footnotes]')?.remove();
            }
            if (block.placeholderType === '脚注定义') {
              // Drop the synthetic reference paragraph rendered ahead of the
              // definition list; only the definitions belong to this block.
              while (prepared.firstElementChild && prepared.firstElementChild.tagName !== 'SECTION') {
                prepared.firstElementChild.remove();
              }
            }
            await enhancePreview(prepared, documentPath, documentId, () => active, { theme: previewTheme });
            if (!active) return;
            if (block.editorKind === 'task-list') {
              const inputs = Array.from(prepared.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
              inputs.forEach((input, taskIndex) => {
                const task = result.taskItems[taskIndex];
                if (!task) return;
                input.disabled = false;
                input.addEventListener('click', (event) => {
                  event.stopPropagation();
                  const currentTask = {
                    ...task,
                    markerOffset: block.startOffset + task.markerOffset,
                    startOffset: block.startOffset + task.startOffset,
                    endOffset: block.startOffset + task.endOffset,
                  };
                  const nextSourceText = updateTaskItemMarker(sourceTextRef.current, currentTask, input.checked);
                  if (nextSourceText === undefined) {
                    input.checked = task.checked;
                    return;
                  }
                  sourceTextRef.current = nextSourceText;
                  onSourceTextChange(nextSourceText);
                });
              });
            }
            preview.replaceChildren(prepared);
          }
          preview.dataset.state = 'ready';
        } catch {
          if (!active) return;
          preview.dataset.state = 'failed';
          preview.textContent = createTranslator(locale)('placeholder.previewFailed');
        }
      }));
    };
    void renderComplexBlocks();
    return () => {
      active = false;
    };
    // `previewTheme` is a render input: Mermaid bakes its palette into the SVG,
    // so a theme switch has to regenerate the projections.
  }, [documentId, documentPath, editor, extendedHtmlEnabled, locale, previewTheme, sourceText]);

  const closeLocalSourceEditor = (placeholder: HTMLElement) => {
    delete placeholder.dataset.mdEditing;
  };

  const openLocalSourceEditor = (placeholder: HTMLElement) => {
    if (placeholder.dataset.mdEditorKind === 'task-list'
      || placeholder.dataset.mdEditorKind === 'code'
      || placeholder.dataset.mdEditorKind === 'frontmatter') return;
    placeholder.dataset.mdEditing = 'true';
    const textarea = placeholder.querySelector<HTMLTextAreaElement>('[data-md-source-text]');
    if (!textarea) return;
    textarea.focus();
  };

  const applyLocalSourceEdit = (placeholder: HTMLElement, advanceFocus = false) => {
    const textarea = placeholder.querySelector<HTMLTextAreaElement>('[data-md-source-text]');
    const startOffset = Number(placeholder.dataset.mdStartOffset);
    const endOffset = Number(placeholder.dataset.mdEndOffset);
    if (!textarea || !Number.isFinite(startOffset) || !Number.isFinite(endOffset)) return;
    const editorKind = placeholder.dataset.mdEditorKind === 'code'
      || placeholder.dataset.mdEditorKind === 'mermaid'
      || placeholder.dataset.mdEditorKind === 'math'
      || placeholder.dataset.mdEditorKind === 'frontmatter'
      ? placeholder.dataset.mdEditorKind
      : 'source';
    const previousValue = inlineSourceEditorValue(sourceTextRef.current.slice(startOffset, endOffset), editorKind);
    closeLocalSourceEditor(placeholder);
    if (advanceFocus) {
      const blockIndex = parseInlineBlocks(sourceTextRef.current)
        .findIndex((block) => block.startOffset === startOffset && block.endOffset === endOffset);
      if (blockIndex >= 0) pendingFocusBlockIndexRef.current = blockIndex + 1;
    }
    if (textarea.value === previousValue) {
      if (advanceFocus) focusPendingBlock();
      return;
    }
    onSourceTextChange(applyInlineEditorEdit(sourceTextRef.current, startOffset, endOffset, textarea.value, editorKind));
  };

  const focusPendingBlock = () => {
    const blockIndex = pendingFocusBlockIndexRef.current;
    pendingFocusBlockIndexRef.current = null;
    if (blockIndex === null || !editor || editor.isDestroyed) return;
    const doc = editor.state.doc;
    if (blockIndex >= doc.childCount) return;
    let position = 0;
    for (let index = 0; index < blockIndex; index += 1) position += doc.child(index).nodeSize;
    const targetNode = doc.child(blockIndex);
    if (targetNode.type.name === 'markdownPlaceholder') {
      const placeholderDom = editor.view.nodeDOM(position);
      if (placeholderDom instanceof HTMLElement) {
        if (placeholderDom.dataset.mdEditorKind !== 'task-list') placeholderDom.dataset.mdEditing = 'true';
        placeholderDom.querySelector<HTMLTextAreaElement>('[data-md-source-text]')?.focus();
        return;
      }
    }
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.near(doc.resolve(position + 1))));
    editor.view.focus();
  };

  useEffect(() => {
    if (!editor || editor.isDestroyed) return undefined;
    const handlePlaceholderClick = (event: Event) => {
      const target = event.target as HTMLElement;
      if (target.closest('textarea, a, input')) return;
      const placeholder = target.closest<HTMLElement>('[data-md-placeholder]');
      if (placeholder) openLocalSourceEditor(placeholder);
    };
    const handlePlaceholderMouseDown = (event: Event) => {
      const target = event.target as HTMLElement;
      if (target.closest('textarea, a, input')) return;
      const placeholder = target.closest<HTMLElement>('[data-md-placeholder]');
      if (!placeholder || placeholder.dataset.mdEditorKind === 'task-list') return;
      event.preventDefault();
      openLocalSourceEditor(placeholder);
    };
    const handlePlaceholderKeyDown = (event: Event) => {
      if (!(event instanceof globalThis.KeyboardEvent) || (event.key !== 'Enter' && event.key !== ' ')) return;
      const target = event.target as HTMLElement;
      if (target.closest('textarea, a, input')) return;
      const placeholder = target.closest<HTMLElement>('[data-md-placeholder]');
      if (!placeholder) return;
      event.preventDefault();
      openLocalSourceEditor(placeholder);
    };
    editor.view.dom.addEventListener('mousedown', handlePlaceholderMouseDown, true);
    editor.view.dom.addEventListener('click', handlePlaceholderClick, true);
    editor.view.dom.addEventListener('keydown', handlePlaceholderKeyDown, true);
    return () => {
      editor.view.dom.removeEventListener('mousedown', handlePlaceholderMouseDown, true);
      editor.view.dom.removeEventListener('click', handlePlaceholderClick, true);
      editor.view.dom.removeEventListener('keydown', handlePlaceholderKeyDown, true);
    };
  }, [editor, locale]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const textarea = (event.target as HTMLElement).closest<HTMLTextAreaElement>('[data-md-source-text]');
    const placeholder = textarea?.closest<HTMLElement>('[data-md-placeholder]');
    if (!textarea || !placeholder) return;
    event.stopPropagation();
    if (event.key === 'Tab') {
      event.preventDefault();
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      textarea.setRangeText('  ', start, end, 'end');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      const startOffset = Number(placeholder.dataset.mdStartOffset);
      const endOffset = Number(placeholder.dataset.mdEndOffset);
      const editorKind = placeholder.dataset.mdEditorKind === 'code'
        || placeholder.dataset.mdEditorKind === 'mermaid'
        || placeholder.dataset.mdEditorKind === 'math'
        || placeholder.dataset.mdEditorKind === 'frontmatter'
        ? placeholder.dataset.mdEditorKind
        : 'source';
      if (Number.isFinite(startOffset) && Number.isFinite(endOffset)) {
        textarea.value = inlineSourceEditorValue(sourceTextRef.current.slice(startOffset, endOffset), editorKind);
      }
      closeLocalSourceEditor(placeholder);
    } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      applyLocalSourceEdit(placeholder, true);
    } else if (event.key === 'Enter'
      && shouldExitInlineSourceEditor(textarea.value, textarea.selectionStart, textarea.selectionEnd)) {
      event.preventDefault();
      applyLocalSourceEdit(placeholder, true);
    }
  };

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    const textarea = (event.target as HTMLElement).closest<HTMLTextAreaElement>('[data-md-source-text]');
    const placeholder = textarea?.closest<HTMLElement>('[data-md-placeholder]');
    if (!textarea || !placeholder || event.relatedTarget instanceof Node && placeholder.contains(event.relatedTarget)) return;
    applyLocalSourceEdit(placeholder);
  };

  return (
    <div className="inline-editor-shell" onKeyDownCapture={handleKeyDown} onBlur={handleBlur}>
      <EditorContent editor={editor} />
    </div>
  );
}

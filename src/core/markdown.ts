import { toString } from 'mdast-util-to-string';
import rehypeHighlight from 'rehype-highlight';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema, type Options as SanitizeSchema } from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import type { Code, Heading, Image, ListItem, Root } from 'mdast';
import type { Element, Root as HastRoot } from 'hast';

export interface OutlineItem {
  id: string;
  depth: Heading['depth'];
  text: string;
  startOffset: number;
  endOffset: number;
}

export interface MermaidBlock {
  id: string;
  source: string;
  startOffset: number;
  endOffset: number;
}

export interface MarkdownTaskItem {
  id: string;
  checked: boolean;
  markerOffset: number;
  startOffset: number;
  endOffset: number;
}

export interface MarkdownRenderResult {
  html: string;
  contentStartOffset: number;
  outline: OutlineItem[];
  mermaidBlocks: MermaidBlock[];
  taskItems: MarkdownTaskItem[];
}

export interface MarkdownRenderOptions {
  extendedHtmlEnabled?: boolean;
  signal?: AbortSignal;
}

const offsetOf = (value: number | undefined): number => value ?? 0;

const localImageProtocol = 'sorawriter-image';
const markdownSanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), 'details', 'summary'],
  attributes: {
    ...defaultSchema.attributes,
    details: [...(defaultSchema.attributes?.details ?? []), 'open'],
  },
  protocols: {
    ...defaultSchema.protocols,
    src: [...(defaultSchema.protocols?.src ?? []), localImageProtocol],
  },
};
const extendedHtmlSanitizeSchema: SanitizeSchema = {
  ...markdownSanitizeSchema,
  tagNames: [
    ...(markdownSanitizeSchema.tagNames ?? []),
    'abbr', 'audio', 'button', 'fieldset', 'label', 'legend', 'mark', 'meter',
    'optgroup', 'option', 'progress', 'select', 'textarea', 'time', 'track', 'video',
  ],
  attributes: {
    ...markdownSanitizeSchema.attributes,
    audio: ['controls', 'loop', 'muted', 'preload', 'src'],
    button: [['type', 'button', 'reset'], 'disabled', 'name', 'value'],
    fieldset: ['disabled', 'name'],
    input: [
      ['type', /^(?:button|checkbox|color|date|datetime-local|email|month|number|password|radio|range|reset|search|tel|text|time|url|week)$/i],
      'checked', 'disabled', 'max', 'maxLength', 'min', 'minLength', 'multiple', 'name',
      'pattern', 'placeholder', 'readOnly', 'required', 'size', 'step', 'value',
    ],
    label: ['htmlFor'],
    meter: ['high', 'low', 'max', 'min', 'optimum', 'value'],
    optgroup: ['disabled', 'label'],
    option: ['disabled', 'label', 'selected', 'value'],
    progress: ['max', 'value'],
    select: ['disabled', 'multiple', 'name', 'required', 'size'],
    source: [...(markdownSanitizeSchema.attributes?.source ?? []), 'media', 'src', 'type'],
    textarea: ['cols', 'disabled', 'maxLength', 'minLength', 'name', 'placeholder', 'readOnly', 'required', 'rows'],
    time: ['dateTime'],
    track: ['default', 'kind', 'label', 'src', 'srcLang'],
    video: ['controls', 'height', 'loop', 'muted', 'playsInline', 'poster', 'preload', 'src', 'width'],
  },
  protocols: {
    ...markdownSanitizeSchema.protocols,
    poster: ['http', 'https', 'data'],
    src: [...(markdownSanitizeSchema.protocols?.src ?? []), 'data', 'blob'],
  },
  required: {
    ...markdownSanitizeSchema.required,
    input: {},
  },
};

function protectLocalImagePaths(tree: Root, sourceText: string): void {
  visit(tree, 'image', (node: Image) => {
    let localPath = node.url;
    const startOffset = node.position?.start.offset;
    const endOffset = node.position?.end.offset;
    if (startOffset !== undefined && endOffset !== undefined) {
      const rawImage = sourceText.slice(startOffset, endOffset);
      const rawMatch = /^!\[[^\]\n]*\]\((?:<([^>\n]+)>|([^)\n]+))/.exec(rawImage);
      const rawDestination = rawMatch?.[1] ?? rawMatch?.[2];
      if (rawDestination) localPath = rawDestination.replaceAll('\\\\', '\\');
    }
    if (!/^(?:[a-z]:[\\/]|\\\\)/i.test(localPath)) return;
    node.url = `${localImageProtocol}:${encodeURIComponent(localPath)}`;
  });
}

function collectDerivedData(tree: Root, sourceText: string) {
  const outline: OutlineItem[] = [];
  const mermaidBlocks: MermaidBlock[] = [];
  const taskItems: MarkdownTaskItem[] = [];
  const firstRenderableNode = tree.children.find((node) => node.type !== 'yaml'
    && node.type !== 'definition');
  const contentStartOffset = firstRenderableNode?.position?.start.offset ?? sourceText.length;

  visit(tree, 'heading', (node: Heading, index) => {
    const startOffset = offsetOf(node.position?.start.offset);
    const endOffset = offsetOf(node.position?.end.offset);
    const id = `heading-${startOffset}-${node.depth}-${index ?? 0}`;
    node.data = { ...node.data, hProperties: { ...node.data?.hProperties, id } };
    outline.push({ id, depth: node.depth, text: toString(node), startOffset, endOffset });
  });

  visit(tree, 'code', (node: Code, index) => {
    if (node.lang?.toLowerCase() !== 'mermaid') return;
    const startOffset = offsetOf(node.position?.start.offset);
    const endOffset = offsetOf(node.position?.end.offset);
    mermaidBlocks.push({
      id: `mermaid-${startOffset}-${endOffset}-${index ?? 0}`,
      source: node.value,
      startOffset,
      endOffset,
    });
  });

  visit(tree, 'listItem', (node: ListItem, index) => {
    if (typeof node.checked !== 'boolean') return;
    const startOffset = offsetOf(node.position?.start.offset);
    const endOffset = offsetOf(node.position?.end.offset);
    const rawItem = sourceText.slice(startOffset, endOffset);
    const marker = /^(?: {0,3})(?:[*+-]|\d{1,9}[.)])[ \t]+\[([ xX])\]/.exec(rawItem);
    if (!marker) return;
    const markerOffset = startOffset + marker[0].lastIndexOf('[') + 1;
    taskItems.push({
      id: `task-${markerOffset}-${index ?? 0}`,
      checked: node.checked,
      markerOffset,
      startOffset,
      endOffset,
    });
  });

  return { contentStartOffset, outline, mermaidBlocks, taskItems };
}

export function updateTaskItemMarker(
  sourceText: string,
  task: MarkdownTaskItem,
  checked: boolean,
): string | undefined {
  const marker = sourceText[task.markerOffset];
  if (marker !== ' ' && marker !== 'x' && marker !== 'X') return undefined;
  if ((marker !== ' ') !== task.checked) return undefined;
  const nextMarker = checked ? 'x' : ' ';
  if (marker === nextMarker || (checked && marker === 'X')) return sourceText;
  return `${sourceText.slice(0, task.markerOffset)}${nextMarker}${sourceText.slice(task.markerOffset + 1)}`;
}

function annotateCodeLanguages() {
  return (tree: HastRoot) => {
    visit(tree, 'element', (node: Element) => {
      if (node.tagName !== 'code') return;
      const className = node.properties?.className as unknown;
      const classNames: string[] = Array.isArray(className)
        ? className.map(String)
        : typeof className === 'string'
          ? className.split(/\s+/)
          : [];
      const languageClass = classNames.find((value) => value.startsWith('language-'));
      if (!languageClass) return;
      node.properties = { ...node.properties, dataLanguage: languageClass.slice('language-'.length) };
    });
  };
}

function wrapTablesForScrolling() {
  return (tree: HastRoot) => {
    visit(tree, 'element', (node: Element, index, parent) => {
      if (node.tagName !== 'table' || index === undefined || !parent) return;
      parent.children[index] = {
        type: 'element',
        tagName: 'div',
        properties: { className: ['markdown-table-scroll'] },
        children: [node],
      };
    });
  };
}

export async function renderMarkdown(
  sourceText: string,
  options: MarkdownRenderOptions = {},
): Promise<MarkdownRenderResult> {
  const extendedHtmlEnabled = options.extendedHtmlEnabled ?? false;
  const throwIfAborted = () => {
    if (options.signal?.aborted) {
      const error = new Error('Markdown rendering was cancelled.');
      error.name = 'AbortError';
      throw error;
    }
  };
  throwIfAborted();
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkFrontmatter, ['yaml'])
    .use(remarkMath)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw);

  processor
    .use(rehypeSanitize, extendedHtmlEnabled ? extendedHtmlSanitizeSchema : markdownSanitizeSchema)
    .use(rehypeKatex)
    .use(rehypeHighlight, { detect: false })
    .use(annotateCodeLanguages)
    .use(wrapTablesForScrolling)
    .use(rehypeStringify);

  const tree = processor.parse(sourceText) as Root;
  throwIfAborted();
  protectLocalImagePaths(tree, sourceText);
  const derived = collectDerivedData(tree, sourceText);
  const transformed = await processor.run(tree);
  throwIfAborted();

  return {
    html: String(processor.stringify(transformed)),
    ...derived,
  };
}

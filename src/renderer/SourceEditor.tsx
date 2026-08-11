import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { markdown } from '@codemirror/lang-markdown';
import { basicSetup, EditorView } from 'codemirror';
import {
  normalizeLineEndings,
  computeMinimalTextChange,
  normalizedOffsetToRawOffset,
  rawOffsetToNormalizedOffset,
  restoreLineEndings,
} from '../core/source-text.js';

export interface SourceEditorProps {
  value: string;
  onChange(value: string): void;
  selection?: { from: number; to: number };
  restoreScrollTop?: number;
  onViewStateChange?(state: { cursorOffset: number; scrollTop: number }): void;
}

export interface SourceEditorHandle {
  getScroller(): HTMLElement | undefined;
  getScrollTopForOffset(rawOffset: number): number | undefined;
}

export const SourceEditor = forwardRef<SourceEditorHandle, SourceEditorProps>(function SourceEditor({ value, onChange, selection, restoreScrollTop, onViewStateChange }, ref) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onViewStateChangeRef = useRef(onViewStateChange);
  const syncingRef = useRef(false);
  const valueRef = useRef(value);
  valueRef.current = value;

  onChangeRef.current = onChange;
  onViewStateChangeRef.current = onViewStateChange;

  useImperativeHandle(ref, () => ({
    getScroller: () => viewRef.current?.scrollDOM,
    getScrollTopForOffset: (rawOffset) => {
      const view = viewRef.current;
      if (!view) return undefined;
      const offset = rawOffsetToNormalizedOffset(rawOffset, valueRef.current);
      const block = view.lineBlockAt(Math.max(0, Math.min(offset, view.state.doc.length)));
      return block.top + view.documentPadding.top;
    },
  }), []);

  useEffect(() => {
    if (!containerRef.current) return undefined;

    const view = new EditorView({
      doc: value,
      extensions: [
        basicSetup,
        markdown(),
        EditorView.lineWrapping,
        EditorView.updateListener.of((update) => {
          if (syncingRef.current) return;
          if (update.docChanged) {
            const nextValue = restoreLineEndings(update.state.doc.toString(), valueRef.current);
            if (nextValue !== valueRef.current) onChangeRef.current(nextValue);
          }
          if (update.docChanged || update.selectionSet) {
            onViewStateChangeRef.current?.({
              cursorOffset: normalizedOffsetToRawOffset(update.state.selection.main.head, valueRef.current),
              scrollTop: viewRef.current?.scrollDOM.scrollTop ?? 0,
            });
          }
        }),
        EditorView.theme({
          '&': {
            height: '100%',
            backgroundColor: 'var(--editor-background)',
            color: 'var(--editor-foreground)',
            fontSize: '15px',
          },
          '.cm-scroller': {
            fontFamily: 'var(--editor-font)',
            lineHeight: '1.7',
          },
          '.cm-content': {
            padding: '28px 32px 50vh',
            caretColor: 'var(--accent)',
          },
          '.cm-gutters': {
            backgroundColor: 'var(--editor-background)',
            borderRight: '1px solid var(--border)',
            color: 'var(--muted)',
          },
          '.cm-activeLine, .cm-activeLineGutter': {
            backgroundColor: 'var(--active-line)',
          },
          '&.cm-focused': {
            outline: 'none',
          },
        }),
      ],
      parent: containerRef.current,
    });

    viewRef.current = view;
  const handleScroll = () => {
      onViewStateChangeRef.current?.({
        cursorOffset: normalizedOffsetToRawOffset(view.state.selection.main.head, valueRef.current),
        scrollTop: view.scrollDOM.scrollTop,
      });
    };
    view.scrollDOM.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      view.scrollDOM.removeEventListener('scroll', handleScroll);
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || normalizeLineEndings(view.state.doc.toString()) === normalizeLineEndings(value)) return;

    const nextText = normalizeLineEndings(value);
    const change = computeMinimalTextChange(view.state.doc.toString(), nextText);
    if (!change) return;
    syncingRef.current = true;
    view.dispatch({ changes: change });
    syncingRef.current = false;
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !selection) return;
    const from = Math.max(0, Math.min(rawOffsetToNormalizedOffset(selection.from, value), view.state.doc.length));
    const to = Math.max(from, Math.min(rawOffsetToNormalizedOffset(selection.to, value), view.state.doc.length));
    view.dispatch({
      selection: { anchor: from, head: to },
      effects: EditorView.scrollIntoView(from, { y: 'center' }),
    });
    view.focus();
  }, [selection]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || restoreScrollTop === undefined) return;
    view.scrollDOM.scrollTop = Math.max(0, restoreScrollTop);
  }, [restoreScrollTop]);

  return <div className="source-editor" ref={containerRef} />;
});

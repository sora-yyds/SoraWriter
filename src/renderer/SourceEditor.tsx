import { useEffect, useRef } from 'react';
import { markdown } from '@codemirror/lang-markdown';
import { basicSetup, EditorView } from 'codemirror';

export interface SourceEditorProps {
  value: string;
  onChange(value: string): void;
  selection?: { from: number; to: number };
}

export function SourceEditor({ value, onChange, selection }: SourceEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const syncingRef = useRef(false);

  onChangeRef.current = onChange;

  useEffect(() => {
    if (!containerRef.current) return undefined;

    const view = new EditorView({
      doc: value,
      extensions: [
        basicSetup,
        markdown(),
        EditorView.lineWrapping,
        EditorView.updateListener.of((update) => {
          if (!update.docChanged || syncingRef.current) return;
          onChangeRef.current(update.state.doc.toString());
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
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || view.state.doc.toString() === value) return;

    syncingRef.current = true;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
    syncingRef.current = false;
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !selection) return;
    const from = Math.max(0, Math.min(selection.from, view.state.doc.length));
    const to = Math.max(from, Math.min(selection.to, view.state.doc.length));
    view.dispatch({
      selection: { anchor: from, head: to },
      effects: EditorView.scrollIntoView(from, { y: 'center' }),
    });
    view.focus();
  }, [selection]);

  return <div className="source-editor" ref={containerRef} />;
}

import { useEffect, useMemo, useRef } from "react";
import { EditorState } from "@codemirror/state";
import { EditorView, highlightActiveLine, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { search, searchKeymap } from "@codemirror/search";
import { useSettingsStore } from "../../stores/settingsStore";
import { markdownSyntaxHighlight } from "./markdownHighlight";
import { createLocalizedSearchPanel, searchPhrases } from "./searchPanel";

type Props = {
  content: string;
  onChange: (value: string) => void;
  onCursorChange: (line: number, column: number) => void;
  onContextMenu?: (event: MouseEvent, view: EditorView) => void;
  editorRef?: React.MutableRefObject<EditorView | null>;
};

export function MarkdownEditor({
  content,
  onChange,
  onCursorChange,
  onContextMenu,
  editorRef,
}: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onCursorRef = useRef(onCursorChange);
  const onContextMenuRef = useRef(onContextMenu);
  const {
    editorFontSize,
    editorLineHeight,
    wordWrap,
    showLineNumbers,
    resolvedTheme,
    language,
  } = useSettingsStore();

  onChangeRef.current = onChange;
  onCursorRef.current = onCursorChange;
  onContextMenuRef.current = onContextMenu;

  const themeExtension = useMemo(
    () =>
      EditorView.theme({
        "&": {
          height: "100%",
          backgroundColor: "var(--panel-bg)",
          color: "var(--text)",
        },
        ".cm-gutters": {
          backgroundColor: "var(--panel-bg)",
          color: "var(--text-muted)",
          border: "none",
        },
        ".cm-activeLine": {
          backgroundColor: "var(--accent-soft)",
        },
      }),
    [],
  );

  const searchExtension = useMemo(
    () =>
      search({
        top: true,
        createPanel: createLocalizedSearchPanel(language),
      }),
    [language],
  );

  const phraseExtension = useMemo(() => EditorState.phrases.of(searchPhrases(language)), [language]);

  useEffect(() => {
    if (!hostRef.current) return;

    const extensions = [
      history(),
      markdown({ base: markdownLanguage }),
      markdownSyntaxHighlight,
      searchExtension,
      phraseExtension,
      highlightActiveLine(),
      keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
      themeExtension,
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          onChangeRef.current(update.state.doc.toString());
        }
        if (update.selectionSet || update.docChanged) {
          const head = update.state.selection.main.head;
          const line = update.state.doc.lineAt(head);
          onCursorRef.current(line.number, head - line.from + 1);
        }
      }),
      EditorView.domEventHandlers({
        keydown: (event) => {
          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
            event.preventDefault();
          }
        },
        contextmenu: (event, view) => {
          event.preventDefault();
          onContextMenuRef.current?.(event, view);
          return true;
        },
      }),
    ];

    if (showLineNumbers) extensions.unshift(lineNumbers());
    if (wordWrap) extensions.push(EditorView.lineWrapping);

    const state = EditorState.create({
      doc: content,
      extensions,
    });

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;
    if (editorRef) editorRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
      if (editorRef) editorRef.current = null;
    };
    // Recreate editor when structural options change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showLineNumbers, wordWrap, resolvedTheme, themeExtension, searchExtension, phraseExtension]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== content) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: content },
      });
    }
  }, [content]);

  useEffect(() => {
    document.documentElement.style.setProperty("--editor-font-size", `${editorFontSize}px`);
    document.documentElement.style.setProperty("--editor-line-height", String(editorLineHeight));
  }, [editorFontSize, editorLineHeight]);

  return <div className="editor-host" ref={hostRef} data-theme={resolvedTheme} />;
}

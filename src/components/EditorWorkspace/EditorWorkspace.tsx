import { useCallback, useEffect, useRef } from "react";
import type { EditorChangeSource, MarkdownEditorAdapter } from "../../editor/adapter/MarkdownEditorAdapter";
import { SourceEditorAdapter } from "../../editor/adapter/SourceEditorAdapter";
import { WysiwymEditorAdapter } from "../../editor/adapter/WysiwymEditorAdapter";
import type { EditorMode, LanguageCode } from "../../services/types";
import { setActiveEditorAdapter } from "../../services/editorCommandService";
import { useEditorUiStore } from "../../stores/editorUiStore";

export type EditorWorkspaceProps = {
  mode: EditorMode;
  content: string;
  filePath: string | null;
  language: LanguageCode;
  showLineNumbers: boolean;
  wordWrap: boolean;
  onChange: (content: string) => void;
  onCursorChange: (line: number, column: number) => void;
  onContextMenu?: (event: MouseEvent) => void;
  adapterRef?: React.MutableRefObject<MarkdownEditorAdapter | null>;
};

function usesWysiwym(mode: EditorMode): boolean {
  return mode === "wysiwym" || mode === "split";
}

function usesSource(mode: EditorMode): boolean {
  return mode === "source";
}

export function EditorWorkspace({
  mode,
  content,
  filePath,
  language,
  showLineNumbers,
  wordWrap,
  onChange,
  onCursorChange,
  onContextMenu,
  adapterRef,
}: EditorWorkspaceProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const adapterInstanceRef = useRef<MarkdownEditorAdapter | null>(null);
  const onChangeRef = useRef(onChange);
  const onCursorRef = useRef(onCursorChange);
  const contentRef = useRef(content);
  const modeRef = useRef(mode);
  const setIsComposing = useEditorUiStore((s) => s.setIsComposing);

  onChangeRef.current = onChange;
  onCursorRef.current = onCursorChange;
  contentRef.current = content;
  modeRef.current = mode;

  const destroyAdapter = useCallback(() => {
    const adapter = adapterInstanceRef.current;
    if (adapter) {
      const md = adapter.getMarkdown();
      if (md !== contentRef.current) {
        onChangeRef.current(md);
      }
      adapter.destroy();
    }
    adapterInstanceRef.current = null;
    setActiveEditorAdapter(null);
    if (adapterRef) adapterRef.current = null;
  }, [adapterRef]);

  const createAdapter = useCallback(async (): Promise<MarkdownEditorAdapter> => {
    if (usesWysiwym(mode)) {
      return new WysiwymEditorAdapter({
        onCompositionChange: setIsComposing,
        documentPath: filePath,
      });
    }
    const source = new SourceEditorAdapter({
      language,
      showLineNumbers,
      wordWrap,
      initialContent: contentRef.current,
    });
    source.setCursorHandler((line, column) => onCursorRef.current(line, column));
    return source;
  }, [filePath, language, mode, setIsComposing, showLineNumbers, wordWrap]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let unsubscribeChange: (() => void) | undefined;
    let unsubscribeSelection: (() => void) | undefined;

    void (async () => {
      destroyAdapter();
      const adapter = await createAdapter();
      if (cancelled) {
        adapter.destroy();
        return;
      }

      await adapter.mount(host);
      if (cancelled) {
        adapter.destroy();
        return;
      }
      await adapter.setMarkdown(contentRef.current, { source: "open", addToHistory: false });

      unsubscribeChange = adapter.onChange((markdown, source: EditorChangeSource) => {
        if (source === "user") onChangeRef.current(markdown);
      });

      unsubscribeSelection = adapter.onSelectionChange(() => {
        const coords =
          adapter.getSourceLineColumnFromSelection?.() ??
          (() => {
            const line = adapter.getSourcePositionFromSelection();
            return line != null ? { line, column: 1 } : null;
          })();
        if (coords) onCursorRef.current(coords.line, coords.column);
        if (
          useEditorUiStore.getState().typewriterMode &&
          !useEditorUiStore.getState().isComposing &&
          adapter.kind === "wysiwym"
        ) {
          requestAnimationFrame(() => {
            const selection = window.getSelection();
            const element = selection?.anchorNode?.parentElement?.closest(
              ".wysiwym-block-active",
            );
            element?.scrollIntoView({ block: "center", behavior: "smooth" });
          });
        }
      });

      adapterInstanceRef.current = adapter;
      setActiveEditorAdapter(adapter);
      if (adapterRef) adapterRef.current = adapter;

    })();

    return () => {
      cancelled = true;
      unsubscribeChange?.();
      unsubscribeSelection?.();
      destroyAdapter();
    };
  }, [
    adapterRef,
    createAdapter,
    destroyAdapter,
    language,
    mode,
    showLineNumbers,
    wordWrap,
  ]);

  useEffect(() => {
    const adapter = adapterInstanceRef.current;
    if (!adapter) return;
    const current = adapter.getMarkdown();
    if (current !== content) {
      void adapter.setMarkdown(content, { source: "external-reload", addToHistory: false });
    }
  }, [content]);

  return (
    <div
      className={`editor-host ${usesWysiwym(mode) ? "wysiwym-host" : "source-host"}`}
      ref={hostRef}
      onContextMenu={(event) => {
        event.preventDefault();
        onContextMenu?.(event.nativeEvent);
      }}
    />
  );
}

export function getEditorPaneKind(mode: EditorMode): "wysiwym" | "source" | "none" {
  if (mode === "preview") return "none";
  if (usesSource(mode)) return "source";
  return "wysiwym";
}

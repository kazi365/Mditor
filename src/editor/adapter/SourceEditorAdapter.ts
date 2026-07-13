import { EditorState } from "@codemirror/state";
import { EditorView, highlightActiveLine, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab, redo, undo, redoDepth, undoDepth } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { search, searchKeymap, openSearchPanel } from "@codemirror/search";
import type { LanguageCode } from "../../services/types";
import { markdownSyntaxHighlight } from "../../components/Editor/markdownHighlight";
import { createLocalizedSearchPanel, searchPhrases } from "../../components/Editor/searchPanel";
import type {
  ActiveBlock,
  EditorChangeSource,
  EditorSelection,
  MarkdownEditorAdapter,
  SetMarkdownOptions,
} from "./MarkdownEditorAdapter";

export type SourceEditorOptions = {
  language: LanguageCode;
  showLineNumbers: boolean;
  wordWrap: boolean;
  initialContent?: string;
};

export class SourceEditorAdapter implements MarkdownEditorAdapter {
  readonly kind = "source" as const;

  private view: EditorView | null = null;
  private options: SourceEditorOptions;
  private changeHandlers = new Set<(markdown: string, source: EditorChangeSource) => void>();
  private selectionHandlers = new Set<(selection: EditorSelection) => void>();
  private suppressEmit = false;

  constructor(options: SourceEditorOptions) {
    this.options = options;
  }

  async mount(container: HTMLElement): Promise<void> {
    const { language, showLineNumbers, wordWrap } = this.options;

    const extensions = [
      history(),
      markdown({ base: markdownLanguage }),
      markdownSyntaxHighlight,
      search({
        top: true,
        createPanel: createLocalizedSearchPanel(language),
      }),
      EditorState.phrases.of(searchPhrases(language)),
      highlightActiveLine(),
      keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
      EditorView.theme({
        "&": { height: "100%", backgroundColor: "var(--panel-bg)", color: "var(--text)" },
        ".cm-gutters": {
          backgroundColor: "var(--panel-bg)",
          color: "var(--text-muted)",
          border: "none",
        },
        ".cm-activeLine": { backgroundColor: "var(--accent-soft)" },
      }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && !this.suppressEmit) {
          this.notifyChange(update.state.doc.toString(), "user");
        }
        if (update.selectionSet || update.docChanged) {
          const head = update.state.selection.main.head;
          const line = update.state.doc.lineAt(head);
          this.notifySelection({
            from: head,
            to: update.state.selection.main.to,
            empty: update.state.selection.main.empty,
          });
          this.notifyCursor(line.number, head - line.from + 1);
        }
      }),
    ];

    if (showLineNumbers) extensions.unshift(lineNumbers());
    if (wordWrap) extensions.push(EditorView.lineWrapping);

    const state = EditorState.create({
      doc: this.options.initialContent ?? "",
      extensions,
    });

    this.view = new EditorView({ state, parent: container });
  }

  private cursorHandler: ((line: number, column: number) => void) | null = null;

  setCursorHandler(handler: (line: number, column: number) => void): void {
    this.cursorHandler = handler;
  }

  destroy(): void {
    this.view?.destroy();
    this.view = null;
  }

  getMarkdown(): string {
    return this.view?.state.doc.toString() ?? "";
  }

  setMarkdown(markdown: string, options: SetMarkdownOptions = {}): void {
    if (!this.view) return;
    const current = this.view.state.doc.toString();
    if (current === markdown) return;
    this.suppressEmit = true;
    try {
      this.view.dispatch({
        changes: { from: 0, to: current.length, insert: markdown },
      });
      this.notifyChange(markdown, options.source ?? "command");
    } finally {
      this.suppressEmit = false;
    }
  }

  flush(): string {
    return this.getMarkdown();
  }

  focus(): void {
    this.view?.focus();
  }

  blur(): void {
    this.view?.dom.blur();
  }

  undo(): boolean {
    if (!this.view) return false;
    return undo(this.view);
  }

  redo(): boolean {
    if (!this.view) return false;
    return redo(this.view);
  }

  canUndo(): boolean {
    return Boolean(this.view && undoDepth(this.view.state) > 0);
  }

  canRedo(): boolean {
    return Boolean(this.view && redoDepth(this.view.state) > 0);
  }

  getSelection(): EditorSelection {
    if (!this.view) return { from: 0, to: 0, empty: true };
    const sel = this.view.state.selection.main;
    return { from: sel.from, to: sel.to, empty: sel.empty };
  }

  setSelection(selection: EditorSelection): void {
    if (!this.view) return;
    this.view.dispatch({
      selection: { anchor: selection.from, head: selection.to },
    });
  }

  getActiveBlock(): ActiveBlock | null {
    if (!this.view) return null;
    const head = this.view.state.selection.main.head;
    const line = this.view.state.doc.lineAt(head);
    const text = line.text;
    const heading = /^(#{1,6})\s/.exec(text);
    if (heading) {
      return {
        type: "heading",
        level: heading[1].length,
        from: line.from,
        to: line.to,
      };
    }
    if (text.startsWith(">")) return { type: "blockquote", from: line.from, to: line.to };
    if (/^[-*+]\s/.test(text)) return { type: "list_item", from: line.from, to: line.to };
    return { type: "paragraph", from: line.from, to: line.to };
  }

  insertText(text: string): void {
    if (!this.view) return;
    const sel = this.view.state.selection.main;
    this.view.dispatch({
      changes: { from: sel.from, to: sel.to, insert: text },
      selection: { anchor: sel.from + text.length },
    });
  }

  replaceSelection(text: string): void {
    this.insertText(text);
  }

  runCommand(commandId: string): boolean {
    switch (commandId) {
      case "edit.bold": {
        const marker = "**";
        const sel = this.getSelection();
        if (!this.view || sel.empty) return false;
        const text = this.view.state.sliceDoc(sel.from, sel.to);
        this.view.dispatch({
          changes: { from: sel.from, to: sel.to, insert: `${marker}${text}${marker}` },
        });
        return true;
      }
      case "edit.italic": {
        const marker = "*";
        const sel = this.getSelection();
        if (!this.view || sel.empty) return false;
        const text = this.view.state.sliceDoc(sel.from, sel.to);
        this.view.dispatch({
          changes: { from: sel.from, to: sel.to, insert: `${marker}${text}${marker}` },
        });
        return true;
      }
      case "edit.find": {
        if (!this.view) return false;
        openSearchPanel(this.view);
        return true;
      }
      default:
        return false;
    }
  }

  scrollToLine(lineNumber: number): void {
    if (!this.view || lineNumber < 1) return;
    const line = this.view.state.doc.line(Math.min(lineNumber, this.view.state.doc.lines));
    this.view.dispatch({
      selection: { anchor: line.from },
      effects: EditorView.scrollIntoView(line.from, { y: "start", yMargin: 64 }),
    });
    this.view.focus();
  }

  scrollToSourcePosition(position: number): void {
    this.scrollToLine(position);
  }

  scrollToOutlineItem(item: {
    level: number;
    text: string;
    line: number;
    offset: number;
    index?: number;
  }): void {
    this.scrollToLine(item.line);
  }

  getSourcePositionFromSelection(): number | null {
    return this.getSourceLineColumnFromSelection()?.line ?? null;
  }

  getSourceLineColumnFromSelection(): { line: number; column: number } | null {
    if (!this.view) return null;
    const head = this.view.state.selection.main.head;
    const line = this.view.state.doc.lineAt(head);
    return { line: line.number, column: head - line.from + 1 };
  }

  isComposing(): boolean {
    return false;
  }

  onChange(callback: (markdown: string, source: EditorChangeSource) => void): () => void {
    this.changeHandlers.add(callback);
    return () => this.changeHandlers.delete(callback);
  }

  onSelectionChange(callback: (selection: EditorSelection) => void): () => void {
    this.selectionHandlers.add(callback);
    return () => this.selectionHandlers.delete(callback);
  }

  getView(): EditorView | null {
    return this.view;
  }

  private notifyChange(markdown: string, source: EditorChangeSource): void {
    for (const handler of this.changeHandlers) handler(markdown, source);
  }

  private notifySelection(selection: EditorSelection): void {
    for (const handler of this.selectionHandlers) handler(selection);
  }

  private notifyCursor(line: number, column: number): void {
    this.cursorHandler?.(line, column);
  }
}

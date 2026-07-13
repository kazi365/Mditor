export type EditorChangeSource =
  | "user"
  | "open"
  | "mode-switch"
  | "external-reload"
  | "restore"
  | "command";

export type EditorSelection = {
  from: number;
  to: number;
  empty: boolean;
};

export type ActiveBlock = {
  type: string;
  level?: number;
  from: number;
  to: number;
};

export type SetMarkdownOptions = {
  preserveSelection?: boolean;
  addToHistory?: boolean;
  source?: EditorChangeSource;
};

export interface MarkdownEditorAdapter {
  readonly kind: "wysiwym" | "source";

  mount(container: HTMLElement): Promise<void>;
  destroy(): void;

  getMarkdown(): string;
  setMarkdown(markdown: string, options?: SetMarkdownOptions): Promise<void> | void;
  flush(): Promise<string> | string;

  focus(): void;
  blur(): void;

  undo(): boolean;
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;

  getSelection(): EditorSelection;
  setSelection(selection: EditorSelection): void;

  getActiveBlock(): ActiveBlock | null;

  insertText(text: string): void;
  replaceSelection(text: string): void;

  runCommand(commandId: string, payload?: unknown): boolean;

  scrollToSourcePosition(position: number): void;
  scrollToLine(line: number): void;
  scrollToOutlineItem?(item: {
    level: number;
    text: string;
    line: number;
    offset: number;
    index?: number;
  }): void;
  getSourcePositionFromSelection(): number | null;
  getSourceLineColumnFromSelection?(): { line: number; column: number } | null;
  isComposing?(): boolean;

  onChange(callback: (markdown: string, source: EditorChangeSource) => void): () => void;
  onSelectionChange(callback: (selection: EditorSelection) => void): () => void;
}

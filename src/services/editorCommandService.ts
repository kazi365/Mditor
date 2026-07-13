import type { MarkdownEditorAdapter } from "../editor/adapter/MarkdownEditorAdapter";

let activeAdapter: MarkdownEditorAdapter | null = null;

export function setActiveEditorAdapter(adapter: MarkdownEditorAdapter | null): void {
  activeAdapter = adapter;
}

export function getActiveEditorAdapter(): MarkdownEditorAdapter | null {
  return activeAdapter;
}

export function runEditorCommand(commandId: string, payload?: unknown): boolean {
  return activeAdapter?.runCommand(commandId, payload) ?? false;
}

export function editorAdapterUndo(): boolean {
  return activeAdapter?.undo() ?? false;
}

export function editorAdapterRedo(): boolean {
  return activeAdapter?.redo() ?? false;
}

export function editorAdapterCanUndo(): boolean {
  return activeAdapter?.canUndo() ?? false;
}

export function editorAdapterCanRedo(): boolean {
  return activeAdapter?.canRedo() ?? false;
}

export function editorAdapterGetMarkdown(): string {
  return activeAdapter?.getMarkdown() ?? "";
}

export function editorAdapterFlush(): string {
  if (!activeAdapter) return "";
  const flushed = activeAdapter.flush();
  if (typeof flushed === "string") return flushed;
  return activeAdapter.getMarkdown();
}

export async function editorAdapterFlushAsync(): Promise<string> {
  if (!activeAdapter) return "";
  if (activeAdapter.isComposing?.()) {
    await waitForCompositionEnd(activeAdapter);
  }
  const flushed = activeAdapter.flush();
  if (flushed instanceof Promise) return flushed;
  return flushed;
}

/** Flush editor markdown into the document store before any save path. */
export async function flushEditorContentToStore(
  updateContent: (content: string) => void,
): Promise<string | null> {
  if (!activeAdapter) return null;
  const markdown = await editorAdapterFlushAsync();
  updateContent(markdown);
  return markdown;
}

function waitForCompositionEnd(
  adapter: MarkdownEditorAdapter,
  timeoutMs = 1500,
): Promise<void> {
  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      if (!adapter.isComposing?.() || Date.now() - started >= timeoutMs) {
        resolve();
        return;
      }
      window.setTimeout(tick, 16);
    };
    tick();
  });
}

export function editorAdapterScrollToLine(line: number): void {
  activeAdapter?.scrollToLine(line);
}

export function editorAdapterScrollToOutlineItem(item: {
  level: number;
  text: string;
  line: number;
  offset: number;
  index?: number;
}): void {
  if (activeAdapter?.scrollToOutlineItem) {
    activeAdapter.scrollToOutlineItem(item);
    return;
  }
  activeAdapter?.scrollToLine(item.line);
}

export function editorAdapterFocus(): void {
  activeAdapter?.focus();
}

export function editorAdapterHasSelection(): boolean {
  const sel = activeAdapter?.getSelection();
  return Boolean(sel && !sel.empty);
}

export function editorAdapterInsertText(text: string): void {
  activeAdapter?.insertText(text);
}

export function editorAdapterReplaceSelection(text: string): void {
  activeAdapter?.replaceSelection(text);
}

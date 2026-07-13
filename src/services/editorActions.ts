import {
  redo as cmRedo,
  redoDepth,
  selectAll as cmSelectAll,
  undo as cmUndo,
  undoDepth,
} from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import { openSearchPanel } from "@codemirror/search";
import { clipboardReadText, clipboardWriteText } from "./clipboardService";
import { AppError } from "./types";

export function editorCanUndo(view: EditorView | null): boolean {
  return Boolean(view && undoDepth(view.state) > 0);
}

export function editorCanRedo(view: EditorView | null): boolean {
  return Boolean(view && redoDepth(view.state) > 0);
}

export function editorUndo(view: EditorView | null): boolean {
  if (!view) return false;
  return cmUndo(view);
}

export function editorRedo(view: EditorView | null): boolean {
  if (!view) return false;
  return cmRedo(view);
}

export function editorHasSelection(view: EditorView | null): boolean {
  if (!view) return false;
  const sel = view.state.selection.main;
  return sel.from !== sel.to;
}

export function editorSelectAll(view: EditorView | null): boolean {
  if (!view) return false;
  return cmSelectAll(view);
}

export async function editorCut(view: EditorView | null): Promise<boolean> {
  if (!view || !editorHasSelection(view)) return false;
  const sel = view.state.selection.main;
  const text = view.state.doc.sliceString(sel.from, sel.to);
  await clipboardWriteText(text);
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert: "" },
    selection: { anchor: sel.from },
  });
  view.focus();
  return true;
}

export async function editorCopy(view: EditorView | null): Promise<boolean> {
  if (!view || !editorHasSelection(view)) return false;
  const sel = view.state.selection.main;
  const text = view.state.doc.sliceString(sel.from, sel.to);
  await clipboardWriteText(text);
  return Boolean(text);
}

export async function editorPaste(view: EditorView | null): Promise<boolean> {
  if (!view) return false;
  try {
    const text = await clipboardReadText();
    const { from, to } = view.state.selection.main;
    view.dispatch({
      changes: { from, to, insert: text },
      selection: { anchor: from + text.length },
    });
    view.focus();
    return true;
  } catch (error) {
    throw error instanceof AppError
      ? error
      : new AppError({
          code: "CLIPBOARD_FAILED",
          message: "Paste failed",
        });
  }
}

export function editorFind(view: EditorView | null): void {
  if (!view) return;
  openSearchPanel(view);
}

export function wrapSelection(
  view: EditorView | null,
  before: string,
  after = before,
): boolean {
  if (!view) return false;
  const sel = view.state.selection.main;
  const selected = view.state.doc.sliceString(sel.from, sel.to) || "text";
  const insert = `${before}${selected}${after}`;
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert },
    selection: {
      anchor: sel.from + before.length,
      head: sel.from + before.length + selected.length,
    },
  });
  view.focus();
  return true;
}

export function insertLink(view: EditorView | null): boolean {
  if (!view) return false;
  const sel = view.state.selection.main;
  const selected = view.state.doc.sliceString(sel.from, sel.to) || "link";
  const insert = `[${selected}](https://)`;
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert },
    selection: {
      anchor: sel.from + selected.length + 3,
      head: sel.from + insert.length - 1,
    },
  });
  view.focus();
  return true;
}

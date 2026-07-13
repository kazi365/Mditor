import type { EditorView } from "@codemirror/view";
import { EditorView as CMEditorView } from "@codemirror/view";

export function scrollEditorToLine(view: EditorView | null, lineNumber: number): void {
  if (!view || lineNumber < 1) return;
  const line = view.state.doc.line(Math.min(lineNumber, view.state.doc.lines));
  view.dispatch({
    selection: { anchor: line.from },
    effects: CMEditorView.scrollIntoView(line.from, { y: "start", yMargin: 64 }),
  });
  view.focus();
}

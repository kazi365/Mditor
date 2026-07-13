import { Plugin } from "@milkdown/prose/state";
import type { EditorView } from "@milkdown/prose/view";

export type SlashMenuContext = {
  open: boolean;
  query?: string;
  from?: number;
  to?: number;
  left?: number;
  top?: number;
};

function emit(context: SlashMenuContext): void {
  window.dispatchEvent(new CustomEvent("mw:slash-menu", { detail: context }));
}

function updateSlashMenu(view: EditorView): void {
  if (view.composing || !view.state.selection.empty) {
    emit({ open: false });
    return;
  }
  const { $from } = view.state.selection;
  if ($from.parent.type.name !== "paragraph") {
    emit({ open: false });
    return;
  }
  const before = $from.parent.textBetween(0, $from.parentOffset, "\n", "\n");
  const match = /^\/([^\s/]*)$/u.exec(before);
  if (!match) {
    emit({ open: false });
    return;
  }
  const coords = view.coordsAtPos($from.pos);
  emit({
    open: true,
    query: match[1],
    from: $from.start(),
    to: $from.pos,
    left: coords.left,
    top: coords.bottom + 6,
  });
}

export function slashCommandPlugin(): Plugin {
  return new Plugin({
    view(view) {
      updateSlashMenu(view);
      return {
        update(nextView, previousState) {
          if (
            nextView.state.doc !== previousState.doc ||
            !nextView.state.selection.eq(previousState.selection)
          ) {
            updateSlashMenu(nextView);
          }
        },
        destroy() {
          emit({ open: false });
        },
      };
    },
  });
}

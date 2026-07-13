import { Plugin } from "@milkdown/prose/state";

function toggleTaskAtPosition(
  view: import("@milkdown/prose/view").EditorView,
  pos: number,
): boolean {
  const $pos = view.state.doc.resolve(Math.min(pos, view.state.doc.content.size));
  for (let depth = $pos.depth; depth > 0; depth--) {
    const node = $pos.node(depth);
    if (node.type.name === "list_item" && typeof node.attrs.checked === "boolean") {
      const nodePos = $pos.before(depth);
      view.dispatch(
        view.state.tr.setNodeMarkup(nodePos, undefined, {
          ...node.attrs,
          checked: !node.attrs.checked,
        }),
      );
      return true;
    }
  }
  return false;
}

export function taskListInteractionPlugin(): Plugin {
  return new Plugin({
    props: {
      handleClick(view, pos, event) {
        const target = event.target as HTMLInputElement | null;
        if (!target?.matches('input[type="checkbox"]')) return false;
        event.preventDefault();
        return toggleTaskAtPosition(view, pos);
      },
      handleKeyDown(view, event) {
        if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
          const changed = toggleTaskAtPosition(view, view.state.selection.from);
          if (changed) event.preventDefault();
          return changed;
        }
        return false;
      },
    },
  });
}

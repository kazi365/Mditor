import { Plugin, TextSelection } from "@milkdown/prose/state";
import { openEditorLink } from "../../services/externalLinkService";

export function linkInteractionPlugin(getDocumentPath: () => string | null): Plugin {
  return new Plugin({
    props: {
      handleClick(view, pos, event) {
        const target = event.target as HTMLElement | null;
        const anchor = target?.closest("a");
        if (!anchor) return false;
        event.preventDefault();
        const href = anchor.getAttribute("href") ?? "";
        if (event.ctrlKey || event.metaKey) {
          void openEditorLink(href, getDocumentPath());
          return true;
        }
        const resolved = view.state.doc.resolve(Math.min(pos, view.state.doc.content.size));
        const tr = view.state.tr.setSelection(TextSelection.near(resolved));
        view.dispatch(tr);
        view.focus();
        return true;
      },
    },
  });
}

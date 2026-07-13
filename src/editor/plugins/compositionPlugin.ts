import { Plugin, PluginKey } from "@milkdown/prose/state";
import type { EditorView } from "@milkdown/prose/view";

export const compositionPluginKey = new PluginKey("mw-composition");

export type CompositionState = {
  composing: boolean;
};

export function compositionPlugin(onChange: (composing: boolean) => void): Plugin {
  return new Plugin({
    key: compositionPluginKey,
    view(view: EditorView) {
      const onStart = () => onChange(true);
      const onEnd = () => onChange(false);
      view.dom.addEventListener("compositionstart", onStart);
      view.dom.addEventListener("compositionend", onEnd);
      return {
        destroy() {
          view.dom.removeEventListener("compositionstart", onStart);
          view.dom.removeEventListener("compositionend", onEnd);
        },
      };
    },
  });
}

import { Plugin, PluginKey, type EditorState, type Selection } from "@milkdown/prose/state";
import { Decoration, DecorationSet } from "@milkdown/prose/view";
import type { Node as ProseNode } from "@milkdown/prose/model";

export const activeBlockPluginKey = new PluginKey("mw-active-block");

type ActiveBlockInfo = {
  from: number;
  to: number;
  node: ProseNode;
  prefix: string | null;
};

function blockMarkerForNode(node: ProseNode, state: EditorState): string | null {
  switch (node.type.name) {
    case "heading":
      return `${"#".repeat(node.attrs.level as number)} `;
    case "code_block":
      return `\`\`\`${String(node.attrs.language ?? "")}`;
    case "hr":
      return "---";
    default:
      break;
  }

  const { $from } = state.selection;
  const prefixes: string[] = [];
  for (let depth = 1; depth <= $from.depth; depth++) {
    const ancestor = $from.node(depth);
    if (ancestor.type.name === "blockquote") prefixes.push("> ");
    if (ancestor.type.name === "list_item") {
      const parent = $from.node(depth - 1);
      if (typeof ancestor.attrs.checked === "boolean") {
        prefixes.push(ancestor.attrs.checked ? "- [x] " : "- [ ] ");
      } else if (parent.type.name === "ordered_list") {
        const index = $from.index(depth - 1);
        const start = Number(parent.attrs.order ?? 1);
        prefixes.push(`${start + index}. `);
      } else {
        prefixes.push("- ");
      }
    }
  }
  return prefixes.length ? prefixes.join("") : null;
}

function findActiveBlock(state: EditorState): ActiveBlockInfo | null {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (
      node.isBlock &&
      node.type.name !== "doc" &&
      node.type.name !== "bullet_list" &&
      node.type.name !== "ordered_list" &&
      node.type.name !== "list_item" &&
      node.type.name !== "blockquote"
    ) {
      const from = $from.before(depth);
      return {
        from,
        to: from + node.nodeSize,
        node,
        prefix: blockMarkerForNode(node, state),
      };
    }
  }
  return null;
}

function selectionCrossesBlocks(selection: Selection): boolean {
  if (selection.empty) return false;
  return selection.$from.parent !== selection.$to.parent;
}

function markDelimiters(mark: ProseNode["marks"][number]): [string, string] | null {
  switch (mark.type.name) {
    case "strong":
      return ["**", "**"];
    case "emphasis":
      return ["*", "*"];
    case "strike_through":
      return ["~~", "~~"];
    case "inlineCode":
      return ["`", "`"];
    case "link": {
      const href = String(mark.attrs.href ?? "");
      const title = mark.attrs.title ? ` "${String(mark.attrs.title)}"` : "";
      return ["[", `](${href}${title})`];
    }
    default:
      return null;
  }
}

function markerWidget(pos: number, text: string, key: string, side: -1 | 1): Decoration {
  return Decoration.widget(
    pos,
    () => {
      const span = document.createElement("span");
      span.className = "wysiwym-markdown-marker";
      span.textContent = text;
      span.setAttribute("contenteditable", "false");
      span.setAttribute("aria-hidden", "true");
      return span;
    },
    { side, key },
  );
}

export function activeBlockPlugin(isComposing: () => boolean = () => false): Plugin {
  return new Plugin({
    key: activeBlockPluginKey,
    state: {
      init: (_, state) => buildDecorations(state),
      apply(tr, old) {
        if (isComposing()) return old.map(tr.mapping, tr.doc);
        if (!tr.docChanged && !tr.selectionSet) return old.map(tr.mapping, tr.doc);
        return buildDecorations({ doc: tr.doc, selection: tr.selection } as EditorState);
      },
    },
    props: {
      decorations(state) {
        return activeBlockPluginKey.getState(state) ?? DecorationSet.empty;
      },
    },
  });
}

function buildDecorations(state: EditorState): DecorationSet {
  const { doc, selection } = state;
  if (selectionCrossesBlocks(selection)) return DecorationSet.empty;
  const active = findActiveBlock(state);
  if (!active) return DecorationSet.empty;

  const decorations: Decoration[] = [
    Decoration.node(active.from, active.to, {
      class: "wysiwym-block-active",
    }),
  ];

  if (active.prefix) {
    decorations.push(markerWidget(active.from + 1, active.prefix, `block-open-${active.from}`, -1));
  }

  if (active.node.type.name === "code_block") {
    decorations.push(markerWidget(active.to - 1, "\n```", `code-close-${active.to}`, 1));
  }

  active.node.descendants((node, relativePos) => {
    const absoluteFrom = active.from + 1 + relativePos;
    if (node.isText && node.text) {
      const delimiters = node.marks
        .map(markDelimiters)
        .filter((value): value is [string, string] => value !== null);
      delimiters.forEach(([open], index) => {
        decorations.push(markerWidget(absoluteFrom, open, `mark-open-${absoluteFrom}-${index}`, -1));
      });
      [...delimiters].reverse().forEach(([, close], index) => {
        decorations.push(
          markerWidget(
            absoluteFrom + node.nodeSize,
            close,
            `mark-close-${absoluteFrom + node.nodeSize}-${index}`,
            1,
          ),
        );
      });
    } else if (node.type.name === "image") {
      const alt = String(node.attrs.alt ?? "");
      const src = String(node.attrs.src ?? "");
      const title = node.attrs.title ? ` "${String(node.attrs.title)}"` : "";
      decorations.push(
        markerWidget(
          absoluteFrom + node.nodeSize,
          ` ![${alt}](${src}${title})`,
          `image-${absoluteFrom}`,
          1,
        ),
      );
    }
    return true;
  });

  return DecorationSet.create(doc, decorations);
}

export function getActiveBlockFromState(state: EditorState): {
  type: string;
  level?: number;
  from: number;
  to: number;
} | null {
  const active = findActiveBlock(state);
  if (!active) return null;
  return {
    type: active.node.type.name,
    level: active.node.attrs.level as number | undefined,
    from: active.from,
    to: active.to,
  };
}

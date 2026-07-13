import { Plugin, PluginKey, type EditorState, type Transaction } from "@milkdown/prose/state";
import { Decoration, DecorationSet, type EditorView } from "@milkdown/prose/view";

export type WysiwymSearchQuery = {
  search: string;
  replace: string;
  caseSensitive: boolean;
  regexp: boolean;
  wholeWord: boolean;
};

export type SearchMatch = {
  from: number;
  to: number;
};

export type WysiwymSearchState = {
  query: WysiwymSearchQuery;
  matches: SearchMatch[];
  current: number;
  error: string | null;
  cjkWholeWordDisabled: boolean;
  decorations: DecorationSet;
};

type SearchMeta =
  | { type: "configure"; query: WysiwymSearchQuery }
  | { type: "next" }
  | { type: "previous" }
  | { type: "close" };

export const wysiwymSearchPluginKey = new PluginKey<WysiwymSearchState>("mw-wysiwym-search");

const EMPTY_QUERY: WysiwymSearchQuery = {
  search: "",
  replace: "",
  caseSensitive: false,
  regexp: false,
  wholeWord: false,
};

const WORD_CHARACTER = /[\p{L}\p{N}_]/u;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasWordBoundary(text: string, from: number, to: number): boolean {
  const before = from > 0 ? text[from - 1] : "";
  const after = to < text.length ? text[to] : "";
  return (!before || !WORD_CHARACTER.test(before)) && (!after || !WORD_CHARACTER.test(after));
}

export function findWysiwymSearchMatches(state: EditorState, query: WysiwymSearchQuery): {
  matches: SearchMatch[];
  error: string | null;
  cjkWholeWordDisabled: boolean;
} {
  if (!query.search) return { matches: [], error: null, cjkWholeWordDisabled: false };

  const cjkWholeWordDisabled = query.wholeWord && CJK.test(query.search);
  const useWholeWord = query.wholeWord && !cjkWholeWordDisabled;
  let expression: RegExp;
  try {
    const source = query.regexp ? query.search : escapeRegExp(query.search);
    expression = new RegExp(source, `${query.caseSensitive ? "" : "i"}gu`);
  } catch (error) {
    return {
      matches: [],
      error: error instanceof Error ? error.message : String(error),
      cjkWholeWordDisabled,
    };
  }

  const matches: SearchMatch[] = [];
  state.doc.descendants((node, pos) => {
    // Deliberately search each ProseMirror text node independently. A query
    // crossing a mark boundary is not matched in v1, which prevents replacing
    // across incompatible marks or block structures.
    if (!node.isText || !node.text) return true;
    expression.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = expression.exec(node.text)) !== null) {
      const value = match[0];
      if (!value) {
        expression.lastIndex += 1;
        continue;
      }
      const from = match.index;
      const to = from + value.length;
      if (!useWholeWord || hasWordBoundary(node.text, from, to)) {
        matches.push({ from: pos + from, to: pos + to });
      }
    }
    return true;
  });

  return { matches, error: null, cjkWholeWordDisabled };
}

function buildDecorations(
  doc: EditorState["doc"],
  matches: SearchMatch[],
  current: number,
): DecorationSet {
  return DecorationSet.create(
    doc,
    matches.map((match, index) =>
      Decoration.inline(match.from, match.to, {
        class: index === current ? "wysiwym-search-match-current" : "wysiwym-search-match",
      }),
    ),
  );
}

function createState(
  state: EditorState,
  query: WysiwymSearchQuery,
  preferredCurrent = 0,
): WysiwymSearchState {
  const result = findWysiwymSearchMatches(state, query);
  const current =
    result.matches.length === 0
      ? -1
      : Math.min(Math.max(preferredCurrent, 0), result.matches.length - 1);
  return {
    query,
    matches: result.matches,
    current,
    error: result.error,
    cjkWholeWordDisabled: result.cjkWholeWordDisabled,
    decorations: buildDecorations(state.doc, result.matches, current),
  };
}

function moveCurrent(
  value: WysiwymSearchState,
  state: EditorState,
  direction: 1 | -1,
): WysiwymSearchState {
  if (!value.matches.length) return value;
  const current = (value.current + direction + value.matches.length) % value.matches.length;
  return {
    ...value,
    current,
    decorations: buildDecorations(state.doc, value.matches, current),
  };
}

function emitStatus(value: WysiwymSearchState): void {
  window.dispatchEvent(
    new CustomEvent("mw:wysiwym-search-status", {
      detail: {
        count: value.matches.length,
        current: value.current >= 0 ? value.current + 1 : 0,
        error: value.error,
        cjkWholeWordDisabled: value.cjkWholeWordDisabled,
      },
    }),
  );
}

export function wysiwymSearchPlugin(): Plugin<WysiwymSearchState> {
  return new Plugin<WysiwymSearchState>({
    key: wysiwymSearchPluginKey,
    state: {
      init: (_, state) => createState(state, EMPTY_QUERY),
      apply(tr, value, _oldState, newState) {
        const meta = tr.getMeta(wysiwymSearchPluginKey) as SearchMeta | undefined;
        if (meta?.type === "close") return createState(newState, EMPTY_QUERY);
        if (meta?.type === "configure") return createState(newState, meta.query, value.current);
        if (meta?.type === "next") return moveCurrent(value, newState, 1);
        if (meta?.type === "previous") return moveCurrent(value, newState, -1);
        if (tr.docChanged) return createState(newState, value.query, value.current);
        return value;
      },
    },
    props: {
      decorations(state) {
        return wysiwymSearchPluginKey.getState(state)?.decorations ?? DecorationSet.empty;
      },
    },
    view(view) {
      const initial = wysiwymSearchPluginKey.getState(view.state);
      if (initial) emitStatus(initial);
      return {
        update(nextView, prevState) {
          const previous = wysiwymSearchPluginKey.getState(prevState);
          const next = wysiwymSearchPluginKey.getState(nextView.state);
          if (next && next !== previous) {
            emitStatus(next);
            scrollCurrentIntoView(nextView, next);
          }
        },
      };
    },
  });
}

function dispatchMeta(view: EditorView, meta: SearchMeta): boolean {
  view.dispatch(view.state.tr.setMeta(wysiwymSearchPluginKey, meta));
  return true;
}

function scrollCurrentIntoView(view: EditorView, value: WysiwymSearchState): void {
  const match = value.matches[value.current];
  if (!match) return;
  const coords = view.coordsAtPos(match.from);
  if (!coords) return;
  view.dom.ownerDocument.defaultView?.requestAnimationFrame(() => {
    const element = view.domAtPos(match.from).node;
    const target = element.nodeType === Node.TEXT_NODE ? element.parentElement : (element as Element);
    target?.scrollIntoView({ block: "center", behavior: "smooth" });
  });
}

export function configureWysiwymSearch(view: EditorView, query: WysiwymSearchQuery): boolean {
  return dispatchMeta(view, { type: "configure", query });
}

export function nextWysiwymSearchMatch(view: EditorView): boolean {
  return dispatchMeta(view, { type: "next" });
}

export function previousWysiwymSearchMatch(view: EditorView): boolean {
  return dispatchMeta(view, { type: "previous" });
}

export function closeWysiwymSearch(view: EditorView): boolean {
  return dispatchMeta(view, { type: "close" });
}

export function replaceCurrentWysiwymSearchMatch(view: EditorView): boolean {
  const value = wysiwymSearchPluginKey.getState(view.state);
  const match = value?.matches[value.current];
  if (!value || !match) return false;
  const tr = view.state.tr.insertText(value.query.replace, match.from, match.to);
  view.dispatch(tr);
  return true;
}

export function replaceAllWysiwymSearchMatches(view: EditorView): boolean {
  const value = wysiwymSearchPluginKey.getState(view.state);
  if (!value?.matches.length) return false;
  let tr: Transaction = view.state.tr;
  for (const match of [...value.matches].reverse()) {
    tr = tr.insertText(value.query.replace, match.from, match.to);
  }
  view.dispatch(tr);
  return true;
}

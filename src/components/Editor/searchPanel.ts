import type { Panel } from "@codemirror/view";
import { EditorView } from "@codemirror/view";
import {
  SearchQuery,
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  replaceAll,
  replaceNext,
  selectMatches,
  setSearchQuery,
} from "@codemirror/search";
import type { LanguageCode } from "../../services/types";
import { t } from "../../i18n";

function elt<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> | null,
  children?: Array<HTMLElement | string>,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (key === "onclick") {
        node.addEventListener("click", value as EventListener);
      } else if (key === "onchange") {
        node.addEventListener("change", value as EventListener);
      } else if (key === "onkeyup") {
        node.addEventListener("keyup", value as EventListener);
      } else if (key === "onkeydown") {
        node.addEventListener("keydown", value as EventListener);
      } else if (key === "checked" && typeof value === "boolean") {
        (node as HTMLInputElement).checked = value;
      } else if (value !== undefined) {
        node.setAttribute(key, String(value));
      }
    }
  }
  if (children) {
    for (const child of children) {
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    }
  }
  return node;
}

class LocalizedSearchPanel implements Panel {
  private view: EditorView;
  private query: SearchQuery;
  private searchField: HTMLInputElement;
  private replaceField: HTMLInputElement;
  private caseField: HTMLInputElement;
  private reField: HTMLInputElement;
  private wordField: HTMLInputElement;
  dom: HTMLElement;

  constructor(view: EditorView, language: LanguageCode) {
    this.view = view;
    this.query = getSearchQuery(view.state);
    this.commit = this.commit.bind(this);

    this.searchField = elt("input", {
      value: this.query.search,
      placeholder: t(language, "searchFind"),
      "aria-label": t(language, "searchFind"),
      class: "cm-textfield cm-search-field",
      name: "search",
      form: "",
      "main-field": "true",
      onchange: this.commit,
      onkeyup: this.commit,
    }) as HTMLInputElement;

    this.replaceField = elt("input", {
      value: this.query.replace,
      placeholder: t(language, "searchReplace"),
      "aria-label": t(language, "searchReplace"),
      class: "cm-textfield cm-search-field",
      name: "replace",
      form: "",
      onchange: this.commit,
      onkeyup: this.commit,
    }) as HTMLInputElement;

    this.caseField = elt("input", {
      type: "checkbox",
      name: "case",
      form: "",
      checked: this.query.caseSensitive,
      onchange: this.commit,
    }) as HTMLInputElement;

    this.reField = elt("input", {
      type: "checkbox",
      name: "re",
      form: "",
      checked: this.query.regexp,
      onchange: this.commit,
    }) as HTMLInputElement;

    this.wordField = elt("input", {
      type: "checkbox",
      name: "word",
      form: "",
      checked: this.query.wholeWord,
      onchange: this.commit,
    }) as HTMLInputElement;

    const button = (name: string, onclick: () => void, label: string) =>
      elt("button", { class: "cm-button cm-search-btn", name, onclick, type: "button" }, [label]);

    const options = elt("div", { class: "cm-search-options" }, [
      elt("label", { class: "cm-search-option" }, [this.caseField, t(language, "searchMatchCase")]),
      elt("label", { class: "cm-search-option" }, [this.reField, t(language, "searchRegexp")]),
      elt("label", { class: "cm-search-option" }, [this.wordField, t(language, "searchWholeWord")]),
    ]);

    const actions = elt("div", { class: "cm-search-actions" }, [
      button("prev", () => findPrevious(view), t(language, "searchPrevious")),
      button("next", () => findNext(view), t(language, "searchNext")),
      button("select", () => selectMatches(view), t(language, "searchAll")),
      ...(view.state.readOnly
        ? []
        : [
            button("replace", () => replaceNext(view), t(language, "searchReplaceBtn")),
            button("replaceAll", () => replaceAll(view), t(language, "searchReplaceAll")),
          ]),
      elt(
        "button",
        {
          class: "cm-button cm-search-close",
          name: "close",
          onclick: () => closeSearchPanel(view),
          "aria-label": t(language, "searchClose"),
          type: "button",
        },
        ["×"],
      ),
    ]);

    const row = elt("div", { class: "cm-search-row" }, [
      this.searchField,
      ...(view.state.readOnly ? [] : [this.replaceField]),
      actions,
    ]);

    this.dom = elt("div", { class: "cm-search cm-search-localized", onkeydown: (e: KeyboardEvent) => this.keydown(e) }, [
      row,
      options,
    ]);
  }

  commit() {
    const query = new SearchQuery({
      search: this.searchField.value,
      caseSensitive: this.caseField.checked,
      regexp: this.reField.checked,
      wholeWord: this.wordField.checked,
      replace: this.replaceField.value,
    });
    if (!query.eq(this.query)) {
      this.query = query;
      this.view.dispatch({ effects: setSearchQuery.of(query) });
    }
  }

  keydown(e: KeyboardEvent) {
    if (e.key === "Enter" && e.target === this.searchField) {
      e.preventDefault();
      (e.shiftKey ? findPrevious : findNext)(this.view);
    } else if (e.key === "Enter" && e.target === this.replaceField) {
      e.preventDefault();
      replaceNext(this.view);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeSearchPanel(this.view);
    }
  }

  update(update: import("@codemirror/view").ViewUpdate) {
    for (const tr of update.transactions) {
      for (const effect of tr.effects) {
        if (effect.is(setSearchQuery) && !effect.value.eq(this.query)) {
          this.setQuery(effect.value);
        }
      }
    }
  }

  setQuery(query: SearchQuery) {
    this.query = query;
    this.searchField.value = query.search;
    this.replaceField.value = query.replace;
    this.caseField.checked = query.caseSensitive;
    this.reField.checked = query.regexp;
    this.wordField.checked = query.wholeWord;
  }

  mount() {
    this.searchField.select();
  }

  get pos() {
    return 80;
  }

  get top() {
    return true;
  }
}

export function createLocalizedSearchPanel(language: LanguageCode) {
  return (view: EditorView) => new LocalizedSearchPanel(view, language);
}

export function searchPhrases(language: LanguageCode): Record<string, string> {
  if (language === "zh-CN") {
    return {
      Find: "查找",
      Replace: "替换",
      next: "下一个",
      previous: "上一个",
      all: "全部",
      "match case": "区分大小写",
      regexp: "正则",
      "by word": "全词匹配",
      replace: "替换",
      "replace all": "全部替换",
      close: "关闭",
      "replaced $ matches": "已替换 $ 处",
      "replaced match on line $": "已替换第 $ 行的匹配项",
      "on line": "第",
      "Go to line": "跳转到行",
    };
  }
  return {
    Find: "Find",
    Replace: "Replace",
    next: "Next",
    previous: "Previous",
    all: "All",
    "match case": "Match case",
    regexp: "Regexp",
    "by word": "By word",
    replace: "Replace",
    "replace all": "Replace all",
    close: "Close",
    "replaced $ matches": "Replaced $ matches",
    "replaced match on line $": "Replaced match on line $",
    "on line": "on line",
    "Go to line": "Go to line",
  };
}

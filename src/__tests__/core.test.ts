import { describe, expect, it } from "vitest";
import { EditorState } from "@codemirror/state";
import { SearchQuery, SearchCursor } from "@codemirror/search";
import { isDocumentDirty } from "../stores/documentStore";
import {
  computeTextStats,
  extractOutline,
  inlineTokensToPlainText,
  renderMarkdown,
} from "../services/markdownService";
import { ensureMarkdownExtension } from "../services/tauriFileService";
import { defaultSettings } from "../services/defaults";
import { t } from "../i18n";

describe("document dirty state", () => {
  it("is clean when content matches last saved", () => {
    expect(isDocumentDirty("abc", "abc")).toBe(false);
  });

  it("is dirty when content differs", () => {
    expect(isDocumentDirty("abc", "ab")).toBe(true);
  });
});

describe("markdown service", () => {
  it("sanitizes script tags", () => {
    const html = renderMarkdown('Hello <script>alert(1)</script>');
    expect(html).not.toContain("<script");
  });

  it("renders headings and task lists", () => {
    const html = renderMarkdown("# Title\n\n- [x] done\n");
    expect(html).toContain("<h1");
    expect(html).toContain("checkbox");
  });

  it("renders inline formatting inside headings", () => {
    const html = renderMarkdown(
      "# 标题中的 **粗体** 和 [链接](https://example.com)\n",
    );
    expect(html).toContain("<strong>粗体</strong>");
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain("链接");
  });

  it("computes text stats", () => {
    expect(computeTextStats("你好 world")).toEqual({ characters: 8, words: 3 });
  });

  it("extracts plain-text outline from simple headings", () => {
    const outline = extractOutline("# A\n\n## B\n");
    expect(outline).toEqual([
      { level: 1, text: "A", line: 1, offset: 0 },
      { level: 2, text: "B", line: 3, offset: 5 },
    ]);
  });

  it("extracts plain-text outline with inline syntax", () => {
    const outline = extractOutline(
      [
        "# 普通标题",
        "",
        "# 标题中的 *斜体*",
        "",
        "# 标题中的 **粗体**",
        "",
        "# 标题中的 ~~删除线~~",
        "",
        "# 标题中的 `代码`",
        "",
        "# 标题中的 [链接文字](https://example.com)",
        "",
        "## 中文*italic*英文",
        "",
        "## 中文 **strong** 英文",
      ].join("\n"),
    );

    expect(outline.map((item) => item.text)).toEqual([
      "普通标题",
      "标题中的 斜体",
      "标题中的 粗体",
      "标题中的 删除线",
      "标题中的 代码",
      "标题中的 链接文字",
      "中文italic英文",
      "中文 strong 英文",
    ]);
  });

  it("strips markdown from link titles in outline", () => {
    const outline = extractOutline("## See [docs](https://example.com) now");
    expect(outline[0]?.text).toBe("See docs now");
  });
});

describe("inline plain text", () => {
  it("converts nested inline tokens to plain text", () => {
    const text = inlineTokensToPlainText([
      { type: "text", raw: "A ", text: "A " },
      {
        type: "strong",
        raw: "**B**",
        text: "B",
        tokens: [{ type: "text", raw: "B", text: "B" }],
      },
      { type: "text", raw: " C", text: " C" },
    ] as never);
    expect(text).toBe("A B C");
  });
});

describe("search query", () => {
  function findMatches(content: string, config: ConstructorParameters<typeof SearchQuery>[0]) {
    const state = EditorState.create({ doc: content });
    const query = new SearchQuery(config);
    const cursor = query.getCursor(state) as SearchCursor;
    const matches = [];
    while (true) {
      cursor.next();
      if (cursor.done) break;
      matches.push(cursor.value);
    }
    return matches;
  }

  it("matches Chinese text case-insensitively by default", () => {
    const matches = findMatches("Hello 你好 world", { search: "你好" });
    expect(matches).toEqual([{ from: 6, to: 8, precise: true }]);
  });

  it("respects case sensitivity", () => {
    const matches = findMatches("hello Hello", { search: "Hello", caseSensitive: true });
    expect(matches).toEqual([{ from: 6, to: 11, precise: true }]);
  });

  it("supports whole-word matching for English", () => {
    const matches = findMatches("category cat scatter", { search: "cat", wholeWord: true });
    expect(matches).toEqual([{ from: 9, to: 12, precise: true }]);
  });
});

describe("file helpers", () => {
  it("ensures markdown extension", () => {
    expect(ensureMarkdownExtension("note")).toBe("note.md");
    expect(ensureMarkdownExtension("note.md")).toBe("note.md");
  });
});

describe("settings defaults", () => {
  it("has safe defaults", () => {
    expect(defaultSettings.theme).toBe("system");
    expect(defaultSettings.editorMode).toBe("wysiwym");
    expect(defaultSettings.recentFilesLimit).toBe(20);
  });
});

describe("i18n", () => {
  it("returns zh and en strings", () => {
    expect(t("zh-CN", "save")).toBe("保存");
    expect(t("en", "save")).toBe("Save");
  });

  it("returns localized search strings", () => {
    expect(t("zh-CN", "searchFind")).toBe("查找");
    expect(t("en", "searchFind")).toBe("Find");
  });
});

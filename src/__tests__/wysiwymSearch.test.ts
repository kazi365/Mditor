import { describe, expect, it } from "vitest";
import { Editor, defaultValueCtx, editorViewCtx, rootCtx } from "@milkdown/kit/core";
import { commonmark } from "@milkdown/kit/preset/commonmark";
import { gfm } from "@milkdown/kit/preset/gfm";
import {
  findWysiwymSearchMatches,
  type WysiwymSearchQuery,
} from "../editor/plugins/searchPlugin";

async function searchMarkdown(markdown: string, query: Partial<WysiwymSearchQuery>) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const editor = await Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, container);
      ctx.set(defaultValueCtx, markdown);
    })
    .use(commonmark)
    .use(gfm)
    .create();
  const result = editor.action((ctx) =>
    findWysiwymSearchMatches(ctx.get(editorViewCtx).state, {
      search: "",
      replace: "",
      caseSensitive: false,
      regexp: false,
      wholeWord: false,
      ...query,
    }),
  );
  await editor.destroy();
  container.remove();
  return result;
}

describe("WYSIWYM search", () => {
  it("finds Chinese and emoji in individual text nodes", async () => {
    const result = await searchMarkdown("你好，世界 🌍", { search: "世界 🌍" });
    expect(result.matches).toHaveLength(1);
  });

  it("does not match across mark boundaries", async () => {
    const result = await searchMarkdown("普通 **粗体** 内容", { search: "普通 粗体" });
    expect(result.matches).toHaveLength(0);
    const marked = await searchMarkdown("普通 **粗体** 内容", { search: "粗体" });
    expect(marked.matches).toHaveLength(1);
  });

  it("disables whole-word filtering for CJK queries", async () => {
    const result = await searchMarkdown("中文中文", { search: "中文", wholeWord: true });
    expect(result.cjkWholeWordDisabled).toBe(true);
    expect(result.matches).toHaveLength(2);
  });

  it("reports invalid regular expressions", async () => {
    const result = await searchMarkdown("abc", { search: "(", regexp: true });
    expect(result.error).not.toBeNull();
    expect(result.matches).toHaveLength(0);
  });
});

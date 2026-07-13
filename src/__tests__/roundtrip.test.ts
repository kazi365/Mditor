import { describe, expect, it } from "vitest";
import { Editor, defaultValueCtx, rootCtx } from "@milkdown/kit/core";
import { commonmark } from "@milkdown/kit/preset/commonmark";
import { gfm } from "@milkdown/kit/preset/gfm";
import { history } from "@milkdown/kit/plugin/history";
import { listener } from "@milkdown/kit/plugin/listener";
import { getMarkdown, replaceAll } from "@milkdown/kit/utils";
import { markdownEquivalent } from "../editor/parser/normalizeMarkdown";

const ROUND_TRIP_FIXTURE = `# 标题

普通段落，包含 **粗体**、*斜体*、~~删除线~~、\`代码\`。

[链接](https://example.com "链接标题")

- 项目 1
  - 嵌套项目
- [ ] 未完成
- [x] 已完成

> 引用第一段
>
> 引用第二段

\`\`\`rust
fn main() {
    println!("你好");
}
\`\`\`
`;

async function roundTrip(markdown: string): Promise<string> {
  const container = document.createElement("div");
  document.body.appendChild(container);

  const editor = await Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, container);
      ctx.set(defaultValueCtx, markdown);
    })
    .use(commonmark)
    .use(gfm)
    .use(listener)
    .use(history)
    .create();

  const first = editor.action(getMarkdown());
  editor.action(replaceAll(markdown));
  const second = editor.action(getMarkdown());
  await editor.destroy();
  container.remove();
  return second || first;
}

describe("markdown round-trip", () => {
  it("preserves core semantics through Milkdown parser and serializer", async () => {
    const output = await roundTrip(ROUND_TRIP_FIXTURE);
    expect(output).toContain("# 标题");
    expect(output).toContain("**粗体**");
    expect(output).toContain("*斜体*");
    expect(output).toContain("~~删除线~~");
    expect(output).toContain("`代码`");
    expect(output).toContain("https://example.com");
    expect(output).toContain("链接标题");
    expect(output).toContain("未完成");
    expect(output).toContain("已完成");
    expect(output).toContain("引用第一段");
    expect(output).toContain("```rust");
    expect(output).toContain('println!("你好");');
  });

  it("normalizes whitespace without losing meaning", async () => {
    const input = "# A\n\n\n\n## B  \n";
    const output = await roundTrip(input);
    expect(markdownEquivalent(output, "# A\n\n## B")).toBe(true);
  });
});

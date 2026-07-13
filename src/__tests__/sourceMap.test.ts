import { Schema } from "@milkdown/prose/model";
import { describe, expect, it } from "vitest";
import {
  buildBlockSourceMap,
  estimateLineColumnAtPos,
  findHeadingPosition,
} from "../editor/parser/sourceMap";

const nodes = {
  doc: { content: "block+" },
  paragraph: { content: "inline*", group: "block" },
  heading: {
    content: "inline*",
    group: "block",
    attrs: { level: { default: 1 } },
  },
  code_block: { content: "text*", marks: "", group: "block", code: true },
  text: { group: "inline" },
};

const schema = new Schema({ nodes });

function docFrom(...blocks: Array<ReturnType<typeof schema.node>>) {
  return schema.node("doc", null, blocks);
}

describe("sourceMap heading navigation", () => {
  it("finds heading by level and text after a multi-line code block", () => {
    const doc = docFrom(
      schema.node("heading", { level: 1 }, schema.text("Intro")),
      schema.node("code_block", null, schema.text("line1\nline2\nline3\nline4")),
      schema.node("heading", { level: 2 }, schema.text("Target")),
    );

    const pos = findHeadingPosition(doc, { level: 2, text: "Target" });
    expect(pos).not.toBeNull();

    const map = buildBlockSourceMap(doc);
    const target = map.find((entry) => entry.text === "Target");
    expect(target).toBeTruthy();
    expect(pos).toBe(target!.blockFrom + 1);

    // Must not treat the code block as a single “line 2” jump target for H2.
    const intro = map.find((entry) => entry.text === "Intro");
    expect(target!.line).toBeGreaterThan((intro?.line ?? 0) + 1);
  });

  it("estimates column inside a paragraph", () => {
    const doc = docFrom(schema.node("paragraph", null, schema.text("你好世界")));
    const coords = estimateLineColumnAtPos(doc, 3);
    expect(coords.line).toBe(1);
    expect(coords.column).toBeGreaterThan(1);
  });
});

import type { Node as ProseNode } from "@milkdown/prose/model";

export type SourceMapEntry = {
  blockFrom: number;
  blockTo: number;
  type: string;
  level?: number;
  text: string;
  /** Approximate 1-based markdown source line for this block start. */
  line: number;
};

function nodePlainText(node: ProseNode): string {
  return node.textContent.replace(/\s+/g, " ").trim();
}

function estimatedBlockLineCount(node: ProseNode): number {
  const text = node.textContent;
  const innerLines = Math.max(1, text.split("\n").length);
  switch (node.type.name) {
    case "code_block":
      return innerLines + 2; // opening/closing fences
    case "heading":
    case "paragraph":
    case "hr":
      return innerLines;
    case "blockquote":
    case "bullet_list":
    case "ordered_list":
    case "task_list":
      return Math.max(1, innerLines);
    default:
      return innerLines;
  }
}

/** Build a map of leaf textblocks / notable blocks with approximate source lines. */
export function buildBlockSourceMap(doc: ProseNode): SourceMapEntry[] {
  const entries: SourceMapEntry[] = [];
  let nextLine = 1;

  doc.forEach((node, offset) => {
    if (node.isTextblock || node.type.name === "hr" || node.type.name === "image") {
      entries.push({
        blockFrom: offset,
        blockTo: offset + node.nodeSize,
        type: node.type.name,
        level: node.type.name === "heading" ? Number(node.attrs.level ?? 1) : undefined,
        text: nodePlainText(node),
        line: nextLine,
      });
      nextLine += estimatedBlockLineCount(node) + 1; // blank line between blocks
      return;
    }

    // Nested containers: walk immediate textblocks with shared line counter.
    node.descendants((child, childPos) => {
      if (!child.isTextblock && child.type.name !== "hr") return true;
      const absolute = offset + 1 + childPos;
      entries.push({
        blockFrom: absolute,
        blockTo: absolute + child.nodeSize,
        type: child.type.name,
        level: child.type.name === "heading" ? Number(child.attrs.level ?? 1) : undefined,
        text: nodePlainText(child),
        line: nextLine,
      });
      nextLine += estimatedBlockLineCount(child) + 1;
      return false;
    });
  });

  return entries;
}

export function lineToBlockPosition(map: SourceMapEntry[], line: number): number | null {
  if (!map.length || line < 1) return null;
  let best = map[0];
  for (const entry of map) {
    if (entry.line <= line) best = entry;
    else break;
  }
  return best.blockFrom + 1;
}

export function buildHeadingSourceMap(doc: ProseNode): SourceMapEntry[] {
  return buildBlockSourceMap(doc).filter((entry) => entry.type === "heading");
}

export function findHeadingPosition(
  doc: ProseNode,
  target: { level?: number; text: string; index?: number },
): number | null {
  const headings = buildHeadingSourceMap(doc);
  if (!headings.length) return null;

  const normalized = target.text.replace(/\s+/g, " ").trim();
  const matches = headings.filter((entry) => {
    if (target.level != null && entry.level !== target.level) return false;
    return entry.text === normalized;
  });

  if (matches.length) {
    const chosen =
      target.index != null && target.index >= 0 && target.index < matches.length
        ? matches[target.index]
        : matches[0];
    return chosen.blockFrom + 1;
  }

  if (target.index != null && target.index >= 0 && target.index < headings.length) {
    return headings[target.index].blockFrom + 1;
  }

  return null;
}

export function estimateLineColumnAtPos(
  doc: ProseNode,
  pos: number,
): { line: number; column: number } {
  const map = buildBlockSourceMap(doc);
  const entry = map.find((item) => pos >= item.blockFrom && pos <= item.blockTo);
  if (!entry) {
    const last = map[map.length - 1];
    return { line: last?.line ?? 1, column: 1 };
  }

  const blockText = doc.textBetween(
    entry.blockFrom + 1,
    Math.min(pos, Math.max(entry.blockFrom + 1, entry.blockTo - 1)),
    "\n",
    "\n",
  );
  const lines = blockText.split("\n");
  return {
    line: Math.max(1, entry.line + lines.length - 1),
    column: Math.max(1, (lines[lines.length - 1]?.length ?? 0) + 1),
  };
}

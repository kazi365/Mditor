import type { Token, Tokens } from "marked";
import { inlineTokensToPlainText } from "./plainText";
import { findTokenOffset, offsetToLine } from "./positions";
import type { OutlineItem } from "./types";

export function extractHeadingsFromTokens(content: string, tokens: Token[]): OutlineItem[] {
  const items: OutlineItem[] = [];
  let searchFrom = 0;

  for (const token of tokens) {
    if (token.type !== "heading") continue;
    const heading = token as Tokens.Heading;
    const offset = findTokenOffset(content, heading.raw, searchFrom);
    searchFrom = offset + heading.raw.length;
    items.push({
      level: heading.depth,
      text: inlineTokensToPlainText(heading.tokens).trim() || heading.text.trim(),
      line: offsetToLine(content, offset),
      offset,
    });
  }

  return items;
}

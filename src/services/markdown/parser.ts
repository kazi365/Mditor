import { marked } from "marked";
import DOMPurify from "dompurify";
import type { Token } from "marked";
import { extractHeadingsFromTokens } from "./outline";
import { inlineTokensToPlainText } from "./plainText";
import type { ParsedMarkdown, TextStats } from "./types";

marked.setOptions({
  gfm: true,
  breaks: false,
});

let cache: { content: string; parsed: ParsedMarkdown } | null = null;

export function parseMarkdown(content: string): ParsedMarkdown {
  if (cache?.content === content) {
    return cache.parsed;
  }

  const tokens = marked.lexer(content, { gfm: true }) as Token[];
  const parsed: ParsedMarkdown = {
    tokens,
    headings: extractHeadingsFromTokens(content, tokens),
  };
  cache = { content, parsed };
  return parsed;
}

export function renderMarkdown(content: string): string {
  parseMarkdown(content);
  const raw = marked.parse(content, { async: false, gfm: true }) as string;
  return DOMPurify.sanitize(raw, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["script", "iframe", "object", "embed", "form"],
    FORBID_ATTR: ["onerror", "onclick", "onload", "onmouseover", "style"],
    ALLOW_DATA_ATTR: false,
  });
}

export function extractOutline(content: string) {
  return parseMarkdown(content).headings;
}

export function computeTextStats(content: string): TextStats {
  const characters = [...content].length;
  const trimmed = content.trim();
  if (!trimmed) {
    return { characters, words: 0 };
  }

  const plain = plainTextFromMarkdown(content);
  const cjk = plain.match(/[\u4e00-\u9fff]/g)?.length ?? 0;
  const latin = plain
    .replace(/[\u4e00-\u9fff]/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
  return { characters, words: cjk + latin };
}

function plainTextFromMarkdown(content: string): string {
  const { tokens } = parseMarkdown(content);
  return tokens
    .map((token) => {
      if (token.type === "heading" || token.type === "paragraph") {
        return inlineTokensToPlainText(token.tokens);
      }
      if ("text" in token && typeof token.text === "string") {
        return token.text;
      }
      return "";
    })
    .join("\n")
    .trim();
}

export function clearMarkdownCache(): void {
  cache = null;
}

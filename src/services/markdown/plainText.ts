import type { Token } from "marked";

export function inlineTokensToPlainText(tokens: Token[] | undefined): string {
  if (!tokens?.length) return "";
  return tokens.map(tokenToPlainText).join("");
}

function tokenToPlainText(token: Token): string {
  switch (token.type) {
    case "text":
      return token.text;
    case "escape":
      return token.text;
    case "codespan":
      return token.text;
    case "strong":
    case "em":
    case "del":
      return inlineTokensToPlainText(token.tokens) || token.text;
    case "link":
    case "image":
      return inlineTokensToPlainText(token.tokens) || token.text;
    case "br":
      return " ";
    default:
      if ("text" in token && typeof token.text === "string") {
        return token.text;
      }
      if ("tokens" in token && Array.isArray(token.tokens)) {
        return inlineTokensToPlainText(token.tokens);
      }
      return "";
  }
}

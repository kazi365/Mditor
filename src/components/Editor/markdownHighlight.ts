import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";

export const markdownSyntaxHighlight = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.heading1, fontWeight: "700", color: "var(--md-h1)" },
    { tag: tags.heading2, fontWeight: "700", color: "var(--md-h2)" },
    { tag: tags.heading3, fontWeight: "600", color: "var(--md-h3)" },
    { tag: tags.heading4, fontWeight: "600", color: "var(--md-h4)" },
    { tag: tags.heading5, fontWeight: "600", color: "var(--md-h5)" },
    { tag: tags.heading6, fontWeight: "600", color: "var(--md-h6)" },
    { tag: tags.strong, fontWeight: "700", color: "var(--md-strong)" },
    { tag: tags.emphasis, fontStyle: "italic", color: "var(--md-emphasis)" },
    { tag: tags.strikethrough, textDecoration: "line-through", color: "var(--md-strike)" },
    { tag: tags.link, color: "var(--md-link)" },
    { tag: tags.labelName, color: "var(--md-link)" },
    { tag: tags.url, color: "var(--md-url)", fontSize: "0.92em" },
    { tag: tags.string, color: "var(--md-url-muted)" },
    { tag: tags.monospace, fontFamily: "var(--font-mono)", backgroundColor: "var(--code-bg)", borderRadius: "3px" },
    { tag: tags.processingInstruction, color: "var(--md-mark)", opacity: 0.55 },
    { tag: tags.content, color: "var(--text)" },
  ]),
);

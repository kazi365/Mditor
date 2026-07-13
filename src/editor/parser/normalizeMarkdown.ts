/**
 * Normalize markdown for stable round-trip comparison in tests.
 * Production serializer may apply the same rules.
 */
export function normalizeMarkdown(markdown: string): string {
  return markdown
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function markdownEquivalent(a: string, b: string): boolean {
  return normalizeMarkdown(a) === normalizeMarkdown(b);
}

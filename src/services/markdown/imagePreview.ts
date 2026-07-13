/** Image hrefs that the webview can load without Tauri asset bridging. */
export function isDirectDisplayImageUrl(src: string): boolean {
  return /^(https?:|blob:|data:image\/(?:png|jpeg|gif|webp);)/i.test(src);
}

export function needsLocalAssetResolve(src: string): boolean {
  return Boolean(src) && !isDirectDisplayImageUrl(src);
}

/**
 * Collect markdown image destinations: ![alt](url) / ![alt](<url>).
 * Does not parse reference-style images.
 */
export function extractMarkdownImageHrefs(content: string): string[] {
  const hrefs: string[] = [];
  const pattern =
    /!\[(?:[^\]]*)\]\((?:<([^>\n]+)>|((?:\\.|[^)\s])+))(?:\s+(?:"[^"]*"|'[^']*'))?\)/g;
  for (const match of content.matchAll(pattern)) {
    const href = (match[1] ?? match[2] ?? "").replace(/\\([\\()])/g, "$1").trim();
    if (href) hrefs.push(href);
  }
  return hrefs;
}

/** Replace local image destinations with display URLs (e.g. blob:). Longer paths first. */
export function rewriteMarkdownImageHrefs(
  content: string,
  replacements: ReadonlyMap<string, string>,
): string {
  if (!replacements.size) return content;
  const entries = [...replacements.entries()].sort((a, b) => b[0].length - a[0].length);
  let result = content;
  for (const [from, to] of entries) {
    if (!from || from === to) continue;
    result = result.split(from).join(to);
  }
  return result;
}

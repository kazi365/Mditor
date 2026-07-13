import { describe, expect, it } from "vitest";
import {
  extractMarkdownImageHrefs,
  isDirectDisplayImageUrl,
  needsLocalAssetResolve,
} from "../services/markdown/imagePreview";
import { renderMarkdown } from "../services/markdown/parser";

describe("preview local image matching", () => {
  it("extracts windows draft paths", () => {
    const path =
      "C:\\Users\\redteamobile\\AppData\\Local\\com.markdownwriter.desktop\\draft-assets\\c416b3f3-a1f0-4e83-a8da-cd731c11d9f1\\3FKXU.jpg";
    const md = `![3FKXU](${path})`;
    expect(extractMarkdownImageHrefs(md)).toEqual([path]);
    expect(needsLocalAssetResolve(path)).toBe(true);
  });

  it("leaves img tags after purify strips unsafe src", () => {
    const path = "C:\\Users\\x\\draft-assets\\s1\\a.jpg";
    const html = renderMarkdown(`![a](https://example.com/r.png)\n\n![b](${path})`);
    expect(html.match(/<img/g)?.length).toBe(2);
    expect(html).toContain("https://example.com/r.png");
    expect(html).not.toContain("draft-assets");
    // Local img survives as a tag without a usable src — preview fills it in the DOM.
    expect(isDirectDisplayImageUrl("")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import {
  extractMarkdownImageHrefs,
  needsLocalAssetResolve,
  rewriteMarkdownImageHrefs,
} from "../services/markdown/imagePreview";

describe("imagePreview", () => {
  it("extracts absolute draft paths and relative assets", () => {
    const md = [
      "![a](https://example.com/a.png)",
      "![b](C:\\Users\\x\\draft-assets\\s1\\pic.png)",
      "![c](assets/photo.webp)",
    ].join("\n");
    const hrefs = extractMarkdownImageHrefs(md);
    expect(hrefs).toEqual([
      "https://example.com/a.png",
      "C:\\Users\\x\\draft-assets\\s1\\pic.png",
      "assets/photo.webp",
    ]);
    expect(needsLocalAssetResolve(hrefs[0])).toBe(false);
    expect(needsLocalAssetResolve(hrefs[1])).toBe(true);
    expect(needsLocalAssetResolve(hrefs[2])).toBe(true);
  });

  it("rewrites local hrefs to blob urls without touching remote", () => {
    const md = "![x](assets/a.png) and ![y](https://cdn/x.png)";
    const out = rewriteMarkdownImageHrefs(
      md,
      new Map([["assets/a.png", "blob:http://localhost/1"]]),
    );
    expect(out).toContain("blob:http://localhost/1");
    expect(out).toContain("https://cdn/x.png");
  });
});

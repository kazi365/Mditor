import { describe, expect, it } from "vitest";
import { applyAssetMigrationsToMarkdown } from "../services/imageAssetService";

describe("draft asset migration", () => {
  it("rewrites draft image references to relative assets paths", () => {
    const markdown = "![截图](C:\\\\cache\\\\draft-assets\\\\s1\\\\image.png)";
    const output = applyAssetMigrationsToMarkdown(markdown, [
      {
        oldPath: "C:\\\\cache\\\\draft-assets\\\\s1\\\\image.png",
        absolutePath: "C:\\\\Docs\\\\assets\\\\image.png",
        relativePath: "assets/image.png",
        fileName: "image.png",
      },
    ]);
    expect(output).toBe("![截图](assets/image.png)");
  });
});

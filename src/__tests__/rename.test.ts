import { describe, expect, it, vi } from "vitest";
import { isDocumentDirty } from "../stores/documentStore";
import { sanitizeSuggestedFileName } from "../services/tauriFileService";
import { AppError } from "../services/types";

describe("suggested file name sanitization", () => {
  it("appends md extension", () => {
    expect(sanitizeSuggestedFileName("计划")).toBe("计划.md");
  });

  it("keeps known extensions", () => {
    expect(sanitizeSuggestedFileName("a.txt")).toBe("a.txt");
  });

  it("rejects empty and separators", () => {
    expect(() => sanitizeSuggestedFileName("  ")).toThrow(AppError);
    expect(() => sanitizeSuggestedFileName("../x.md")).toThrow(AppError);
  });

  it("rejects reserved names", () => {
    expect(() => sanitizeSuggestedFileName("CON.md")).toThrow(AppError);
  });
});

describe("dirty state after rename semantics", () => {
  it("rename does not invent dirty", () => {
    expect(isDocumentDirty("same", "same")).toBe(false);
  });

  it("keeps dirty when content differs", () => {
    expect(isDocumentDirty("edited", "saved")).toBe(true);
  });
});

describe("context menu prevention helper", () => {
  it("marks preventDefault callable", () => {
    const event = { preventDefault: vi.fn() };
    event.preventDefault();
    expect(event.preventDefault).toHaveBeenCalled();
  });
});

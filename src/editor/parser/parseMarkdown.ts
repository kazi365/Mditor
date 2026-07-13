/**
 * Milkdown remark parser entry — used internally by WysiwymEditorAdapter.
 * Markdown → ProseMirror document via @milkdown/kit presets (commonmark + gfm).
 */
export { replaceAll as applyMarkdownToDocument } from "@milkdown/kit/utils";

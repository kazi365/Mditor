import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager";
import { AppError } from "./types";

export async function clipboardReadText(): Promise<string> {
  try {
    return await readText();
  } catch (error) {
    // Fallback for browser preview / partial support.
    try {
      return await navigator.clipboard.readText();
    } catch {
      throw new AppError({
        code: "CLIPBOARD_FAILED",
        message: error instanceof Error ? error.message : "Unable to read clipboard",
      });
    }
  }
}

export async function clipboardWriteText(text: string): Promise<void> {
  try {
    await writeText(text);
    return;
  } catch {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch (error) {
      throw new AppError({
        code: "CLIPBOARD_FAILED",
        message: error instanceof Error ? error.message : "Unable to write clipboard",
      });
    }
  }
}

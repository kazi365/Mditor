import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import type {
  AppErrorPayload,
  FileMetadata,
  ReadFileResult,
  RenameDocumentFileResult,
  WriteFileResult,
} from "./types";
import { AppError } from "./types";

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (typeof error === "object" && error && "code" in error && "message" in error) {
    return new AppError(error as AppErrorPayload);
  }
  return new AppError({
    code: "UNKNOWN",
    message: error instanceof Error ? error.message : String(error),
  });
}

export async function readTextFile(path: string): Promise<ReadFileResult> {
  try {
    return await invoke<ReadFileResult>("read_text_file", { input: { path } });
  } catch (error) {
    throw toAppError(error);
  }
}

export async function writeTextFile(
  path: string,
  content: string,
): Promise<WriteFileResult> {
  try {
    return await invoke<WriteFileResult>("write_text_file", {
      input: { path, content },
    });
  } catch (error) {
    throw toAppError(error);
  }
}

export async function getFileMetadata(path: string): Promise<FileMetadata> {
  try {
    return await invoke<FileMetadata>("get_file_metadata", { input: { path } });
  } catch (error) {
    throw toAppError(error);
  }
}

export async function renameDocumentFile(
  currentPath: string,
  newFileName: string,
): Promise<RenameDocumentFileResult> {
  try {
    return await invoke<RenameDocumentFileResult>("rename_document_file", {
      input: { currentPath, newFileName },
    });
  } catch (error) {
    throw toAppError(error);
  }
}

export async function sanitizeFileName(name: string): Promise<string> {
  try {
    return await invoke<string>("sanitize_file_name", { name });
  } catch (error) {
    throw toAppError(error);
  }
}

export async function revealInFileManager(path: string): Promise<void> {
  try {
    await revealItemInDir(path);
  } catch (error) {
    throw toAppError(error);
  }
}

export async function pickOpenFile(): Promise<string | null> {
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [
      {
        name: "Markdown",
        extensions: ["md", "markdown", "txt"],
      },
    ],
  });
  if (!selected || Array.isArray(selected)) return null;
  return selected;
}

export async function pickSaveFile(defaultPath?: string): Promise<string | null> {
  const selected = await save({
    defaultPath,
    filters: [
      {
        name: "Markdown",
        extensions: ["md", "markdown", "txt"],
      },
    ],
  });
  return selected ?? null;
}

export function ensureMarkdownExtension(path: string): string {
  if (/\.(md|markdown|txt)$/i.test(path)) return path;
  return `${path}.md`;
}

/** Client-side pre-check mirroring Rust rules for responsive UI. */
export function sanitizeSuggestedFileName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new AppError({ code: "INVALID_FILE_NAME", message: "File name cannot be empty" });
  }
  if (trimmed === "." || trimmed === ".." || /[/\\]/.test(trimmed)) {
    throw new AppError({
      code: "INVALID_FILE_NAME",
      message: "File name cannot contain path separators",
    });
  }
  if (/[<>:"|?*\u0000-\u001f]/.test(trimmed)) {
    throw new AppError({
      code: "INVALID_FILE_NAME",
      message: "File name contains illegal characters",
    });
  }
  if (/[. ]$/.test(trimmed)) {
    throw new AppError({
      code: "INVALID_FILE_NAME",
      message: "File name cannot end with a space or period",
    });
  }
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;
  if (reserved.test(trimmed)) {
    throw new AppError({
      code: "INVALID_FILE_NAME",
      message: "Reserved Windows device name",
    });
  }
  return ensureMarkdownExtension(trimmed);
}

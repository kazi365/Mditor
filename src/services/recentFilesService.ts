import { invoke } from "@tauri-apps/api/core";
import type { AppErrorPayload, RecentFile } from "./types";
import { AppError } from "./types";

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (typeof error === "object" && error && "code" in error && "message" in error) {
    return new AppError(error as AppErrorPayload);
  }
  return new AppError({
    code: "Unknown",
    message: error instanceof Error ? error.message : String(error),
  });
}

export async function loadRecentFiles(): Promise<RecentFile[]> {
  try {
    return await invoke<RecentFile[]>("load_recent_files");
  } catch (error) {
    throw toAppError(error);
  }
}

export async function addRecentFile(
  path: string,
  limit?: number,
): Promise<RecentFile[]> {
  try {
    return await invoke<RecentFile[]>("add_recent_file", {
      input: { path, limit },
    });
  } catch (error) {
    throw toAppError(error);
  }
}

export async function removeRecentFile(path: string): Promise<RecentFile[]> {
  try {
    return await invoke<RecentFile[]>("remove_recent_file", { input: { path } });
  } catch (error) {
    throw toAppError(error);
  }
}

export async function clearRecentFiles(): Promise<RecentFile[]> {
  try {
    return await invoke<RecentFile[]>("clear_recent_files");
  } catch (error) {
    throw toAppError(error);
  }
}

export async function replaceRecentPath(
  oldPath: string,
  newPath: string,
  limit?: number,
): Promise<RecentFile[]> {
  try {
    return await invoke<RecentFile[]>("replace_recent_path", {
      input: { oldPath, newPath, limit },
    });
  } catch (error) {
    throw toAppError(error);
  }
}



import { invoke } from "@tauri-apps/api/core";
import type { AppErrorPayload, AppSettings } from "./types";
import { AppError } from "./types";
import { defaultSettings } from "./defaults";

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (typeof error === "object" && error && "code" in error && "message" in error) {
    return new AppError(error as AppErrorPayload);
  }
  return new AppError({
    code: "SettingsFailed",
    message: error instanceof Error ? error.message : String(error),
  });
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    return await invoke<AppSettings>("load_settings");
  } catch (error) {
    console.warn("Failed to load settings, using defaults", error);
    return { ...defaultSettings };
  }
}

export async function saveSettings(settings: AppSettings): Promise<AppSettings> {
  try {
    return await invoke<AppSettings>("save_settings", { settings });
  } catch (error) {
    throw toAppError(error);
  }
}

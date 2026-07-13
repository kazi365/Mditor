import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { AssetMigration, ImageAssetResult } from "./types";
import { AppError, type AppErrorPayload } from "./types";
import {
  editorAdapterFlushAsync,
  getActiveEditorAdapter,
  runEditorCommand,
} from "./editorCommandService";

const sessionId =
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;

const draftAssets = new Set<string>();

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (typeof error === "object" && error && "code" in error && "message" in error) {
    return new AppError(error as AppErrorPayload);
  }
  return new AppError({
    code: "ASSET_FAILED",
    message: error instanceof Error ? error.message : String(error),
  });
}

function track(result: ImageAssetResult): ImageAssetResult {
  if (result.isDraft) draftAssets.add(result.absolutePath);
  return result;
}

export function getDraftAssetSessionId(): string {
  return sessionId;
}

export function getDraftAssetPaths(): string[] {
  return [...draftAssets];
}

export async function pickImageFiles(): Promise<string[]> {
  const result = await open({
    multiple: true,
    directory: false,
    filters: [
      {
        name: "Images",
        extensions: ["png", "jpg", "jpeg", "gif", "webp"],
      },
    ],
  });
  if (!result) return [];
  return Array.isArray(result) ? result : [result];
}

export async function importImageAsset(
  sourcePath: string,
  documentPath: string | null,
  preferredFileName?: string,
): Promise<ImageAssetResult> {
  try {
    const result = await invoke<ImageAssetResult>("import_image_asset", {
      input: {
        sourcePath,
        documentPath,
        sessionId,
        preferredFileName,
      },
    });
    return track(result);
  } catch (error) {
    throw toAppError(error);
  }
}

export async function writeClipboardImage(
  blob: Blob,
  documentPath: string | null,
  preferredFileName?: string,
): Promise<ImageAssetResult> {
  try {
    const bytes = [...new Uint8Array(await blob.arrayBuffer())];
    const result = await invoke<ImageAssetResult>("write_clipboard_image", {
      input: {
        bytes,
        documentPath,
        sessionId,
        preferredFileName,
      },
    });
    return track(result);
  } catch (error) {
    throw toAppError(error);
  }
}

export async function migrateDraftAssetsForSave(
  documentPath: string,
  markdown: string,
): Promise<string> {
  const paths = getDraftAssetPaths();
  if (!paths.length) return markdown;
  let migrations: AssetMigration[];
  try {
    migrations = await invoke<AssetMigration[]>("migrate_draft_assets", {
      input: { draftPaths: paths, documentPath, sessionId },
    });
  } catch (error) {
    throw toAppError(error);
  }

  const adapter = getActiveEditorAdapter();
  if (adapter?.kind === "wysiwym") {
    runEditorCommand("assets.applyMigrations", migrations);
    return editorAdapterFlushAsync();
  }
  return applyAssetMigrationsToMarkdown(markdown, migrations);
}

export function applyAssetMigrationsToMarkdown(
  markdown: string,
  migrations: AssetMigration[],
): string {
  return migrations.reduce(
    (value, migration) => value.split(migration.oldPath).join(migration.relativePath),
    markdown,
  );
}

export async function clearDraftAssetsAfterSave(): Promise<void> {
  if (!draftAssets.size) return;
  try {
    await invoke("delete_draft_assets", { input: { sessionId } });
    draftAssets.clear();
  } catch (error) {
    // Saving already succeeded; stale cache cleanup can be retried next session.
    console.warn("Failed to clean draft assets", error);
  }
}

export async function validateAssetPath(
  assetPath: string,
  documentPath: string | null,
): Promise<string> {
  try {
    return await invoke<string>("validate_asset_path", {
      input: { assetPath, documentPath, sessionId },
    });
  } catch (error) {
    throw toAppError(error);
  }
}

export async function loadAssetDisplayUrl(
  assetPath: string,
  documentPath: string | null,
): Promise<string> {
  try {
    const bytes = await invoke<number[]>("read_asset_bytes", {
      input: { assetPath, documentPath, sessionId },
    });
    const extension = assetPath.split(".").pop()?.toLowerCase();
    const mime =
      extension === "jpg" || extension === "jpeg"
        ? "image/jpeg"
        : extension === "gif"
          ? "image/gif"
          : extension === "webp"
            ? "image/webp"
            : "image/png";
    return URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime }));
  } catch (error) {
    throw toAppError(error);
  }
}

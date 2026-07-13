import { invoke } from "@tauri-apps/api/core";
import { openPath, openUrl } from "@tauri-apps/plugin-opener";

const ALLOWED_EXTERNAL_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

export function isSafeExternalUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return ALLOWED_EXTERNAL_PROTOCOLS.has(url.protocol.toLowerCase());
  } catch {
    return false;
  }
}

export async function openExternalLink(value: string): Promise<void> {
  if (!isSafeExternalUrl(value)) {
    throw new Error("不允许打开不安全或未知协议的链接");
  }
  await openUrl(value);
}

export async function openEditorLink(
  value: string,
  documentPath: string | null,
): Promise<void> {
  if (isSafeExternalUrl(value)) {
    await openExternalLink(value);
    return;
  }
  if (!documentPath || /^[a-z][a-z0-9+.-]*:/i.test(value)) {
    throw new Error("无法打开不安全协议或未保存文档中的相对链接");
  }
  const path = await invoke<string>("resolve_relative_link", {
    input: { linkPath: value, documentPath },
  });
  await openPath(path);
}

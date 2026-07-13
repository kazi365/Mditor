import { getCurrentWindow } from "@tauri-apps/api/window";
import { APP_NAME } from "../app/constants";

export async function updateWindowTitle(fileName: string, isDirty: boolean): Promise<void> {
  const mark = isDirty ? "● " : "";
  const title = `${mark}${fileName} — ${APP_NAME}`;
  try {
    await getCurrentWindow().setTitle(title);
  } catch {
    document.title = title;
  }
}

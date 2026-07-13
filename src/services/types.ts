export type ThemeMode = "light" | "dark" | "system";
export type LanguageCode = "zh-CN" | "en";

/** @deprecated Use EditorMode — kept for settings migration */
export type LegacyViewMode = "split" | "editor" | "preview";

export type EditorMode = "wysiwym" | "source" | "split" | "preview";

export type EditorScrollAnchor = {
  mode: EditorMode;
  sourcePosition: number;
  ratio: number;
};

export type AppSettings = {
  theme: ThemeMode;
  language: LanguageCode;
  editorFontSize: number;
  editorLineHeight: number;
  wordWrap: boolean;
  showLineNumbers: boolean;
  sidebarVisible: boolean;
  /** Primary editor layout mode */
  editorMode: EditorMode;
  recentFilesLimit: number;
};

/** @deprecated Use EditorMode */
export type ViewMode = EditorMode;

export function normalizeEditorMode(value: string | undefined | null): EditorMode {
  switch (value) {
    case "wysiwym":
    case "source":
    case "split":
    case "preview":
      return value;
    case "editor":
      return "source";
    default:
      return "wysiwym";
  }
}

export type RecentFile = {
  path: string;
  filename: string;
  parentDir: string;
  lastOpenedAt: number;
  exists: boolean;
};

export type RenameDocumentFileResult = {
  oldPath: string;
  newPath: string;
  fileName: string;
  modifiedTime: number;
};

export type ReadFileResult = {
  path: string;
  filename: string;
  content: string;
  modifiedTime: number;
  fileSize: number;
};

export type WriteFileResult = {
  path: string;
  bytesWritten: number;
  modifiedTime: number;
};

export type FileMetadata = {
  exists: boolean;
  modifiedTime: number | null;
  fileSize: number | null;
};

export type ImageAssetResult = {
  absolutePath: string;
  relativePath: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  isDraft: boolean;
};

export type AssetMigration = {
  oldPath: string;
  absolutePath: string;
  relativePath: string;
  fileName: string;
};

export type AppErrorPayload = {
  code: string;
  message: string;
  path?: string;
  details?: string;
};

export class AppError extends Error {
  code: string;
  path?: string;
  details?: string;

  constructor(payload: AppErrorPayload) {
    super(payload.message);
    this.name = "AppError";
    this.code = payload.code;
    this.path = payload.path;
    this.details = payload.details;
  }
}

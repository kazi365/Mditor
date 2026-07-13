import { create } from "zustand";
import { DEFAULT_FILE_NAME, DEFAULT_FILE_NAME_EN } from "../app/constants";
import {
  ensureMarkdownExtension,
  getFileMetadata,
  pickOpenFile,
  pickSaveFile,
  readTextFile,
  renameDocumentFile,
  sanitizeFileName,
  sanitizeSuggestedFileName,
  writeTextFile,
} from "./../services/tauriFileService";
import { addRecentFile, replaceRecentPath } from "./../services/recentFilesService";
import { updateWindowTitle } from "./../services/windowService";
import { AppError } from "./../services/types";
import {
  clearDraftAssetsAfterSave,
  migrateDraftAssetsForSave,
} from "../services/imageAssetService";
import { flushEditorContentToStore } from "../services/editorCommandService";

export type DocumentState = {
  content: string;
  filePath: string | null;
  fileName: string;
  lastSavedContent: string;
  isDirty: boolean;
  isLoading: boolean;
  isSaving: boolean;
  lastSavedAt: number | null;
  diskModifiedAt: number | null;
  statusMessage: string;
  errorMessage: string | null;
  cursorLine: number;
  cursorColumn: number;
};

type ConfirmChoice = "save" | "discard" | "cancel";

type DocumentActions = {
  setLanguageFileName: (language: "zh-CN" | "en") => void;
  updateContent: (content: string) => void;
  setCursor: (line: number, column: number) => void;
  setStatusMessage: (message: string) => void;
  clearError: () => void;
  newDocument: (confirm: () => Promise<ConfirmChoice>) => Promise<boolean>;
  openDocument: (
    confirm: () => Promise<ConfirmChoice>,
    path?: string,
    recentLimit?: number,
  ) => Promise<boolean>;
  saveDocument: () => Promise<boolean>;
  saveDocumentAs: () => Promise<boolean>;
  reloadDocument: () => Promise<boolean>;
  closeDocument: (confirm: () => Promise<ConfirmChoice>) => Promise<boolean>;
  markSaved: (path: string, fileName: string, modifiedTime: number) => void;
  renameDocument: (nextName: string, recentLimit?: number) => Promise<boolean>;
  setSuggestedFileName: (nextName: string) => Promise<boolean>;
  checkExternalChange: () => Promise<"unchanged" | "changed" | "missing" | "none">;
};

function computeDirty(content: string, lastSavedContent: string): boolean {
  return content !== lastSavedContent;
}

function defaultFileName(language: "zh-CN" | "en" = "zh-CN"): string {
  return language === "en" ? DEFAULT_FILE_NAME_EN : DEFAULT_FILE_NAME;
}

const initialContent = "";

export const useDocumentStore = create<DocumentState & DocumentActions>((set, get) => ({
  content: initialContent,
  filePath: null,
  fileName: defaultFileName(),
  lastSavedContent: initialContent,
  isDirty: false,
  isLoading: false,
  isSaving: false,
  lastSavedAt: null,
  diskModifiedAt: null,
  statusMessage: "",
  errorMessage: null,
  cursorLine: 1,
  cursorColumn: 1,

  setLanguageFileName: (language) => {
    const state = get();
    if (state.filePath) return;
    const name = defaultFileName(language);
    set({ fileName: name });
    void updateWindowTitle(name, state.isDirty);
  },

  updateContent: (content) => {
    const { lastSavedContent, fileName } = get();
    const isDirty = computeDirty(content, lastSavedContent);
    set({ content, isDirty, errorMessage: null });
    void updateWindowTitle(fileName, isDirty);
  },

  setCursor: (line, column) => set({ cursorLine: line, cursorColumn: column }),

  setStatusMessage: (message) => set({ statusMessage: message }),

  clearError: () => set({ errorMessage: null }),

  markSaved: (path, fileName, modifiedTime) => {
    const { content } = get();
    set({
      filePath: path,
      fileName,
      lastSavedContent: content,
      isDirty: false,
      lastSavedAt: Date.now(),
      diskModifiedAt: modifiedTime,
      statusMessage: "saved",
      isSaving: false,
    });
    void updateWindowTitle(fileName, false);
  },

  newDocument: async (confirm) => {
    const state = get();
    if (state.isDirty) {
      const choice = await confirm();
      if (choice === "cancel") return false;
      if (choice === "save") {
        const saved = await get().saveDocument();
        if (!saved) return false;
      }
    }
    const name = defaultFileName();
    set({
      content: "",
      filePath: null,
      fileName: name,
      lastSavedContent: "",
      isDirty: false,
      lastSavedAt: null,
      diskModifiedAt: null,
      errorMessage: null,
      statusMessage: "new",
      cursorLine: 1,
      cursorColumn: 1,
    });
    void updateWindowTitle(name, false);
    return true;
  },

  openDocument: async (confirm, path, recentLimit = 20) => {
    const state = get();
    if (state.isDirty) {
      const choice = await confirm();
      if (choice === "cancel") return false;
      if (choice === "save") {
        const saved = await get().saveDocument();
        if (!saved) return false;
      }
    }

    let target = path;
    if (!target) {
      target = (await pickOpenFile()) ?? undefined;
      if (!target) return false;
    }

    const previous = { ...get() };
    set({ isLoading: true, errorMessage: null });
    try {
      const result = await readTextFile(target);
      set({
        content: result.content,
        filePath: result.path,
        fileName: result.filename,
        lastSavedContent: result.content,
        isDirty: false,
        isLoading: false,
        lastSavedAt: Date.now(),
        diskModifiedAt: result.modifiedTime,
        statusMessage: "opened",
        cursorLine: 1,
        cursorColumn: 1,
      });
      void updateWindowTitle(result.filename, false);
      try {
        await addRecentFile(result.path, recentLimit);
      } catch {
        // recent list failure should not block open
      }
      return true;
    } catch (error) {
      set({
        ...previous,
        isLoading: false,
        errorMessage: error instanceof AppError ? error.message : String(error),
      });
      void updateWindowTitle(previous.fileName, previous.isDirty);
      return false;
    }
  },

  saveDocument: async () => {
    await flushEditorContentToStore((content) => get().updateContent(content));
    const state = get();
    if (!state.filePath) {
      return get().saveDocumentAs();
    }
    set({ isSaving: true, errorMessage: null });
    try {
      const result = await writeTextFile(state.filePath, state.content);
      get().markSaved(result.path, state.fileName, result.modifiedTime);
      try {
        await addRecentFile(result.path);
      } catch {
        // ignore
      }
      return true;
    } catch (error) {
      set({
        isSaving: false,
        errorMessage: error instanceof AppError ? error.message : String(error),
      });
      return false;
    }
  },

  saveDocumentAs: async () => {
    await flushEditorContentToStore((content) => get().updateContent(content));
    const state = get();
    const picked = await pickSaveFile(state.fileName);
    if (!picked) return false;
    const path = ensureMarkdownExtension(picked);
    set({ isSaving: true, errorMessage: null });
    try {
      const migratedContent = await migrateDraftAssetsForSave(path, get().content);
      if (migratedContent !== get().content) {
        const isDirty = computeDirty(migratedContent, get().lastSavedContent);
        set({ content: migratedContent, isDirty });
      }
      const result = await writeTextFile(path, migratedContent);
      const fileName = path.split(/[/\\]/).pop() || state.fileName;
      get().markSaved(result.path, fileName, result.modifiedTime);
      await clearDraftAssetsAfterSave();
      try {
        await addRecentFile(result.path);
      } catch {
        // ignore
      }
      return true;
    } catch (error) {
      set({
        isSaving: false,
        errorMessage: error instanceof AppError ? error.message : String(error),
      });
      return false;
    }
  },

  reloadDocument: async () => {
    const { filePath } = get();
    if (!filePath) return false;
    set({ isLoading: true, errorMessage: null });
    try {
      const result = await readTextFile(filePath);
      set({
        content: result.content,
        fileName: result.filename,
        lastSavedContent: result.content,
        isDirty: false,
        isLoading: false,
        diskModifiedAt: result.modifiedTime,
        lastSavedAt: Date.now(),
        statusMessage: "reloaded",
      });
      void updateWindowTitle(result.filename, false);
      return true;
    } catch (error) {
      set({
        isLoading: false,
        errorMessage: error instanceof AppError ? error.message : String(error),
      });
      return false;
    }
  },

  closeDocument: async (confirm) => {
    return get().newDocument(confirm);
  },

  setSuggestedFileName: async (nextName) => {
    const state = get();
    if (state.filePath) {
      return get().renameDocument(nextName);
    }
    try {
      let sanitized: string;
      try {
        sanitized = await sanitizeFileName(nextName);
      } catch {
        sanitized = sanitizeSuggestedFileName(nextName);
      }
      set({ fileName: sanitized, errorMessage: null });
      void updateWindowTitle(sanitized, state.isDirty);
      return true;
    } catch (error) {
      set({
        errorMessage: error instanceof AppError ? error.message : String(error),
      });
      return false;
    }
  },

  renameDocument: async (nextName, recentLimit = 20) => {
    const state = get();
    if (!state.filePath) {
      return get().setSuggestedFileName(nextName);
    }
    const previousPath = state.filePath;
    const previousName = state.fileName;
    try {
      const result = await renameDocumentFile(previousPath, nextName);
      // Preserve dirty based on content, not rename.
      const isDirty = computeDirty(state.content, state.lastSavedContent);
      set({
        filePath: result.newPath,
        fileName: result.fileName,
        diskModifiedAt: result.modifiedTime,
        isDirty,
        errorMessage: null,
        statusMessage: "renamed",
      });
      void updateWindowTitle(result.fileName, isDirty);
      try {
        await replaceRecentPath(result.oldPath, result.newPath, recentLimit);
      } catch {
        try {
          await addRecentFile(result.newPath, recentLimit);
        } catch {
          // ignore recent sync failure
        }
      }
      return true;
    } catch (error) {
      set({
        filePath: previousPath,
        fileName: previousName,
        errorMessage: error instanceof AppError ? error.message : String(error),
      });
      void updateWindowTitle(previousName, state.isDirty);
      return false;
    }
  },

  checkExternalChange: async () => {
    const { filePath, diskModifiedAt } = get();
    if (!filePath || diskModifiedAt == null) return "none";
    try {
      const meta = await getFileMetadata(filePath);
      if (!meta.exists) return "missing";
      if (meta.modifiedTime != null && meta.modifiedTime !== diskModifiedAt) {
        return "changed";
      }
      return "unchanged";
    } catch {
      return "none";
    }
  },
}));

export function isDocumentDirty(content: string, lastSavedContent: string): boolean {
  return computeDirty(content, lastSavedContent);
}

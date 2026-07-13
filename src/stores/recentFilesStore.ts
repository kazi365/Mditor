import { create } from "zustand";
import {
  addRecentFile,
  clearRecentFiles,
  loadRecentFiles,
  removeRecentFile,
  replaceRecentPath,
} from "../services/recentFilesService";
import type { RecentFile } from "../services/types";

type RecentFilesState = {
  files: RecentFile[];
  loading: boolean;
  refresh: () => Promise<void>;
  remember: (path: string, limit?: number) => Promise<void>;
  remove: (path: string) => Promise<void>;
  clear: () => Promise<void>;
  replacePath: (oldPath: string, newPath: string, limit?: number) => Promise<void>;
};

export const useRecentFilesStore = create<RecentFilesState>((set) => ({
  files: [],
  loading: false,

  refresh: async () => {
    set({ loading: true });
    try {
      const files = await loadRecentFiles();
      set({ files, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  remember: async (path, limit) => {
    const files = await addRecentFile(path, limit);
    set({ files });
  },

  remove: async (path) => {
    const files = await removeRecentFile(path);
    set({ files });
  },

  clear: async () => {
    const files = await clearRecentFiles();
    set({ files });
  },

  replacePath: async (oldPath, newPath, limit) => {
    const files = await replaceRecentPath(oldPath, newPath, limit);
    set({ files });
  },
}));

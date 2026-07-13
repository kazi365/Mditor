import { create } from "zustand";
import { defaultSettings } from "../services/defaults";
import { loadSettings, saveSettings } from "../services/settingsService";
import type { AppSettings, EditorMode, ThemeMode } from "../services/types";
import { normalizeEditorMode } from "../services/types";
import { BOOT_THEME_KEY } from "../app/constants";

function resolveTheme(theme: ThemeMode): "light" | "dark" {
  if (theme === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return theme;
}

function applyTheme(theme: ThemeMode) {
  const resolved = resolveTheme(theme);
  document.documentElement.setAttribute("data-theme", resolved);
  try {
    localStorage.setItem(BOOT_THEME_KEY, theme);
  } catch {
    // ignore
  }
}

function migrateSettings(raw: AppSettings & { viewMode?: string }): AppSettings {
  const editorMode = normalizeEditorMode(raw.editorMode ?? raw.viewMode);
  return {
    theme: raw.theme,
    language: raw.language,
    editorFontSize: raw.editorFontSize,
    editorLineHeight: raw.editorLineHeight,
    wordWrap: raw.wordWrap,
    showLineNumbers: raw.showLineNumbers,
    sidebarVisible: raw.sidebarVisible,
    editorMode,
    recentFilesLimit: raw.recentFilesLimit,
  };
}

type SettingsState = AppSettings & {
  hydrated: boolean;
  resolvedTheme: "light" | "dark";
  hydrate: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  setEditorMode: (mode: EditorMode) => Promise<void>;
  /** @deprecated */ setViewMode: (mode: EditorMode) => Promise<void>;
  toggleSidebar: () => Promise<void>;
  cycleTheme: () => Promise<void>;
};

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...defaultSettings,
  hydrated: false,
  resolvedTheme: resolveTheme(defaultSettings.theme),

  hydrate: async () => {
    const settings = migrateSettings(await loadSettings());
    applyTheme(settings.theme);
    set({
      ...settings,
      hydrated: true,
      resolvedTheme: resolveTheme(settings.theme),
    });
  },

  updateSettings: async (patch) => {
    const current = get();
    const settings: AppSettings = migrateSettings({
      ...current,
      ...patch,
    });
    applyTheme(settings.theme);
    set({
      ...settings,
      resolvedTheme: resolveTheme(settings.theme),
    });
    try {
      const saved = migrateSettings(await saveSettings(settings));
      set({
        ...saved,
        resolvedTheme: resolveTheme(saved.theme),
      });
    } catch (error) {
      console.error(error);
    }
  },

  setEditorMode: async (mode) => {
    await get().updateSettings({ editorMode: mode });
  },

  setViewMode: async (mode) => {
    await get().setEditorMode(mode);
  },

  toggleSidebar: async () => {
    await get().updateSettings({ sidebarVisible: !get().sidebarVisible });
  },

  cycleTheme: async () => {
    const order: ThemeMode[] = ["light", "dark", "system"];
    const current = get().theme;
    const next = order[(order.indexOf(current) + 1) % order.length];
    await get().updateSettings({ theme: next });
  },
}));

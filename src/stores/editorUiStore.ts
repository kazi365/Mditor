import { create } from "zustand";
import type { EditorMode, EditorScrollAnchor } from "../services/types";

export type EditorUiState = {
  focusMode: boolean;
  typewriterMode: boolean;
  findOpen: boolean;
  replaceOpen: boolean;
  sourcePosition: number | null;
  scrollAnchor: EditorScrollAnchor | null;
  isComposing: boolean;
};

type EditorUiActions = {
  setFocusMode: (enabled: boolean) => void;
  toggleFocusMode: () => void;
  setTypewriterMode: (enabled: boolean) => void;
  toggleTypewriterMode: () => void;
  openFind: (replace?: boolean) => void;
  closeFind: () => void;
  setSourcePosition: (position: number | null) => void;
  setScrollAnchor: (anchor: EditorScrollAnchor | null) => void;
  setIsComposing: (composing: boolean) => void;
  captureScrollAnchor: (mode: EditorMode, sourcePosition: number, ratio: number) => void;
};

export const useEditorUiStore = create<EditorUiState & EditorUiActions>((set) => ({
  focusMode: false,
  typewriterMode: false,
  findOpen: false,
  replaceOpen: false,
  sourcePosition: null,
  scrollAnchor: null,
  isComposing: false,

  setFocusMode: (enabled) => set({ focusMode: enabled }),
  toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode })),
  setTypewriterMode: (enabled) => set({ typewriterMode: enabled }),
  toggleTypewriterMode: () => set((s) => ({ typewriterMode: !s.typewriterMode })),
  openFind: (replace = false) => set({ findOpen: true, replaceOpen: replace }),
  closeFind: () => set({ findOpen: false, replaceOpen: false }),
  setSourcePosition: (position) => set({ sourcePosition: position }),
  setScrollAnchor: (anchor) => set({ scrollAnchor: anchor }),
  setIsComposing: (composing) => set({ isComposing: composing }),
  captureScrollAnchor: (mode, sourcePosition, ratio) =>
    set({ scrollAnchor: { mode, sourcePosition, ratio } }),
}));

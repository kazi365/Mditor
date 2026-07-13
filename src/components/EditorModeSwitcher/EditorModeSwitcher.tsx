import type { EditorMode, LanguageCode } from "../../services/types";
import { t } from "../../i18n";

type Props = {
  language: LanguageCode;
  mode: EditorMode;
  onChange: (mode: EditorMode) => void;
};

const MODES: EditorMode[] = ["wysiwym", "source", "split", "preview"];

export function EditorModeSwitcher({ language, mode, onChange }: Props) {
  const labelFor = (value: EditorMode): string => {
    switch (value) {
      case "wysiwym":
        return t(language, "wysiwym");
      case "source":
        return t(language, "source");
      case "split":
        return t(language, "split");
      case "preview":
        return t(language, "preview");
    }
  };

  return (
    <div className="editor-mode-switcher" role="tablist" aria-label={t(language, "editorMode")}>
      {MODES.map((value) => (
        <button
          key={value}
          type="button"
          role="tab"
          aria-selected={mode === value}
          className={`chip-btn ${mode === value ? "active" : ""}`}
          onClick={() => onChange(value)}
        >
          {labelFor(value)}
        </button>
      ))}
    </div>
  );
}

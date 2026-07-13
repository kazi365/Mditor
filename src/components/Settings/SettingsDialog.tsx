import { useEffect, useRef } from "react";
import { t } from "../../i18n";
import type { AppSettings, LanguageCode } from "../../services/types";

type Props = {
  language: LanguageCode;
  settings: AppSettings;
  onChange: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
};

export function SettingsDialog({ language, settings, onChange, onClose }: Props) {
  const firstRef = useRef<HTMLSelectElement | null>(null);

  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="dialog-overlay"
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog">
        <h2>{t(language, "settings")}</h2>
        <div className="settings-form">
          <label>
            {t(language, "theme")}
            <select
              ref={firstRef}
              value={settings.theme}
              onChange={(e) => onChange({ theme: e.target.value as AppSettings["theme"] })}
            >
              <option value="light">{t(language, "themeLight")}</option>
              <option value="dark">{t(language, "themeDark")}</option>
              <option value="system">{t(language, "themeSystem")}</option>
            </select>
          </label>
          <label>
            {t(language, "language")}
            <select
              value={settings.language}
              onChange={(e) =>
                onChange({ language: e.target.value as AppSettings["language"] })
              }
            >
              <option value="zh-CN">简体中文</option>
              <option value="en">English</option>
            </select>
          </label>
          <label>
            {t(language, "fontSize")}
            <input
              type="number"
              min={10}
              max={32}
              value={settings.editorFontSize}
              onChange={(e) => onChange({ editorFontSize: Number(e.target.value) })}
            />
          </label>
          <label>
            {t(language, "lineHeight")}
            <input
              type="number"
              min={1}
              max={2.5}
              step={0.1}
              value={settings.editorLineHeight}
              onChange={(e) => onChange({ editorLineHeight: Number(e.target.value) })}
            />
          </label>
          <label>
            <span>
              <input
                type="checkbox"
                checked={settings.wordWrap}
                onChange={(e) => onChange({ wordWrap: e.target.checked })}
              />{" "}
              {t(language, "wordWrap")}
            </span>
          </label>
          <label>
            <span>
              <input
                type="checkbox"
                checked={settings.showLineNumbers}
                onChange={(e) => onChange({ showLineNumbers: e.target.checked })}
              />{" "}
              {t(language, "lineNumbers")}
            </span>
          </label>
        </div>
        <div className="dialog-actions" style={{ marginTop: 16 }}>
          <button type="button" className="primary" onClick={onClose}>
            {t(language, "close")}
          </button>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import type { LanguageCode } from "../../services/types";
import { runEditorCommand } from "../../services/editorCommandService";
import { t } from "../../i18n";

export function ImageUrlDialog({ language }: { language: LanguageCode }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [alt, setAlt] = useState("");

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener("mw:insert-image-url", show);
    return () => window.removeEventListener("mw:insert-image-url", show);
  }, []);

  if (!open) return null;
  const valid = /^https?:\/\/\S+$/i.test(url);
  return (
    <div className="dialog-overlay" role="dialog" aria-modal="true">
      <div className="dialog">
        <h2>{t(language, "insertImageUrl")}</h2>
        <div className="settings-form">
          <label>
            URL
            <input autoFocus value={url} onChange={(event) => setUrl(event.target.value)} />
          </label>
          <label>
            alt
            <input value={alt} onChange={(event) => setAlt(event.target.value)} />
          </label>
        </div>
        <div className="dialog-actions">
          <button type="button" onClick={() => setOpen(false)}>
            {t(language, "cancel")}
          </button>
          <button
            type="button"
            disabled={!valid}
            onClick={() => {
              runEditorCommand("insert.image", { src: url.trim(), alt: alt.trim() });
              setOpen(false);
              setUrl("");
              setAlt("");
            }}
          >
            {t(language, "ok")}
          </button>
        </div>
      </div>
    </div>
  );
}

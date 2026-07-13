import { useEffect, useState } from "react";
import type { LanguageCode } from "../../services/types";
import { clipboardWriteText } from "../../services/clipboardService";
import { validateAssetPath } from "../../services/imageAssetService";
import { revealInFileManager } from "../../services/tauriFileService";
import { runEditorCommand } from "../../services/editorCommandService";
import { useDocumentStore } from "../../stores/documentStore";
import { t } from "../../i18n";

type ImageContext = {
  pos: number;
  src: string;
  alt: string;
  title: string;
  rect: { left: number; bottom: number };
};

export function ImageToolbar({ language }: { language: LanguageCode }) {
  const [context, setContext] = useState<ImageContext | null>(null);
  const [alt, setAlt] = useState("");
  const [src, setSrc] = useState("");
  const documentPath = useDocumentStore((state) => state.filePath);

  useEffect(() => {
    const onSelected = (event: Event) => {
      const detail = (event as CustomEvent<ImageContext>).detail;
      setContext(detail);
      setAlt(detail.alt);
      setSrc(detail.src);
    };
    const close = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest(".image-toolbar, .wysiwym-image")) return;
      setContext(null);
    };
    window.addEventListener("mw:image-selected", onSelected);
    document.addEventListener("mousedown", close);
    return () => {
      window.removeEventListener("mw:image-selected", onSelected);
      document.removeEventListener("mousedown", close);
    };
  }, []);

  if (!context) return null;
  const apply = () => {
    runEditorCommand("image.update", { pos: context.pos, alt, src });
    setContext((value) => (value ? { ...value, alt, src } : value));
  };

  return (
    <div
      className="image-toolbar"
      role="toolbar"
      style={{
        left: Math.min(window.innerWidth - 380, Math.max(8, context.rect.left)),
        top: Math.min(window.innerHeight - 150, context.rect.bottom + 8),
      }}
    >
      <input
        value={alt}
        onChange={(event) => setAlt(event.target.value)}
        placeholder="alt"
        aria-label="alt"
      />
      <input
        value={src}
        onChange={(event) => setSrc(event.target.value)}
        placeholder={t(language, "imagePath")}
        aria-label={t(language, "imagePath")}
      />
      <button type="button" onClick={apply}>
        {t(language, "ok")}
      </button>
      <button type="button" onClick={() => void clipboardWriteText(src)}>
        {t(language, "copy")}
      </button>
      <button
        type="button"
        onClick={() =>
          window.dispatchEvent(
            new CustomEvent("mw:replace-image", { detail: { pos: context.pos } }),
          )
        }
      >
        {t(language, "replaceImage")}
      </button>
      <button
        type="button"
        onClick={() => {
          if (/^(https?:|asset:|blob:)/i.test(src)) return;
          void validateAssetPath(src, documentPath)
            .then(revealInFileManager)
            .catch((error) =>
              useDocumentStore.setState({
                errorMessage: error instanceof Error ? error.message : String(error),
              }),
            );
        }}
      >
        {t(language, "revealInFileManager")}
      </button>
      <button
        type="button"
        onClick={() => {
          runEditorCommand("image.delete", { pos: context.pos });
          setContext(null);
        }}
      >
        {t(language, "remove")}
      </button>
    </div>
  );
}

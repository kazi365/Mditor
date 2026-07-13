import { useEffect, useState } from "react";
import type { LanguageCode } from "../../services/types";
import { clipboardWriteText } from "../../services/clipboardService";
import { openEditorLink } from "../../services/externalLinkService";
import { editorAdapterFocus, runEditorCommand } from "../../services/editorCommandService";
import { t } from "../../i18n";
import { useDocumentStore } from "../../stores/documentStore";

type LinkContext =
  | { active: false }
  | {
      active: true;
      from: number;
      to: number;
      text: string;
      href: string;
      title: string;
    };

export function LinkEditorPopover({ language }: { language: LanguageCode }) {
  const [context, setContext] = useState<LinkContext>({ active: false });
  const [text, setText] = useState("");
  const [href, setHref] = useState("");
  const [position, setPosition] = useState({ left: 12, top: 56 });
  const documentPath = useDocumentStore((state) => state.filePath);

  useEffect(() => {
    const onContext = (event: Event) => {
      const detail = (event as CustomEvent<LinkContext>).detail;
      setContext(detail);
      if (!detail.active) return;
      setText(detail.text);
      setHref(detail.href);
      const selection = window.getSelection();
      if (selection?.rangeCount) {
        const rect = selection.getRangeAt(0).getBoundingClientRect();
        setPosition({
          left: Math.min(window.innerWidth - 330, Math.max(8, rect.left)),
          top: Math.min(window.innerHeight - 180, rect.bottom + 8),
        });
      }
    };
    window.addEventListener("mw:link-context", onContext);
    return () => window.removeEventListener("mw:link-context", onContext);
  }, []);

  if (!context.active) return null;

  const apply = () => {
    if (!href.trim()) return;
    runEditorCommand("edit.replaceLinkText", {
      from: context.from,
      to: context.to,
      text,
      href: href.trim(),
      title: context.title || undefined,
    });
    setContext({ active: false });
  };

  return (
    <div
      className="link-editor-popover"
      role="dialog"
      aria-label={t(language, "linkEditor")}
      style={position}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setContext({ active: false });
          editorAdapterFocus();
        } else if (event.key === "Enter") {
          event.preventDefault();
          apply();
        }
      }}
    >
      <label>
        {t(language, "linkText")}
        <input value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <label>
        URL
        <input value={href} onChange={(event) => setHref(event.target.value)} />
      </label>
      <div className="link-editor-actions">
        <button type="button" onClick={apply}>
          {t(language, "ok")}
        </button>
        <button
          type="button"
          onClick={() => void openEditorLink(href, documentPath)}
        >
          {t(language, "open")}
        </button>
        <button type="button" onClick={() => void clipboardWriteText(href)}>
          {t(language, "copy")}
        </button>
        <button
          type="button"
          onClick={() => {
            runEditorCommand("edit.removeLink", { from: context.from, to: context.to });
            setContext({ active: false });
          }}
        >
          {t(language, "remove")}
        </button>
      </div>
    </div>
  );
}

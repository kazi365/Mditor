import { useEffect, useState } from "react";
import type { LanguageCode } from "../../services/types";
import { clipboardWriteText } from "../../services/clipboardService";
import { runEditorCommand } from "../../services/editorCommandService";
import { t } from "../../i18n";

type BlockContext = {
  type: string;
  from: number;
  to: number;
  language?: string;
  text?: string;
};

export function CodeBlockToolbar({ language }: { language: LanguageCode }) {
  const [context, setContext] = useState<BlockContext | null>(null);
  const [codeLanguage, setCodeLanguage] = useState("");

  useEffect(() => {
    const onBlock = (event: Event) => {
      const detail = (event as CustomEvent<BlockContext>).detail;
      if (detail.type !== "code_block") {
        setContext(null);
        return;
      }
      setContext(detail);
      setCodeLanguage(detail.language ?? "");
    };
    window.addEventListener("mw:active-block-context", onBlock);
    return () => window.removeEventListener("mw:active-block-context", onBlock);
  }, []);

  if (!context) return null;

  return (
    <div className="code-block-toolbar" role="toolbar">
      <label>
        {t(language, "codeLanguage")}
        <input
          value={codeLanguage}
          onChange={(event) => setCodeLanguage(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              runEditorCommand("code.language", {
                pos: context.from,
                language: codeLanguage.trim(),
              });
            }
          }}
        />
      </label>
      <button
        type="button"
        onClick={() =>
          runEditorCommand("code.language", {
            pos: context.from,
            language: codeLanguage.trim(),
          })
        }
      >
        {t(language, "ok")}
      </button>
      <button type="button" onClick={() => void clipboardWriteText(context.text ?? "")}>
        {t(language, "copy")}
      </button>
    </div>
  );
}

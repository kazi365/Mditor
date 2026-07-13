import type { EditorMode } from "../../services/types";
import { t } from "../../i18n";
import type { LanguageCode } from "../../services/types";

type Props = {
  language: LanguageCode;
  mode: EditorMode;
};

export function StatusBar({
  language,
  saveLabel,
  words,
  characters,
  line,
  column,
  mode,
}: Props & {
  saveLabel: string;
  words: number;
  characters: number;
  line: number;
  column: number;
}) {
  const viewLabel =
    mode === "wysiwym"
      ? t(language, "wysiwym")
      : mode === "source"
        ? t(language, "source")
        : mode === "split"
          ? t(language, "split")
          : t(language, "preview");

  return (
    <footer className="status-bar">
      <span>{saveLabel}</span>
      <span className="spacer" />
      <span>
        {words} {t(language, "words")}
      </span>
      <span>
        {characters} {t(language, "chars")}
      </span>
      <span>
        {t(language, "line")} {line}
      </span>
      <span>
        {t(language, "column")} {column}
      </span>
      <span>{t(language, "utf8")}</span>
      <span>{viewLabel}</span>
    </footer>
  );
}

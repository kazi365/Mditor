import { useEffect, useRef, useState } from "react";
import type { LanguageCode } from "../../services/types";
import { runEditorCommand, editorAdapterFocus } from "../../services/editorCommandService";
import { useEditorUiStore } from "../../stores/editorUiStore";
import { t } from "../../i18n";

type SearchStatus = {
  count: number;
  current: number;
  error: string | null;
  cjkWholeWordDisabled: boolean;
};

const EMPTY_STATUS: SearchStatus = {
  count: 0,
  current: 0,
  error: null,
  cjkWholeWordDisabled: false,
};

export function FindReplaceBar({ language }: { language: LanguageCode }) {
  const findOpen = useEditorUiStore((state) => state.findOpen);
  const replaceOpen = useEditorUiStore((state) => state.replaceOpen);
  const closeFind = useEditorUiStore((state) => state.closeFind);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState("");
  const [replace, setReplace] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [regexp, setRegexp] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [status, setStatus] = useState<SearchStatus>(EMPTY_STATUS);

  useEffect(() => {
    if (findOpen) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [findOpen]);

  useEffect(() => {
    const onStatus = (event: Event) => {
      setStatus((event as CustomEvent<SearchStatus>).detail);
    };
    window.addEventListener("mw:wysiwym-search-status", onStatus);
    return () => window.removeEventListener("mw:wysiwym-search-status", onStatus);
  }, []);

  useEffect(() => {
    if (!findOpen) return;
    runEditorCommand("search.configure", {
      search,
      replace,
      caseSensitive,
      regexp,
      wholeWord,
    });
  }, [caseSensitive, findOpen, regexp, replace, search, wholeWord]);

  const close = () => {
    runEditorCommand("search.close");
    closeFind();
    requestAnimationFrame(editorAdapterFocus);
  };

  if (!findOpen) return null;

  return (
    <div
      className="find-replace-bar"
      role="search"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          close();
        } else if (event.key === "Enter" && event.target === inputRef.current) {
          event.preventDefault();
          runEditorCommand(event.shiftKey ? "search.previous" : "search.next");
        }
      }}
    >
      <div className="find-replace-fields">
        <input
          ref={inputRef}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t(language, "searchFind")}
          aria-label={t(language, "searchFind")}
        />
        {replaceOpen ? (
          <input
            value={replace}
            onChange={(event) => setReplace(event.target.value)}
            placeholder={t(language, "searchReplace")}
            aria-label={t(language, "searchReplace")}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                runEditorCommand("search.replace");
              }
            }}
          />
        ) : null}
      </div>

      <span className="find-replace-count" aria-live="polite">
        {status.error
          ? t(language, "searchInvalidRegexp")
          : `${status.current}/${status.count}`}
      </span>

      <div className="find-replace-actions">
        <button
          type="button"
          title={t(language, "searchPrevious")}
          aria-label={t(language, "searchPrevious")}
          onClick={() => runEditorCommand("search.previous")}
        >
          ↑
        </button>
        <button
          type="button"
          title={t(language, "searchNext")}
          aria-label={t(language, "searchNext")}
          onClick={() => runEditorCommand("search.next")}
        >
          ↓
        </button>
        {replaceOpen ? (
          <>
            <button type="button" onClick={() => runEditorCommand("search.replace")}>
              {t(language, "searchReplaceBtn")}
            </button>
            <button type="button" onClick={() => runEditorCommand("search.replaceAll")}>
              {t(language, "searchReplaceAll")}
            </button>
          </>
        ) : null}
        <label title={t(language, "searchMatchCase")}>
          <input
            type="checkbox"
            checked={caseSensitive}
            onChange={(event) => setCaseSensitive(event.target.checked)}
          />
          Aa
        </label>
        <label title={t(language, "searchRegexp")}>
          <input
            type="checkbox"
            checked={regexp}
            onChange={(event) => setRegexp(event.target.checked)}
          />
          .*
        </label>
        <label title={t(language, "searchWholeWord")}>
          <input
            type="checkbox"
            checked={wholeWord}
            onChange={(event) => setWholeWord(event.target.checked)}
          />
          W
        </label>
        <button
          type="button"
          title={t(language, "searchClose")}
          aria-label={t(language, "searchClose")}
          onClick={close}
        >
          ×
        </button>
      </div>

      {status.cjkWholeWordDisabled ? (
        <span className="find-replace-hint">{t(language, "searchCjkWholeWordHint")}</span>
      ) : null}
    </div>
  );
}

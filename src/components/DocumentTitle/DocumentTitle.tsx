import { useEffect, useRef, useState } from "react";
import { t } from "../../i18n";
import type { LanguageCode } from "../../services/types";
import { runCommand } from "../../services/commandService";
import { clipboardWriteText } from "../../services/clipboardService";
import { revealInFileManager } from "../../services/tauriFileService";
import { ContextMenu, type ContextMenuItem } from "../ContextMenu/ContextMenu";

export type RenameState = {
  editing: boolean;
  draftName: string;
  submitting: boolean;
  error: string | null;
};

type Props = {
  language: LanguageCode;
  fileName: string;
  filePath: string | null;
  isDirty: boolean;
  onRename: (nextName: string) => Promise<boolean>;
  onRequestRenameRef?: React.MutableRefObject<(() => void) | null>;
};

function stemSelection(name: string): { start: number; end: number } {
  const match = /^(.*?)(\.(md|markdown|txt))?$/i.exec(name);
  if (!match) return { start: 0, end: name.length };
  const stem = match[1] ?? name;
  return { start: 0, end: stem.length };
}

export function DocumentTitle({
  language,
  fileName,
  filePath,
  isDirty,
  onRename,
  onRequestRenameRef,
}: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const skipBlurConfirm = useRef(false);
  const [rename, setRename] = useState<RenameState>({
    editing: false,
    draftName: fileName,
    submitting: false,
    error: null,
  });
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!rename.editing) {
      setRename((prev) => ({ ...prev, draftName: fileName, error: null }));
    }
  }, [fileName, rename.editing]);

  const beginEdit = () => {
    setRename({
      editing: true,
      draftName: fileName,
      submitting: false,
      error: null,
    });
  };

  useEffect(() => {
    if (onRequestRenameRef) {
      onRequestRenameRef.current = beginEdit;
    }
  });

  useEffect(() => {
    if (!rename.editing || !inputRef.current) return;
    const el = inputRef.current;
    el.focus();
    const { start, end } = stemSelection(rename.draftName);
    el.setSelectionRange(start, end);
  }, [rename.editing]);

  const cancel = () => {
    setRename({
      editing: false,
      draftName: fileName,
      submitting: false,
      error: null,
    });
  };

  const confirm = async () => {
    if (rename.submitting) return;
    const draft = rename.draftName.trim();
    if (!draft) {
      setRename((prev) => ({
        ...prev,
        error: t(language, "renameEmpty"),
      }));
      return;
    }
    if (draft === fileName) {
      cancel();
      return;
    }
    setRename((prev) => ({ ...prev, submitting: true, error: null }));
    const ok = await onRename(draft);
    if (ok) {
      setRename({
        editing: false,
        draftName: draft,
        submitting: false,
        error: null,
      });
    } else {
      setRename((prev) => ({
        ...prev,
        submitting: false,
        error: t(language, "renameFailed"),
      }));
    }
  };

  const titleHint = filePath ?? t(language, "unsavedNewDocHint");

  const menuItems: ContextMenuItem[] = [
    {
      id: "rename",
      label: t(language, "rename"),
      onSelect: () => beginEdit(),
    },
    {
      id: "copy-path",
      label: t(language, "copyFullPath"),
      disabled: !filePath,
      onSelect: () => {
        if (filePath) void clipboardWriteText(filePath);
      },
    },
    {
      id: "reveal",
      label: t(language, "revealInFileManager"),
      disabled: !filePath,
      onSelect: () => {
        if (filePath) void revealInFileManager(filePath);
      },
    },
    { id: "sep", label: "", separator: true },
    {
      id: "save-as",
      label: t(language, "saveAs"),
      onSelect: () => void runCommand("file.saveAs"),
    },
  ];

  return (
    <div className="document-title">
      {rename.editing ? (
        <input
          ref={inputRef}
          className="document-title-input"
          value={rename.draftName}
          disabled={rename.submitting}
          aria-label={t(language, "rename")}
          onChange={(e) =>
            setRename((prev) => ({ ...prev, draftName: e.target.value, error: null }))
          }
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void confirm();
            } else if (e.key === "Escape") {
              e.preventDefault();
              skipBlurConfirm.current = true;
              cancel();
            }
          }}
          onBlur={() => {
            if (skipBlurConfirm.current) {
              skipBlurConfirm.current = false;
              return;
            }
            if (!rename.submitting) void confirm();
          }}
        />
      ) : (
        <button
          type="button"
          className="document-title-button"
          title={titleHint}
          aria-label={`${t(language, "rename")}: ${fileName}`}
          onClick={beginEdit}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setMenu({ x: e.clientX, y: e.clientY });
          }}
        >
          <span className="document-title-text">
            {isDirty ? <span className="dirty-dot" aria-hidden="true">
              ●
            </span> : null}
            {fileName}
          </span>
          {rename.submitting ? <span className="title-spinner" /> : null}
        </button>
      )}
      {rename.error ? <div className="document-title-error">{rename.error}</div> : null}
      {menu ? (
        <ContextMenu x={menu.x} y={menu.y} items={menuItems} onClose={() => setMenu(null)} />
      ) : null}
    </div>
  );
}

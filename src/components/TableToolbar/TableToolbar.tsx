import { useEffect, useState } from "react";
import type { LanguageCode } from "../../services/types";
import { runEditorCommand } from "../../services/editorCommandService";
import { t } from "../../i18n";

export function TableToolbar({ language }: { language: LanguageCode }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onBlock = (event: Event) => {
      const type = (event as CustomEvent<{ type: string }>).detail.type;
      setVisible(type === "table_cell" || type === "table_header");
    };
    window.addEventListener("mw:active-block-context", onBlock);
    return () => window.removeEventListener("mw:active-block-context", onBlock);
  }, []);

  if (!visible) return null;
  const actions = [
    ["table.addRowAfter", t(language, "tableAddRow")],
    ["table.deleteRow", t(language, "tableDeleteRow")],
    ["table.addColAfter", t(language, "tableAddColumn")],
    ["table.deleteCol", t(language, "tableDeleteColumn")],
    ["table.align", t(language, "tableAlignLeft"), "left"],
    ["table.align", t(language, "tableAlignCenter"), "center"],
    ["table.align", t(language, "tableAlignRight"), "right"],
    ["table.delete", t(language, "tableDelete")],
  ] as const;

  return (
    <div className="table-toolbar" role="toolbar">
      {actions.map(([id, label, payload], index) => (
        <button
          key={`${id}-${payload ?? index}`}
          type="button"
          title={label}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => runEditorCommand(id, payload)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

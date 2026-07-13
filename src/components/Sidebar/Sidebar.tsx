import { useMemo, useState } from "react";

import { t } from "../../i18n";

import { extractOutline } from "../../services/markdownService";

import { clipboardWriteText } from "../../services/clipboardService";

import { revealInFileManager } from "../../services/tauriFileService";

import type { LanguageCode, RecentFile } from "../../services/types";
import type { OutlineItem } from "../../services/markdown/types";

import { ContextMenu, type ContextMenuItem } from "../ContextMenu/ContextMenu";



type Props = {

  language: LanguageCode;

  recentFiles: RecentFile[];

  content: string;

  onOpenRecent: (path: string) => void;

  onRemoveRecent: (path: string) => void;

  onClearRecent: () => void;

  onOutlineNavigate?: (item: OutlineItem & { index: number }) => void;

};



export function Sidebar({

  language,

  recentFiles,

  content,

  onOpenRecent,

  onRemoveRecent,

  onClearRecent,

  onOutlineNavigate,

}: Props) {

  const outline = useMemo(() => extractOutline(content), [content]);

  const [menu, setMenu] = useState<{ x: number; y: number; file: RecentFile } | null>(null);



  const menuItems: ContextMenuItem[] = menu

    ? [

        {

          id: "open",

          label: t(language, "open"),

          disabled: !menu.file.exists,

          onSelect: () => onOpenRecent(menu.file.path),

        },

        {

          id: "reveal",

          label: t(language, "revealInFileManager"),

          disabled: !menu.file.exists,

          onSelect: () => void revealInFileManager(menu.file.path),

        },

        {

          id: "copy",

          label: t(language, "copyFullPath"),

          onSelect: () => void clipboardWriteText(menu.file.path),

        },

        { id: "sep", label: "", separator: true },

        {

          id: "remove",

          label: t(language, "removeFromRecent"),

          onSelect: () => onRemoveRecent(menu.file.path),

        },

      ]

    : [];



  return (

    <aside className="sidebar">

      <section className="sidebar-section">

        <h3>

          <span>{t(language, "recentFiles")}</span>

          <button className="chip-btn" type="button" onClick={onClearRecent}>

            {t(language, "clearRecent")}

          </button>

        </h3>

        {recentFiles.length === 0 ? (

          <div className="meta">{t(language, "noRecent")}</div>

        ) : (

          recentFiles.map((file) => (

            <div

              key={file.path}

              className={`recent-row ${file.exists ? "" : "missing"}`}

              onContextMenu={(e) => {

                e.preventDefault();

                e.stopPropagation();

                setMenu({ x: e.clientX, y: e.clientY, file });

              }}

            >

              <button

                type="button"

                className="recent-item"

                onClick={() => onOpenRecent(file.path)}

                title={file.path}

              >

                <span className="name">{file.filename}</span>

                <span className="meta">

                  {file.parentDir || file.path}

                  {!file.exists ? ` · ${t(language, "missingFile")}` : ""}

                </span>

              </button>

              <button

                type="button"

                className="recent-remove"

                onClick={(e) => {

                  e.stopPropagation();

                  onRemoveRecent(file.path);

                }}

                title={t(language, "remove")}

                aria-label={t(language, "remove")}

              >

                ×

              </button>

            </div>

          ))

        )}

      </section>



      <section className="sidebar-section sidebar-outline" style={{ flex: 1 }}>

        <h3>

          <span>{t(language, "outline")}</span>

        </h3>

        {outline.length === 0 ? (

          <div className="meta">{t(language, "outlineEmpty")}</div>

        ) : (

          outline.map((item, index) => (

            <button

              key={`${item.line}-${item.offset}-${index}`}

              type="button"

              className={`outline-item outline-level-${item.level}`}

              style={{ paddingLeft: 8 + (item.level - 1) * 10 }}

              title={`${t(language, "line")} ${item.line}`}

              onClick={() => onOutlineNavigate?.({ ...item, index })}

            >

              <span className="name">{item.text}</span>

            </button>

          ))

        )}

      </section>



      {menu ? (

        <ContextMenu x={menu.x} y={menu.y} items={menuItems} onClose={() => setMenu(null)} />

      ) : null}

    </aside>

  );

}



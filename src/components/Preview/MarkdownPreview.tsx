import { useEffect, useMemo, useRef, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { renderMarkdown } from "../../services/markdownService";
import {
  extractMarkdownImageHrefs,
  isDirectDisplayImageUrl,
  needsLocalAssetResolve,
} from "../../services/markdown/imagePreview";
import { loadAssetDisplayUrl } from "../../services/imageAssetService";
import { clipboardWriteText } from "../../services/clipboardService";
import { t } from "../../i18n";
import type { LanguageCode } from "../../services/types";
import { ContextMenu, type ContextMenuItem } from "../ContextMenu/ContextMenu";

type Props = {
  content: string;
  language: LanguageCode;
  documentPath?: string | null;
};

type TargetInfo = {
  kind: "generic" | "link" | "image";
  href?: string;
  text?: string;
};

/**
 * DOMPurify strips blob: and Windows file paths from img[src].
 * Resolve local assets after sanitize by assigning img.src in the DOM.
 */
export function MarkdownPreview({ content, language, documentPath = null }: Props) {
  const html = useMemo(() => renderMarkdown(content), [content]);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; target: TargetInfo } | null>(
    null,
  );

  useEffect(() => {
    const host = contentRef.current;
    if (!host) return;

    let cancelled = false;
    const objectUrls: string[] = [];
    const localHrefs = extractMarkdownImageHrefs(content).filter(needsLocalAssetResolve);

    const pendingImgs = [...host.querySelectorAll("img")].filter((img) => {
      const src = img.getAttribute("src") ?? "";
      return !isDirectDisplayImageUrl(src);
    });

    void (async () => {
      const count = Math.min(pendingImgs.length, localHrefs.length);
      await Promise.all(
        Array.from({ length: count }, async (_, index) => {
          const img = pendingImgs[index];
          const href = localHrefs[index];
          try {
            const url = await loadAssetDisplayUrl(href, documentPath);
            if (cancelled) {
              URL.revokeObjectURL(url);
              return;
            }
            objectUrls.push(url);
            img.src = url;
          } catch {
            // Leave broken image icon; do not surface as document error.
          }
        }),
      );
    })();

    return () => {
      cancelled = true;
      for (const url of objectUrls) URL.revokeObjectURL(url);
    };
  }, [content, documentPath, html]);

  const items: ContextMenuItem[] = useMemo(() => {
    if (!menu) return [];
    const base: ContextMenuItem[] = [
      {
        id: "copy",
        label: t(language, "copy"),
        onSelect: () => {
          const selection = window.getSelection()?.toString();
          if (selection) void clipboardWriteText(selection);
        },
      },
      {
        id: "select-all",
        label: t(language, "selectAll"),
        onSelect: () => {
          const host = contentRef.current;
          if (!host) return;
          const range = document.createRange();
          range.selectNodeContents(host);
          const sel = window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(range);
        },
      },
      {
        id: "copy-text",
        label: t(language, "copyPlainText"),
        onSelect: () => {
          void clipboardWriteText(contentRef.current?.textContent ?? "");
        },
      },
      {
        id: "copy-md",
        label: t(language, "copyMarkdown"),
        onSelect: () => void clipboardWriteText(content),
      },
    ];

    if (menu.target.kind === "link" && menu.target.href) {
      const href = menu.target.href;
      base.push(
        { id: "sep-link", label: "", separator: true },
        {
          id: "open-link",
          label: t(language, "openLinkInBrowser"),
          onSelect: () => {
            if (/^https?:\/\//i.test(href)) void openUrl(href);
          },
        },
        {
          id: "copy-link",
          label: t(language, "copyLinkAddress"),
          onSelect: () => void clipboardWriteText(href),
        },
      );
    }

    if (menu.target.kind === "image" && menu.target.href) {
      const href = menu.target.href;
      base.push(
        { id: "sep-img", label: "", separator: true },
        {
          id: "copy-img",
          label: t(language, "copyImageAddress"),
          onSelect: () => void clipboardWriteText(href),
        },
        {
          id: "save-img",
          label: t(language, "saveImageAs"),
          disabled: true,
          onSelect: () => undefined,
        },
      );
    }

    return base;
  }, [content, language, menu]);

  return (
    <div className="preview-host">
      <div
        ref={contentRef}
        className="preview-content"
        dangerouslySetInnerHTML={{ __html: html }}
        onClick={(event) => {
          const target = event.target as HTMLElement | null;
          const anchor = target?.closest("a");
          if (!anchor) return;
          const href = anchor.getAttribute("href");
          if (!href) return;
          event.preventDefault();
          if (/^https?:\/\//i.test(href)) void openUrl(href);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const target = event.target as HTMLElement | null;
          const anchor = target?.closest("a");
          const image = target?.closest("img");
          let info: TargetInfo = { kind: "generic" };
          if (anchor) {
            info = {
              kind: "link",
              href: anchor.getAttribute("href") ?? undefined,
              text: anchor.textContent ?? undefined,
            };
          } else if (image) {
            info = {
              kind: "image",
              href: image.getAttribute("src") ?? undefined,
            };
          }
          setMenu({ x: event.clientX, y: event.clientY, target: info });
        }}
      />
      {menu ? (
        <ContextMenu x={menu.x} y={menu.y} items={items} onClose={() => setMenu(null)} />
      ) : null}
    </div>
  );
}

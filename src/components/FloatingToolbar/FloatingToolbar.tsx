import { useEffect, useState } from "react";
import type { LanguageCode } from "../../services/types";
import { editorAdapterFocus, runEditorCommand } from "../../services/editorCommandService";
import { useEditorUiStore } from "../../stores/editorUiStore";
import { t } from "../../i18n";

type ToolbarPosition = { left: number; top: number; visible: boolean };

const HIDDEN: ToolbarPosition = { left: 0, top: 0, visible: false };

export function FloatingToolbar({ language }: { language: LanguageCode }) {
  const isComposing = useEditorUiStore((state) => state.isComposing);
  const [position, setPosition] = useState<ToolbarPosition>(HIDDEN);

  useEffect(() => {
    const update = () => {
      if (isComposing) {
        setPosition(HIDDEN);
        return;
      }
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
        setPosition(HIDDEN);
        return;
      }
      const anchor = selection.anchorNode;
      const editor = anchor instanceof Element ? anchor.closest(".ProseMirror") : anchor?.parentElement?.closest(".ProseMirror");
      if (!editor) {
        setPosition(HIDDEN);
        return;
      }
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (!rect.width && !rect.height) {
        setPosition(HIDDEN);
        return;
      }
      const toolbarWidth = 240;
      const left = Math.min(
        window.innerWidth - toolbarWidth - 8,
        Math.max(8, rect.left + rect.width / 2 - toolbarWidth / 2),
      );
      const showBelow = rect.top < 52;
      setPosition({
        visible: true,
        left,
        top: showBelow ? rect.bottom + 8 : rect.top - 44,
      });
    };

    const hide = (event: Event) => {
      if ((event.target as Element | null)?.closest?.(".floating-toolbar")) return;
      update();
    };
    document.addEventListener("selectionchange", update);
    window.addEventListener("resize", update);
    document.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("selectionchange", update);
      window.removeEventListener("resize", update);
      document.removeEventListener("scroll", hide, true);
    };
  }, [isComposing]);

  if (!position.visible || isComposing) return null;

  const command = (id: string, payload?: unknown) => {
    runEditorCommand(id, payload);
    requestAnimationFrame(editorAdapterFocus);
  };

  const buttons = [
    { id: "edit.bold", label: t(language, "bold"), content: "B" },
    { id: "edit.italic", label: t(language, "italic"), content: "I" },
    { id: "edit.strikethrough", label: t(language, "strikethrough"), content: "S" },
    { id: "edit.inlineCode", label: t(language, "inlineCode"), content: "</>" },
    { id: "edit.insertLink", label: t(language, "insertLink"), content: "🔗" },
  ];

  return (
    <div
      className="floating-toolbar"
      role="toolbar"
      aria-label={t(language, "formatToolbar")}
      style={{ left: position.left, top: position.top }}
      onMouseDown={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setPosition(HIDDEN);
          editorAdapterFocus();
        }
      }}
    >
      {buttons.map((button) => (
        <button
          key={button.id}
          type="button"
          title={button.label}
          aria-label={button.label}
          onClick={() => command(button.id)}
        >
          {button.content}
        </button>
      ))}
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import type { LanguageCode } from "../../services/types";
import { runEditorCommand } from "../../services/editorCommandService";

type SlashContext = {
  open: boolean;
  query?: string;
  from?: number;
  to?: number;
  left?: number;
  top?: number;
};

type SlashCommand = {
  id: string;
  zh: string;
  en: string;
  aliases: string[];
  payload?: unknown;
};

const COMMANDS: SlashCommand[] = [
  { id: "block.paragraph", zh: "正文", en: "Paragraph", aliases: ["正文", "paragraph", "text", "wenben"] },
  { id: "block.heading", zh: "一级标题", en: "Heading 1", aliases: ["标题", "h1", "biaoti"], payload: 1 },
  { id: "block.heading", zh: "二级标题", en: "Heading 2", aliases: ["标题2", "h2", "biaoti2"], payload: 2 },
  { id: "block.heading", zh: "三级标题", en: "Heading 3", aliases: ["标题3", "h3", "biaoti3"], payload: 3 },
  { id: "block.heading", zh: "四级标题", en: "Heading 4", aliases: ["标题4", "h4", "biaoti4"], payload: 4 },
  { id: "block.blockquote", zh: "引用", en: "Quote", aliases: ["引用", "quote", "yinyong"] },
  { id: "block.bulletList", zh: "无序列表", en: "Bullet list", aliases: ["无序", "bullet", "list", "wuxu"] },
  { id: "block.orderedList", zh: "有序列表", en: "Ordered list", aliases: ["有序", "ordered", "youxu"] },
  { id: "block.taskList", zh: "任务列表", en: "Task list", aliases: ["任务", "task", "renwu"] },
  { id: "block.code", zh: "代码块", en: "Code block", aliases: ["代码", "code", "daima"] },
  { id: "table.insert", zh: "表格", en: "Table", aliases: ["表格", "table", "biaoge"], payload: { row: 3, col: 3 } },
  { id: "insert.imagePicker", zh: "图片", en: "Image", aliases: ["图片", "image", "tupian"] },
  { id: "insert.imageUrl", zh: "网络图片", en: "Image URL", aliases: ["网络图片", "url", "wangluotupian"] },
  { id: "block.hr", zh: "分割线", en: "Divider", aliases: ["分割线", "divider", "hr", "fengexian"] },
];

export function SlashCommandMenu({ language }: { language: LanguageCode }) {
  const [context, setContext] = useState<SlashContext>({ open: false });
  const [selected, setSelected] = useState(0);

  const filtered = useMemo(() => {
    const query = context.query?.toLocaleLowerCase() ?? "";
    if (!query) return COMMANDS;
    return COMMANDS.filter((command) =>
      [command.zh, command.en, ...command.aliases].some((value) =>
        value.toLocaleLowerCase().includes(query),
      ),
    );
  }, [context.query]);

  useEffect(() => {
    const onMenu = (event: Event) => {
      const next = (event as CustomEvent<SlashContext>).detail;
      setContext(next);
      setSelected(0);
    };
    window.addEventListener("mw:slash-menu", onMenu);
    return () => window.removeEventListener("mw:slash-menu", onMenu);
  }, []);

  const execute = (command: SlashCommand) => {
    if (context.from == null || context.to == null) return;
    runEditorCommand("slash.execute", {
      from: context.from,
      to: context.to,
      commandId: command.id,
      payload: command.payload,
    });
    setContext({ open: false });
  };

  useEffect(() => {
    if (!context.open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSelected((value) => (value + 1) % Math.max(filtered.length, 1));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setSelected((value) => (value - 1 + filtered.length) % Math.max(filtered.length, 1));
      } else if (event.key === "Enter" && filtered[selected]) {
        event.preventDefault();
        execute(filtered[selected]);
      } else if (event.key === "Escape") {
        event.preventDefault();
        setContext({ open: false });
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [context.open, filtered, selected]);

  if (!context.open || filtered.length === 0) return null;

  return (
    <div
      className="slash-command-menu"
      role="listbox"
      style={{
        left: Math.min(window.innerWidth - 260, Math.max(8, context.left ?? 8)),
        top: Math.min(window.innerHeight - 320, Math.max(8, context.top ?? 8)),
      }}
    >
      {filtered.map((command, index) => (
        <button
          key={`${command.id}-${command.zh}`}
          type="button"
          role="option"
          aria-selected={selected === index}
          className={selected === index ? "selected" : ""}
          onMouseDown={(event) => event.preventDefault()}
          onMouseEnter={() => setSelected(index)}
          onClick={() => execute(command)}
        >
          <span>{language === "zh-CN" ? command.zh : command.en}</span>
          <small>{command.aliases.slice(0, 2).join(" · ")}</small>
        </button>
      ))}
    </div>
  );
}

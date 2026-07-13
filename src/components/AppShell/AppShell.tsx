import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MarkdownEditorAdapter } from "../../editor/adapter/MarkdownEditorAdapter";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Menu, MenuItem, PredefinedMenuItem, Submenu } from "@tauri-apps/api/menu";
import { EXTERNAL_CHECK_INTERVAL_MS, WORD_COUNT_DEBOUNCE_MS } from "../../app/constants";
import type { AppCommand } from "../../app/routes";
import { EditorWorkspace } from "../EditorWorkspace/EditorWorkspace";
import { EditorModeSwitcher } from "../EditorModeSwitcher/EditorModeSwitcher";
import { MarkdownPreview } from "../Preview/MarkdownPreview";
import { Sidebar } from "../Sidebar/Sidebar";
import { StatusBar } from "../StatusBar/StatusBar";
import { DocumentTitle } from "../DocumentTitle/DocumentTitle";
import { UnsavedChangesDialog } from "../Dialog/UnsavedChangesDialog";
import { ExternalChangeDialog } from "../Dialog/ExternalChangeDialog";
import { AboutDialog } from "../Dialog/AboutDialog";
import { SettingsDialog } from "../Settings/SettingsDialog";
import { ContextMenu, type ContextMenuItem } from "../ContextMenu/ContextMenu";
import { FindReplaceBar } from "../FindReplaceBar/FindReplaceBar";
import { FloatingToolbar } from "../FloatingToolbar/FloatingToolbar";
import { LinkEditorPopover } from "../LinkEditorPopover/LinkEditorPopover";
import { SlashCommandMenu } from "../SlashCommandMenu/SlashCommandMenu";
import { ImageAssetController } from "../ImageAssetController/ImageAssetController";
import { ImageToolbar } from "../ImageToolbar/ImageToolbar";
import { CodeBlockToolbar } from "../CodeBlockToolbar/CodeBlockToolbar";
import { TableToolbar } from "../TableToolbar/TableToolbar";
import { ImageUrlDialog } from "../ImageUrlDialog/ImageUrlDialog";
import { registerCommand, runCommand } from "../../services/commandService";
import { getFileMetadata } from "../../services/tauriFileService";
import { computeTextStats } from "../../services/markdownService";
import {
  editorAdapterCanRedo,
  editorAdapterCanUndo,
  editorAdapterHasSelection,
  editorAdapterScrollToOutlineItem,
  runEditorCommand,
} from "../../services/editorCommandService";
import {
  editorCopy,
  editorCut,
  editorFind,
  editorPaste,
  editorSelectAll,
  insertLink,
} from "../../services/editorActions";
import { SourceEditorAdapter } from "../../editor/adapter/SourceEditorAdapter";
import { t } from "../../i18n";
import { useDocumentStore } from "../../stores/documentStore";
import { useRecentFilesStore } from "../../stores/recentFilesStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { useEditorUiStore } from "../../stores/editorUiStore";
import { clipboardReadText, clipboardWriteText } from "../../services/clipboardService";

type ConfirmChoice = "save" | "discard" | "cancel";

type PendingAction =
  | { type: "none" }
  | { type: "confirm"; resolve: (choice: ConfirmChoice) => void }
  | { type: "close-window" }
  | { type: "quit" };

const IS_DEV = import.meta.env.DEV;

function isMac(): boolean {
  return navigator.platform.toLowerCase().includes("mac");
}

export function AppShell() {
  const adapterRef = useRef<MarkdownEditorAdapter | null>(null);
  const renameRequestRef = useRef<(() => void) | null>(null);
  const [splitRatio, setSplitRatio] = useState(50);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState<"help" | "shortcuts" | null>(null);
  const [externalOpen, setExternalOpen] = useState(false);
  const [pending, setPending] = useState<PendingAction>({ type: "none" });
  const [stats, setStats] = useState({ words: 0, characters: 0 });
  const [editorMenu, setEditorMenu] = useState<{ x: number; y: number } | null>(null);
  const closingRef = useRef(false);
  const ignoreExternalRef = useRef(false);

  const language = useSettingsStore((s) => s.language);
  const sidebarVisible = useSettingsStore((s) => s.sidebarVisible);
  const editorMode = useSettingsStore((s) => s.editorMode);
  const recentLimit = useSettingsStore((s) => s.recentFilesLimit);
  const showLineNumbers = useSettingsStore((s) => s.showLineNumbers);
  const wordWrap = useSettingsStore((s) => s.wordWrap);
  const editorFontSize = useSettingsStore((s) => s.editorFontSize);
  const editorLineHeight = useSettingsStore((s) => s.editorLineHeight);
  const settings = useSettingsStore();
  const focusMode = useEditorUiStore((s) => s.focusMode);
  const typewriterMode = useEditorUiStore((s) => s.typewriterMode);

  useEffect(() => {
    document.documentElement.style.setProperty("--editor-font-size", `${editorFontSize}px`);
    document.documentElement.style.setProperty("--editor-line-height", String(editorLineHeight));
  }, [editorFontSize, editorLineHeight]);
  const recentFiles = useRecentFilesStore((s) => s.files);
  const refreshRecent = useRecentFilesStore((s) => s.refresh);
  const removeRecent = useRecentFilesStore((s) => s.remove);
  const clearRecent = useRecentFilesStore((s) => s.clear);

  const doc = useDocumentStore();

  const askUnsaved = useCallback((): Promise<ConfirmChoice> => {
    return new Promise((resolve) => {
      setPending({ type: "confirm", resolve });
    });
  }, []);

  const finishPendingClose = useCallback(async (shouldClose: boolean) => {
    if (!shouldClose) {
      closingRef.current = false;
      setPending({ type: "none" });
      return;
    }
    closingRef.current = true;
    setPending({ type: "none" });
    try {
      await getCurrentWindow().destroy();
    } catch {
      // ignore
    }
  }, []);

  const handleCloseRequest = useCallback(async () => {
    if (closingRef.current) return;
    if (!useDocumentStore.getState().isDirty) {
      await finishPendingClose(true);
      return;
    }
    setPending({ type: "close-window" });
  }, [finishPendingClose]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void (async () => {
      try {
        unlisten = await getCurrentWindow().onCloseRequested(async (event) => {
          event.preventDefault();
          await handleCloseRequest();
        });
      } catch {
        // not in tauri
      }
    })();
    return () => unlisten?.();
  }, [handleCloseRequest]);

  useEffect(() => {
    void refreshRecent();
  }, [refreshRecent]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setStats(computeTextStats(doc.content));
    }, WORD_COUNT_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [doc.content]);

  // Block browser context menu globally; custom menus call stopPropagation.
  useEffect(() => {
    const block = (event: MouseEvent) => {
      event.preventDefault();
    };
    window.addEventListener("contextmenu", block);
    return () => window.removeEventListener("contextmenu", block);
  }, []);

  // Production: block common DevTools accelerators (belt and suspenders with Rust config).
  useEffect(() => {
    if (IS_DEV) return;
    const blockDevtools = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const mod = event.ctrlKey || event.metaKey;
      if (
        event.key === "F12" ||
        (mod && event.shiftKey && (key === "i" || key === "j" || key === "c")) ||
        (mod && key === "u")
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("keydown", blockDevtools, true);
    return () => window.removeEventListener("keydown", blockDevtools, true);
  }, []);

  useEffect(() => {
    const check = async () => {
      if (ignoreExternalRef.current || externalOpen || pending.type !== "none") return;
      const result = await useDocumentStore.getState().checkExternalChange();
      if (result === "changed" || result === "missing") setExternalOpen(true);
    };
    const interval = window.setInterval(() => void check(), EXTERNAL_CHECK_INTERVAL_MS);
    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [externalOpen, pending.type]);

  const resolveConfirm = useCallback(
    async (choice: ConfirmChoice) => {
      if (pending.type === "confirm") {
        pending.resolve(choice);
        setPending({ type: "none" });
        return;
      }
      if (pending.type === "close-window" || pending.type === "quit") {
        if (choice === "cancel") {
          closingRef.current = false;
          setPending({ type: "none" });
          return;
        }
        if (choice === "save") {
          const saved = await useDocumentStore.getState().saveDocument();
          if (!saved) {
            closingRef.current = false;
            setPending({ type: "none" });
            return;
          }
        }
        await finishPendingClose(true);
      }
    },
    [finishPendingClose, pending],
  );

  useEffect(() => {
    const unsubs = [
      registerCommand("file.new", async () => {
        await useDocumentStore.getState().newDocument(askUnsaved);
        await refreshRecent();
      }),
      registerCommand("file.open", async () => {
        await useDocumentStore.getState().openDocument(askUnsaved, undefined, recentLimit);
        await refreshRecent();
      }),
      registerCommand("file.save", async () => {
        await useDocumentStore.getState().saveDocument();
        await refreshRecent();
      }),
      registerCommand("file.saveAs", async () => {
        await useDocumentStore.getState().saveDocumentAs();
        await refreshRecent();
      }),
      registerCommand("file.close", async () => {
        await useDocumentStore.getState().closeDocument(askUnsaved);
      }),
      registerCommand("file.rename", () => {
        renameRequestRef.current?.();
      }),
      registerCommand("app.quit", async () => {
        await handleCloseRequest();
      }),
      registerCommand("edit.find", () => {
        const adapter = adapterRef.current;
        if (adapter?.kind === "source") {
          const view = (adapter as SourceEditorAdapter).getView();
          editorFind(view);
          return;
        }
        useEditorUiStore.getState().openFind(false);
      }),
      registerCommand("edit.replace", () => {
        const adapter = adapterRef.current;
        if (adapter?.kind === "source") {
          const view = (adapter as SourceEditorAdapter).getView();
          editorFind(view);
          return;
        }
        useEditorUiStore.getState().openFind(true);
      }),
      registerCommand("edit.undo", () => {
        runEditorCommand("edit.undo");
      }),
      registerCommand("edit.redo", () => {
        runEditorCommand("edit.redo");
      }),
      registerCommand("edit.cut", () => {
        const adapter = adapterRef.current;
        if (adapter?.kind === "source") {
          void editorCut((adapter as SourceEditorAdapter).getView());
          return;
        }
        const text = window.getSelection()?.toString() ?? "";
        if (text) {
          void clipboardWriteText(text).then(() => adapter?.replaceSelection(""));
        }
      }),
      registerCommand("edit.copy", () => {
        const adapter = adapterRef.current;
        if (adapter?.kind === "source") {
          void editorCopy((adapter as SourceEditorAdapter).getView());
          return;
        }
        const text = window.getSelection()?.toString() ?? "";
        if (text) void clipboardWriteText(text);
      }),
      registerCommand("edit.paste", async () => {
        const adapter = adapterRef.current;
        if (adapter?.kind === "source") {
          try {
            await editorPaste((adapter as SourceEditorAdapter).getView());
          } catch (error) {
            useDocumentStore.setState({
              errorMessage: error instanceof Error ? error.message : String(error),
            });
          }
          return;
        }
        try {
          const text = await clipboardReadText();
          adapter?.replaceSelection(text);
        } catch (error) {
          useDocumentStore.setState({
            errorMessage: error instanceof Error ? error.message : String(error),
          });
        }
      }),
      registerCommand("edit.selectAll", () => {
        const adapter = adapterRef.current;
        if (adapter?.kind === "source") {
          editorSelectAll((adapter as SourceEditorAdapter).getView());
          return;
        }
        runEditorCommand("edit.selectAll");
      }),
      registerCommand("edit.bold", () => {
        runEditorCommand("edit.bold");
      }),
      registerCommand("edit.italic", () => {
        runEditorCommand("edit.italic");
      }),
      registerCommand("edit.insertLink", () => {
        const adapter = adapterRef.current;
        if (adapter?.kind === "source") {
          insertLink((adapter as SourceEditorAdapter).getView());
          return;
        }
        runEditorCommand("edit.insertLink");
      }),
      registerCommand("view.toggleSidebar", async () => {
        await useSettingsStore.getState().toggleSidebar();
      }),
      registerCommand("view.wysiwym", async () => {
        await useSettingsStore.getState().setEditorMode("wysiwym");
      }),
      registerCommand("view.source", async () => {
        await useSettingsStore.getState().setEditorMode("source");
      }),
      registerCommand("view.edit", async () => {
        await useSettingsStore.getState().setEditorMode("source");
      }),
      registerCommand("view.preview", async () => {
        await useSettingsStore.getState().setEditorMode("preview");
      }),
      registerCommand("view.split", async () => {
        await useSettingsStore.getState().setEditorMode("split");
      }),
      registerCommand("view.fullscreen", async () => {
        try {
          const win = getCurrentWindow();
          await win.setFullscreen(!(await win.isFullscreen()));
        } catch {
          // ignore
        }
      }),
      registerCommand("theme.toggle", async () => {
        await useSettingsStore.getState().cycleTheme();
      }),
      registerCommand("settings.open", () => setSettingsOpen(true)),
      registerCommand("help.about", () => setAboutOpen(true)),
      registerCommand("help.guide", () => setHelpOpen("help")),
      registerCommand("help.shortcuts", () => setHelpOpen("shortcuts")),
    ];
    return () => unsubs.forEach((u) => u());
  }, [askUnsaved, handleCloseRequest, recentLimit, refreshRecent]);

  useEffect(() => {
    let disposed = false;
    const buildMenu = async () => {
      try {
        const item = async (id: AppCommand, text: string, accelerator?: string) =>
          MenuItem.new({
            id,
            text,
            accelerator,
            action: () => {
              void runCommand(id);
            },
          });
        const sep = () => PredefinedMenuItem.new({ item: "Separator" });

        const fileMenu = await Submenu.new({
          text: language === "zh-CN" ? "文件" : "File",
          items: [
            await item("file.new", language === "zh-CN" ? "新建" : "New", "CmdOrCtrl+N"),
            await item("file.open", language === "zh-CN" ? "打开" : "Open", "CmdOrCtrl+O"),
            await item("file.save", language === "zh-CN" ? "保存" : "Save", "CmdOrCtrl+S"),
            await item("file.saveAs", language === "zh-CN" ? "另存为" : "Save As", "CmdOrCtrl+Shift+S"),
            await item("file.rename", language === "zh-CN" ? "重命名" : "Rename", "F2"),
            await sep(),
            await item("file.close", language === "zh-CN" ? "关闭文档" : "Close", "CmdOrCtrl+W"),
            await item("app.quit", language === "zh-CN" ? "退出" : "Quit", isMac() ? "CmdOrCtrl+Q" : "Alt+F4"),
          ],
        });

        const editMenu = await Submenu.new({
          text: language === "zh-CN" ? "编辑" : "Edit",
          items: [
            await item("edit.undo", language === "zh-CN" ? "撤销" : "Undo", "CmdOrCtrl+Z"),
            await item("edit.redo", language === "zh-CN" ? "重做" : "Redo", "CmdOrCtrl+Shift+Z"),
            await sep(),
            await item("edit.cut", language === "zh-CN" ? "剪切" : "Cut", "CmdOrCtrl+X"),
            await item("edit.copy", language === "zh-CN" ? "复制" : "Copy", "CmdOrCtrl+C"),
            await item("edit.paste", language === "zh-CN" ? "粘贴" : "Paste", "CmdOrCtrl+V"),
            await item("edit.selectAll", language === "zh-CN" ? "全选" : "Select All", "CmdOrCtrl+A"),
            await sep(),
            await item("edit.find", language === "zh-CN" ? "查找" : "Find", "CmdOrCtrl+F"),
            await item(
              "edit.replace",
              language === "zh-CN" ? "查找和替换" : "Find and Replace",
              "CmdOrCtrl+H",
            ),
          ],
        });

        const viewMenu = await Submenu.new({
          text: language === "zh-CN" ? "视图" : "View",
          items: [
            await item("view.toggleSidebar", language === "zh-CN" ? "显示/隐藏侧边栏" : "Toggle Sidebar"),
            await item("view.wysiwym", language === "zh-CN" ? "写作模式" : "Writing Mode"),
            await item("view.source", language === "zh-CN" ? "源码模式" : "Source Mode"),
            await item("view.split", language === "zh-CN" ? "分屏模式" : "Split Mode"),
            await item("view.preview", language === "zh-CN" ? "预览模式" : "Preview Mode"),
            await item("view.fullscreen", language === "zh-CN" ? "全屏" : "Fullscreen", "F11"),
            await item("theme.toggle", language === "zh-CN" ? "切换主题" : "Toggle Theme"),
          ],
        });

        const helpItems: Array<MenuItem | PredefinedMenuItem> = [
          await item("help.guide", language === "zh-CN" ? "使用帮助" : "Help"),
          await item("help.shortcuts", language === "zh-CN" ? "快捷键" : "Keyboard Shortcuts"),
          await item("help.about", language === "zh-CN" ? "关于" : "About"),
        ];

        // Debug-only developer entries (not shipped as user-facing in production menu intent).
        if (IS_DEV) {
          helpItems.push(
            await sep(),
            await MenuItem.new({
              id: "dev.reload",
              text: language === "zh-CN" ? "重新加载" : "Reload",
              accelerator: "CmdOrCtrl+R",
              action: () => window.location.reload(),
            }),
          );
        }

        const helpMenu = await Submenu.new({
          text: language === "zh-CN" ? "帮助" : "Help",
          // Tauri menu accepts mixed native item kinds.
          items: helpItems as never[],
        });

        const menu = await Menu.new({ items: [fileMenu, editMenu, viewMenu, helpMenu] });
        if (!disposed) await menu.setAsAppMenu();
      } catch (error) {
        console.warn("Native menu unavailable", error);
      }
    };
    void buildMenu();
    return () => {
      disposed = true;
    };
  }, [language]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "F2") {
        event.preventDefault();
        void runCommand("file.rename");
        return;
      }
      const mod = isMac() ? event.metaKey : event.ctrlKey;
      if (!mod && event.key !== "F11") return;
      const key = event.key.toLowerCase();
      const map: Array<{ match: boolean; command: AppCommand }> = [
        { match: mod && !event.shiftKey && key === "n", command: "file.new" },
        { match: mod && !event.shiftKey && key === "o", command: "file.open" },
        { match: mod && !event.shiftKey && key === "s", command: "file.save" },
        { match: mod && event.shiftKey && key === "s", command: "file.saveAs" },
        { match: mod && !event.shiftKey && key === "w", command: "file.close" },
        { match: mod && !event.shiftKey && key === "f", command: "edit.find" },
        { match: mod && !event.shiftKey && key === "h", command: "edit.replace" },
        { match: mod && !event.shiftKey && key === "b", command: "edit.bold" },
        { match: mod && !event.shiftKey && key === "i", command: "edit.italic" },
        { match: mod && key === ",", command: "settings.open" },
        { match: event.key === "F11", command: "view.fullscreen" },
      ];
      const hit = map.find((item) => item.match);
      if (!hit) return;
      // Let CodeMirror handle undo/redo/copy internally via its keymap; app layer for file ops.
      event.preventDefault();
      void runCommand(hit.command);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const saveLabel = useMemo(() => {
    if (doc.isSaving) return t(language, "saving");
    if (doc.statusMessage === "saved") return t(language, "saved");
    if (doc.statusMessage === "opened") return t(language, "opened");
    if (doc.statusMessage === "new") return t(language, "newDoc");
    if (doc.statusMessage === "reloaded") return t(language, "reloaded");
    if (doc.statusMessage === "renamed") return t(language, "renamed");
    return doc.isDirty ? t(language, "unsaved") : t(language, "saved");
  }, [doc.isDirty, doc.isSaving, doc.statusMessage, language]);

  const editorMenuItems: ContextMenuItem[] = useMemo(() => {
    const isSource = adapterRef.current?.kind === "source";
    return [
      {
        id: "undo",
        label: t(language, "undo"),
        disabled: !editorAdapterCanUndo(),
        onSelect: () => void runCommand("edit.undo"),
      },
      {
        id: "redo",
        label: t(language, "redo"),
        disabled: !editorAdapterCanRedo(),
        onSelect: () => void runCommand("edit.redo"),
      },
      { id: "sep1", label: "", separator: true },
      {
        id: "cut",
        label: t(language, "cut"),
        disabled: !editorAdapterHasSelection(),
        onSelect: () => void runCommand("edit.cut"),
      },
      {
        id: "copy",
        label: t(language, "copy"),
        disabled: !editorAdapterHasSelection(),
        onSelect: () => void runCommand("edit.copy"),
      },
      {
        id: "paste",
        label: t(language, "paste"),
        onSelect: () => void runCommand("edit.paste"),
      },
      {
        id: "select-all",
        label: t(language, "selectAll"),
        onSelect: () => void runCommand("edit.selectAll"),
      },
      { id: "sep2", label: "", separator: true },
      {
        id: "find",
        label: t(language, "find"),
        disabled: !isSource,
        onSelect: () => void runCommand("edit.find"),
      },
      { id: "sep3", label: "", separator: true },
      {
        id: "bold",
        label: t(language, "bold"),
        onSelect: () => void runCommand("edit.bold"),
      },
      {
        id: "italic",
        label: t(language, "italic"),
        onSelect: () => void runCommand("edit.italic"),
      },
      {
        id: "link",
        label: t(language, "insertLink"),
        onSelect: () => void runCommand("edit.insertLink"),
      },
      {
        id: "image",
        label: t(language, "insertImage"),
        disabled: adapterRef.current?.kind !== "wysiwym",
        onSelect: () => window.dispatchEvent(new CustomEvent("mw:pick-image")),
      },
    ];
  }, [language, editorMenu]);

  const onResizerMouseDown = (event: React.MouseEvent) => {
    event.preventDefault();
    const onMove = (e: MouseEvent) => {
      const workspace = document.querySelector(".workspace.split") as HTMLElement | null;
      if (!workspace) return;
      const rect = workspace.getBoundingClientRect();
      const ratio = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitRatio(Math.min(75, Math.max(25, ratio)));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <div
      className={`app-shell ${focusMode ? "focus-mode" : ""} ${
        typewriterMode ? "typewriter-mode" : ""
      }`}
    >
      <header className="title-bar">
        <button
          type="button"
          className="icon-btn"
          onClick={() => void runCommand("view.toggleSidebar")}
        >
          {t(language, "sidebar")}
        </button>
        <DocumentTitle
          language={language}
          fileName={doc.fileName}
          filePath={doc.filePath}
          isDirty={doc.isDirty}
          onRequestRenameRef={renameRequestRef}
          onRename={async (next) => {
            const ok = await useDocumentStore.getState().renameDocument(next, recentLimit);
            if (ok) await refreshRecent();
            return ok;
          }}
        />
        <div className="title-actions">
          <EditorModeSwitcher
            language={language}
            mode={editorMode}
            onChange={(mode) => void useSettingsStore.getState().setEditorMode(mode)}
          />
          <button
            type="button"
            className={`chip-btn ${focusMode ? "active" : ""}`}
            onClick={() => useEditorUiStore.getState().toggleFocusMode()}
          >
            {t(language, "focusMode")}
          </button>
          <button
            type="button"
            className={`chip-btn ${typewriterMode ? "active" : ""}`}
            onClick={() => useEditorUiStore.getState().toggleTypewriterMode()}
          >
            {t(language, "typewriterMode")}
          </button>
          <button type="button" className="chip-btn" onClick={() => setSettingsOpen(true)}>
            {t(language, "settings")}
          </button>
        </div>
      </header>

      <div className={`main-area ${sidebarVisible ? "" : "sidebar-hidden"}`}>
        {sidebarVisible ? (
          <Sidebar
            language={language}
            recentFiles={recentFiles}
            content={doc.content}
            onOpenRecent={(path) => {
              void (async () => {
                await useDocumentStore.getState().openDocument(askUnsaved, path, recentLimit);
                await refreshRecent();
              })();
            }}
            onRemoveRecent={(path) => void removeRecent(path)}
            onClearRecent={() => void clearRecent()}
            onOutlineNavigate={(item) => editorAdapterScrollToOutlineItem(item)}
          />
        ) : null}

        <div
          className={`workspace ${editorMode}`}
          style={
            editorMode === "split"
              ? ({ ["--split-ratio" as string]: `${splitRatio}%` } as React.CSSProperties)
              : undefined
          }
        >
          {editorMode !== "preview" ? (
            <section className="pane">
              <div className="pane-header">
                {editorMode === "source"
                  ? t(language, "source")
                  : editorMode === "split"
                    ? t(language, "wysiwym")
                    : t(language, "wysiwym")}
              </div>
              <EditorWorkspace
                mode={editorMode}
                content={doc.content}
                filePath={doc.filePath}
                language={language}
                showLineNumbers={showLineNumbers}
                wordWrap={wordWrap}
                onChange={(value) => useDocumentStore.getState().updateContent(value)}
                onCursorChange={(line, column) =>
                  useDocumentStore.getState().setCursor(line, column)
                }
                onContextMenu={(event) => {
                  setEditorMenu({ x: event.clientX, y: event.clientY });
                }}
                adapterRef={adapterRef}
              />
            </section>
          ) : null}

          {editorMode === "split" ? (
            <div className="resizer" onMouseDown={onResizerMouseDown} />
          ) : null}

          {editorMode === "split" || editorMode === "preview" ? (
            <section className="pane">
              <div className="pane-header">{t(language, "preview")}</div>
              <MarkdownPreview
                content={doc.content}
                language={language}
                documentPath={doc.filePath}
              />
            </section>
          ) : null}
        </div>
      </div>

      <StatusBar
        language={language}
        saveLabel={saveLabel}
        words={stats.words}
        characters={stats.characters}
        line={doc.cursorLine}
        column={doc.cursorColumn}
        mode={editorMode}
      />

      {editorMode === "wysiwym" || editorMode === "split" ? (
        <>
          <FindReplaceBar language={language} />
          <FloatingToolbar language={language} />
          <LinkEditorPopover language={language} />
          <SlashCommandMenu language={language} />
          <ImageAssetController />
          <ImageToolbar language={language} />
          <CodeBlockToolbar language={language} />
          <TableToolbar language={language} />
          <ImageUrlDialog language={language} />
        </>
      ) : null}

      {editorMenu ? (
        <ContextMenu
          x={editorMenu.x}
          y={editorMenu.y}
          items={editorMenuItems}
          onClose={() => setEditorMenu(null)}
        />
      ) : null}

      {pending.type !== "none" ? (
        <UnsavedChangesDialog
          title={t(language, "unsavedTitle")}
          message={t(language, "unsavedMessage")}
          saveLabel={t(language, "saveChanges")}
          discardLabel={t(language, "discardChanges")}
          cancelLabel={t(language, "cancel")}
          onSave={() => void resolveConfirm("save")}
          onDiscard={() => void resolveConfirm("discard")}
          onCancel={() => void resolveConfirm("cancel")}
        />
      ) : null}

      {externalOpen ? (
        <ExternalChangeDialog
          title={t(language, "externalTitle")}
          message={t(language, "externalMessage")}
          hint={doc.isDirty ? t(language, "externalDirtyHint") : undefined}
          reloadLabel={t(language, "reloadFromDisk")}
          keepLabel={t(language, "keepCurrent")}
          onReload={() => {
            void (async () => {
              await useDocumentStore.getState().reloadDocument();
              setExternalOpen(false);
            })();
          }}
          onKeep={() => {
            ignoreExternalRef.current = true;
            const current = useDocumentStore.getState();
            if (current.filePath) {
              void (async () => {
                const meta = await getFileMetadata(current.filePath!);
                if (meta.modifiedTime != null) {
                  useDocumentStore.setState({ diskModifiedAt: meta.modifiedTime });
                }
                setExternalOpen(false);
                window.setTimeout(() => {
                  ignoreExternalRef.current = false;
                }, EXTERNAL_CHECK_INTERVAL_MS);
              })();
            } else {
              setExternalOpen(false);
            }
          }}
        />
      ) : null}

      {settingsOpen ? (
        <SettingsDialog
          language={language}
          settings={{
            theme: settings.theme,
            language: settings.language,
            editorFontSize: settings.editorFontSize,
            editorLineHeight: settings.editorLineHeight,
            wordWrap: settings.wordWrap,
            showLineNumbers: settings.showLineNumbers,
            sidebarVisible: settings.sidebarVisible,
            editorMode: settings.editorMode,
            recentFilesLimit: settings.recentFilesLimit,
          }}
          onChange={(patch) => {
            void useSettingsStore.getState().updateSettings(patch);
            if (patch.language) {
              useDocumentStore.getState().setLanguageFileName(patch.language);
            }
          }}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}

      {aboutOpen ? (
        <AboutDialog
          title={t(language, "aboutTitle")}
          body={t(language, "aboutBody")}
          okLabel={t(language, "ok")}
          onClose={() => setAboutOpen(false)}
        />
      ) : null}

      {helpOpen ? (
        <AboutDialog
          title={t(language, helpOpen === "help" ? "helpTitle" : "shortcutsTitle")}
          body={t(language, helpOpen === "help" ? "helpBody" : "shortcutsBody")}
          okLabel={t(language, "ok")}
          onClose={() => setHelpOpen(null)}
        />
      ) : null}

      {doc.errorMessage ? (
        <div className="error-banner" role="alert">
          <strong>{t(language, "error")}: </strong>
          {doc.errorMessage}
          <button
            type="button"
            className="chip-btn"
            style={{ marginLeft: 8 }}
            onClick={() => doc.clearError()}
          >
            {t(language, "close")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

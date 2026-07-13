import { Editor, defaultValueCtx, editorViewCtx, rootCtx } from "@milkdown/kit/core";
import {
  commonmark,
  createCodeBlockCommand,
  insertHrCommand,
  insertImageCommand,
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  toggleLinkCommand,
  toggleStrongCommand,
  turnIntoTextCommand,
  updateLinkCommand,
  updateCodeBlockLanguageCommand,
  wrapInBlockquoteCommand,
  wrapInBulletListCommand,
  wrapInHeadingCommand,
  wrapInOrderedListCommand,
} from "@milkdown/kit/preset/commonmark";
import {
  addColAfterCommand,
  addColBeforeCommand,
  addRowAfterCommand,
  addRowBeforeCommand,
  gfm,
  insertTableCommand,
  setAlignCommand,
  toggleStrikethroughCommand,
} from "@milkdown/kit/preset/gfm";
import { history, undoCommand, redoCommand } from "@milkdown/kit/plugin/history";
import { listener, listenerCtx } from "@milkdown/kit/plugin/listener";
import { $prose, callCommand, getMarkdown, replaceAll } from "@milkdown/kit/utils";
import type { Ctx } from "@milkdown/ctx";
import type { EditorChangeSource, SetMarkdownOptions } from "../adapter/MarkdownEditorAdapter";
import type {
  ActiveBlock,
  EditorSelection,
  MarkdownEditorAdapter,
} from "../adapter/MarkdownEditorAdapter";
import { activeBlockPlugin, getActiveBlockFromState } from "../plugins/activeBlockPlugin";
import { compositionPlugin } from "../plugins/compositionPlugin";
import { linkInteractionPlugin } from "../plugins/linkPlugin";
import { slashCommandPlugin } from "../plugins/slashCommandPlugin";
import { imageNodeViewPlugin } from "../plugins/imageNodeViewPlugin";
import {
  closeWysiwymSearch,
  configureWysiwymSearch,
  nextWysiwymSearchMatch,
  previousWysiwymSearchMatch,
  replaceAllWysiwymSearchMatches,
  replaceCurrentWysiwymSearchMatch,
  wysiwymSearchPlugin,
  type WysiwymSearchQuery,
} from "../plugins/searchPlugin";
import {
  buildBlockSourceMap,
  estimateLineColumnAtPos,
  findHeadingPosition,
  lineToBlockPosition,
} from "../parser/sourceMap";
import { AllSelection, TextSelection } from "@milkdown/prose/state";
import { undoDepth, redoDepth } from "@milkdown/prose/history";
import type { AssetMigration } from "../../services/types";
import { codeBlockComponent } from "@milkdown/kit/component/code-block";
import { taskListInteractionPlugin } from "../plugins/taskListPlugin";
import { deleteColumn, deleteRow, deleteTable } from "@milkdown/kit/prose/tables";

export class WysiwymEditorAdapter implements MarkdownEditorAdapter {
  readonly kind = "wysiwym" as const;

  private editor: Editor | null = null;
  private changeHandlers = new Set<(markdown: string, source: EditorChangeSource) => void>();
  private selectionHandlers = new Set<(selection: EditorSelection) => void>();
  private lastEmitted = "";
  private suppressEmit = false;
  private composing = false;
  private onCompositionChange?: (composing: boolean) => void;
  private compositionProse: ReturnType<typeof $prose> | null = null;
  private activeBlockProse: ReturnType<typeof $prose> | null = null;
  private searchProse: ReturnType<typeof $prose> | null = null;
  private linkProse: ReturnType<typeof $prose> | null = null;
  private slashProse: ReturnType<typeof $prose> | null = null;
  private imageProse: ReturnType<typeof $prose> | null = null;
  private taskListProse: ReturnType<typeof $prose> | null = null;
  private documentPath: string | null;

  constructor(options?: {
    onCompositionChange?: (composing: boolean) => void;
    documentPath?: string | null;
  }) {
    this.onCompositionChange = options?.onCompositionChange;
    this.documentPath = options?.documentPath ?? null;
  }

  async mount(container: HTMLElement): Promise<void> {
    this.activeBlockProse = $prose(() => activeBlockPlugin(() => this.composing));
    this.searchProse = $prose(() => wysiwymSearchPlugin());
    this.linkProse = $prose(() => linkInteractionPlugin(() => this.documentPath));
    this.slashProse = $prose(() => slashCommandPlugin());
    this.imageProse = $prose(() => imageNodeViewPlugin(() => this.documentPath));
    this.taskListProse = $prose(() => taskListInteractionPlugin());
    this.compositionProse = $prose(() =>
      compositionPlugin((composing) => {
        this.composing = composing;
        this.onCompositionChange?.(composing);
        if (!composing) {
          const md = this.getMarkdown();
          if (md !== this.lastEmitted) {
            this.lastEmitted = md;
            this.notifyChange(md, "user");
          }
        }
      }),
    );

    const editor = Editor.make();

    editor
      .config((ctx) => {
        ctx.set(rootCtx, container);
        ctx.set(defaultValueCtx, "");
        const listenerManager = ctx.get(listenerCtx);
        listenerManager.markdownUpdated((_, markdown, prev) => {
          if (this.suppressEmit || this.composing) return;
          if (markdown === prev) return;
          this.lastEmitted = markdown;
          this.notifyChange(markdown, "user");
        });
        listenerManager.selectionUpdated((ctx) => {
          const view = ctx.get(editorViewCtx);
          const sel = view.state.selection;
          this.notifySelection({
            from: sel.from,
            to: sel.to,
            empty: sel.empty,
          });
          this.emitLinkContext(view);
          this.emitActiveBlockContext(view);
        });
      })
      .use(commonmark)
      .use(gfm)
      .use(codeBlockComponent)
      .use(listener)
      .use(history)
      .use(this.activeBlockProse)
      .use(this.searchProse)
      .use(this.linkProse)
      .use(this.slashProse)
      .use(this.imageProse)
      .use(this.taskListProse)
      .use(this.compositionProse);

    this.editor = await editor.create();
  }

  destroy(): void {
    void this.editor?.destroy();
    this.editor = null;
    this.compositionProse = null;
    this.activeBlockProse = null;
    this.searchProse = null;
    this.linkProse = null;
    this.slashProse = null;
    this.imageProse = null;
    this.taskListProse = null;
  }

  getMarkdown(): string {
    if (!this.editor) return "";
    return this.editor.action(getMarkdown());
  }

  async setMarkdown(markdown: string, options: SetMarkdownOptions = {}): Promise<void> {
    if (!this.editor) return;
    const source = options.source ?? "command";
    this.suppressEmit = true;
    try {
      this.editor.action(replaceAll(markdown, !(options.addToHistory ?? false)));
      this.lastEmitted = markdown;
      this.notifyChange(markdown, source);
    } finally {
      this.suppressEmit = false;
    }
  }

  flush(): string {
    const md = this.getMarkdown();
    this.lastEmitted = md;
    return md;
  }

  focus(): void {
    if (!this.editor) return;
    this.editor.action((ctx) => {
      ctx.get(editorViewCtx).focus();
    });
  }

  blur(): void {
    if (!this.editor) return;
    this.editor.action((ctx) => {
      ctx.get(editorViewCtx).dom.blur();
    });
  }

  undo(): boolean {
    return this.runEditorAction(callCommand(undoCommand.key));
  }

  redo(): boolean {
    return this.runEditorAction(callCommand(redoCommand.key));
  }

  canUndo(): boolean {
    if (!this.editor) return false;
    return this.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      return undoDepth(view.state) > 0;
    });
  }

  canRedo(): boolean {
    if (!this.editor) return false;
    return this.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      return redoDepth(view.state) > 0;
    });
  }

  getSelection(): EditorSelection {
    if (!this.editor) return { from: 0, to: 0, empty: true };
    return this.editor.action((ctx) => {
      const sel = ctx.get(editorViewCtx).state.selection;
      return { from: sel.from, to: sel.to, empty: sel.empty };
    });
  }

  setSelection(selection: EditorSelection): void {
    if (!this.editor) return;
    this.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      const tr = view.state.tr.setSelection(
        TextSelection.create(view.state.doc, selection.from, selection.to),
      );
      view.dispatch(tr);
    });
  }

  getActiveBlock(): ActiveBlock | null {
    if (!this.editor) return null;
    return this.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      return getActiveBlockFromState(view.state);
    });
  }

  insertText(text: string): void {
    if (!this.editor) return;
    this.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      const { from, to } = view.state.selection;
      view.dispatch(view.state.tr.insertText(text, from, to));
    });
  }

  replaceSelection(text: string): void {
    this.insertText(text);
  }

  runCommand(commandId: string, payload?: unknown): boolean {
    switch (commandId) {
      case "edit.bold":
        return this.runEditorAction(callCommand(toggleStrongCommand.key));
      case "edit.italic":
        return this.runEditorAction(callCommand(toggleEmphasisCommand.key));
      case "edit.strikethrough":
        return this.runEditorAction(callCommand(toggleStrikethroughCommand.key));
      case "edit.inlineCode":
        return this.runEditorAction(callCommand(toggleInlineCodeCommand.key));
      case "edit.insertLink":
        return this.runEditorAction(
          callCommand(toggleLinkCommand.key, {
            href: String((payload as { href?: string } | undefined)?.href ?? "https://"),
            title: (payload as { title?: string } | undefined)?.title,
          }),
        );
      case "edit.updateLink":
        return this.runEditorAction(
          callCommand(updateLinkCommand.key, payload as { href?: string; title?: string }),
        );
      case "edit.replaceLinkText":
        return this.replaceLinkText(
          payload as { from: number; to: number; text: string; href: string; title?: string },
        );
      case "edit.removeLink":
        return payload
          ? this.removeLinkRange(payload as { from: number; to: number })
          : this.runEditorAction(callCommand(toggleLinkCommand.key));
      case "edit.selectAll":
        return this.withView((view) => {
          view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)));
          return true;
        });
      case "insert.image":
        return this.runEditorAction(
          callCommand(insertImageCommand.key, payload as { src?: string; alt?: string; title?: string }),
        );
      case "block.paragraph":
        return this.runEditorAction(callCommand(turnIntoTextCommand.key));
      case "block.heading":
        return this.runEditorAction(callCommand(wrapInHeadingCommand.key, Number(payload ?? 1)));
      case "block.blockquote":
        return this.runEditorAction(callCommand(wrapInBlockquoteCommand.key));
      case "block.bulletList":
        return this.runEditorAction(callCommand(wrapInBulletListCommand.key));
      case "block.taskList":
        return this.createTaskList();
      case "block.orderedList":
        return this.runEditorAction(callCommand(wrapInOrderedListCommand.key));
      case "block.code":
        return this.runEditorAction(callCommand(createCodeBlockCommand.key));
      case "block.hr":
        return this.runEditorAction(callCommand(insertHrCommand.key));
      case "table.insert":
        return this.runEditorAction(
          callCommand(insertTableCommand.key, (payload as { row?: number; col?: number }) ?? { row: 3, col: 3 }),
        );
      case "table.addRowBefore":
        return this.runEditorAction(callCommand(addRowBeforeCommand.key));
      case "table.addRowAfter":
        return this.runEditorAction(callCommand(addRowAfterCommand.key));
      case "table.addColBefore":
        return this.runEditorAction(callCommand(addColBeforeCommand.key));
      case "table.addColAfter":
        return this.runEditorAction(callCommand(addColAfterCommand.key));
      case "table.align":
        return this.runEditorAction(callCommand(setAlignCommand.key, payload as "left" | "center" | "right"));
      case "table.deleteRow":
        return this.withView((view) => deleteRow(view.state, view.dispatch));
      case "table.deleteCol":
        return this.withView((view) => deleteColumn(view.state, view.dispatch));
      case "table.delete":
        return this.withView((view) => deleteTable(view.state, view.dispatch));
      case "code.language":
        return this.runEditorAction(
          callCommand(
            updateCodeBlockLanguageCommand.key,
            payload as { pos: number; language: string },
          ),
        );
      case "search.configure":
        return this.withView((view) =>
          configureWysiwymSearch(view, payload as WysiwymSearchQuery),
        );
      case "search.next":
        return this.withView(nextWysiwymSearchMatch);
      case "search.previous":
        return this.withView(previousWysiwymSearchMatch);
      case "search.replace":
        return this.withView(replaceCurrentWysiwymSearchMatch);
      case "search.replaceAll":
        return this.withView(replaceAllWysiwymSearchMatches);
      case "search.close":
        return this.withView(closeWysiwymSearch);
      case "slash.execute":
        return this.executeSlashCommand(
          payload as { from: number; to: number; commandId: string; payload?: unknown },
        );
      case "assets.applyMigrations":
        return this.applyAssetMigrations(payload as AssetMigration[]);
      case "image.update":
        return this.updateImageNode(
          payload as { pos: number; src?: string; alt?: string; title?: string },
        );
      case "image.delete":
        return this.deleteImageNode(payload as { pos: number });
      case "edit.undo":
        return this.undo();
      case "edit.redo":
        return this.redo();
      default:
        return false;
    }
  }

  scrollToSourcePosition(position: number): void {
    if (!this.editor) return;
    this.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      const map = buildBlockSourceMap(view.state.doc);
      const blockPos = lineToBlockPosition(map, position) ?? position;
      const clamped = Math.min(Math.max(1, blockPos), view.state.doc.content.size);
      const tr = view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(clamped)));
      view.dispatch(tr.scrollIntoView());
      view.focus();
    });
  }

  scrollToLine(line: number): void {
    this.scrollToSourcePosition(line);
  }

  scrollToOutlineItem(item: {
    level: number;
    text: string;
    line: number;
    offset: number;
    index?: number;
  }): void {
    if (!this.editor) return;
    this.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      const headingPos = findHeadingPosition(view.state.doc, {
        level: item.level,
        text: item.text,
        index: item.index,
      });
      if (headingPos == null) {
        this.scrollToLine(item.line);
        return;
      }
      const clamped = Math.min(Math.max(1, headingPos), view.state.doc.content.size);
      const tr = view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(clamped)));
      view.dispatch(tr.scrollIntoView());
      view.focus();
    });
  }

  getSourcePositionFromSelection(): number | null {
    return this.getSourceLineColumnFromSelection()?.line ?? null;
  }

  getSourceLineColumnFromSelection(): { line: number; column: number } | null {
    if (!this.editor) return null;
    return this.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      return estimateLineColumnAtPos(view.state.doc, view.state.selection.head);
    });
  }

  isComposing(): boolean {
    return this.composing;
  }

  onChange(callback: (markdown: string, source: EditorChangeSource) => void): () => void {
    this.changeHandlers.add(callback);
    return () => this.changeHandlers.delete(callback);
  }

  onSelectionChange(callback: (selection: EditorSelection) => void): () => void {
    this.selectionHandlers.add(callback);
    return () => this.selectionHandlers.delete(callback);
  }

  private runEditorAction(action: (ctx: Ctx) => boolean): boolean {
    if (!this.editor) return false;
    return this.editor.action(action);
  }

  private withView(action: (view: import("@milkdown/prose/view").EditorView) => boolean): boolean {
    if (!this.editor) return false;
    return this.editor.action((ctx) => action(ctx.get(editorViewCtx)));
  }

  private notifyChange(markdown: string, source: EditorChangeSource): void {
    for (const handler of this.changeHandlers) handler(markdown, source);
  }

  private notifySelection(selection: EditorSelection): void {
    for (const handler of this.selectionHandlers) handler(selection);
  }

  private replaceLinkText(payload: {
    from: number;
    to: number;
    text: string;
    href: string;
    title?: string;
  }): boolean {
    if (!this.editor) return false;
    return this.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      const linkType = view.state.schema.marks.link;
      if (!linkType || payload.from < 0 || payload.to > view.state.doc.content.size) return false;
      const mark = linkType.create({ href: payload.href, title: payload.title ?? null });
      const tr = view.state.tr
        .insertText(payload.text, payload.from, payload.to)
        .addMark(payload.from, payload.from + payload.text.length, mark);
      tr.setSelection(TextSelection.create(tr.doc, payload.from + payload.text.length));
      view.dispatch(tr);
      view.focus();
      return true;
    });
  }

  private emitLinkContext(view: import("@milkdown/prose/view").EditorView): void {
    const { selection, schema } = view.state;
    const linkType = schema.marks.link;
    if (!linkType) return;
    let from = selection.from;
    let to = selection.to;
    let mark = selection.$from.marks().find((value) => value.type === linkType);

    if (!selection.empty && view.state.doc.rangeHasMark(from, to, linkType)) {
      mark ??= selection.$to.marks().find((value) => value.type === linkType);
    } else if (selection.empty && mark) {
      const parentStart = selection.$from.start();
      selection.$from.parent.forEach((node, offset) => {
        const start = parentStart + offset;
        const end = start + node.nodeSize;
        if (
          selection.from >= start &&
          selection.from <= end &&
          node.marks.some((value) => value.type === linkType)
        ) {
          from = start;
          to = end;
        }
      });
    }

    window.dispatchEvent(
      new CustomEvent("mw:link-context", {
        detail: mark
          ? {
              active: true,
              from,
              to,
              text: view.state.doc.textBetween(from, to),
              href: String(mark.attrs.href ?? ""),
              title: String(mark.attrs.title ?? ""),
            }
          : { active: false },
      }),
    );
  }

  private emitActiveBlockContext(view: import("@milkdown/prose/view").EditorView): void {
    const active = getActiveBlockFromState(view.state);
    if (!active) return;
    const node = view.state.doc.nodeAt(active.from);
    window.dispatchEvent(
      new CustomEvent("mw:active-block-context", {
        detail: {
          ...active,
          language:
            node?.type.name === "code_block" ? String(node.attrs.language ?? "") : undefined,
          text: node?.type.name === "code_block" ? node.textContent : undefined,
        },
      }),
    );
  }

  private removeLinkRange(payload: { from: number; to: number }): boolean {
    if (!this.editor) return false;
    return this.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      const linkType = view.state.schema.marks.link;
      if (!linkType) return false;
      view.dispatch(view.state.tr.removeMark(payload.from, payload.to, linkType));
      view.focus();
      return true;
    });
  }

  private executeSlashCommand(payload: {
    from: number;
    to: number;
    commandId: string;
    payload?: unknown;
  }): boolean {
    if (!this.editor) return false;
    const deleted = this.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      if (payload.from < 0 || payload.to > view.state.doc.content.size) return false;
      view.dispatch(view.state.tr.delete(payload.from, payload.to));
      return true;
    });
    if (!deleted) return false;
    if (payload.commandId === "insert.imagePicker") {
      window.dispatchEvent(new CustomEvent("mw:pick-image"));
      return true;
    }
    if (payload.commandId === "insert.imageUrl") {
      window.dispatchEvent(new CustomEvent("mw:insert-image-url"));
      return true;
    }
    return this.runCommand(payload.commandId, payload.payload);
  }

  private applyAssetMigrations(migrations: AssetMigration[]): boolean {
    if (!this.editor || migrations.length === 0) return false;
    return this.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      const byOldPath = new Map(migrations.map((item) => [item.oldPath, item.relativePath]));
      let tr = view.state.tr;
      view.state.doc.descendants((node, pos) => {
        if (node.type.name !== "image") return true;
        const replacement = byOldPath.get(String(node.attrs.src ?? ""));
        if (replacement) {
          tr = tr.setNodeMarkup(pos, undefined, { ...node.attrs, src: replacement });
        }
        return true;
      });
      if (!tr.docChanged) return false;
      view.dispatch(tr);
      return true;
    });
  }

  private updateImageNode(payload: {
    pos: number;
    src?: string;
    alt?: string;
    title?: string;
  }): boolean {
    if (!this.editor) return false;
    return this.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      const node = view.state.doc.nodeAt(payload.pos);
      if (!node || node.type.name !== "image") return false;
      view.dispatch(
        view.state.tr.setNodeMarkup(payload.pos, undefined, {
          ...node.attrs,
          ...(payload.src !== undefined ? { src: payload.src } : {}),
          ...(payload.alt !== undefined ? { alt: payload.alt } : {}),
          ...(payload.title !== undefined ? { title: payload.title } : {}),
        }),
      );
      return true;
    });
  }

  private deleteImageNode(payload: { pos: number }): boolean {
    if (!this.editor) return false;
    return this.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      const node = view.state.doc.nodeAt(payload.pos);
      if (!node || node.type.name !== "image") return false;
      view.dispatch(view.state.tr.delete(payload.pos, payload.pos + node.nodeSize));
      return true;
    });
  }

  private createTaskList(): boolean {
    const wrapped = this.runEditorAction(callCommand(wrapInBulletListCommand.key));
    if (!wrapped || !this.editor) return wrapped;
    return this.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      const { $from } = view.state.selection;
      for (let depth = $from.depth; depth > 0; depth--) {
        const node = $from.node(depth);
        if (node.type.name === "list_item") {
          view.dispatch(
            view.state.tr.setNodeMarkup($from.before(depth), undefined, {
              ...node.attrs,
              checked: false,
            }),
          );
          return true;
        }
      }
      return wrapped;
    });
  }
}

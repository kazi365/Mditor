import { Plugin } from "@milkdown/prose/state";
import type { Node as ProseNode } from "@milkdown/prose/model";
import type { EditorView, NodeView } from "@milkdown/prose/view";
import { loadAssetDisplayUrl } from "../../services/imageAssetService";
import { isDirectDisplayImageUrl } from "../../services/markdown/imagePreview";

function isRemoteOrDisplayUrl(src: string): boolean {
  return isDirectDisplayImageUrl(src);
}

class ImageNodeView implements NodeView {
  dom: HTMLElement;
  private image: HTMLImageElement;
  private error: HTMLElement;
  private node: ProseNode;
  private getDocumentPath: () => string | null;
  private getPos: () => number | undefined;
  private objectUrl: string | null = null;
  private renderVersion = 0;

  constructor(
    node: ProseNode,
    view: EditorView,
    getPos: () => number | undefined,
    getDocumentPath: () => string | null,
  ) {
    this.node = node;
    this.getDocumentPath = getDocumentPath;
    this.getPos = getPos;
    const figure = document.createElement("figure");
    figure.className = "wysiwym-image";
    figure.setAttribute("contenteditable", "false");

    this.image = document.createElement("img");
    this.image.alt = String(node.attrs.alt ?? "");
    this.image.draggable = false;
    this.image.addEventListener("load", () => {
      figure.classList.add("loaded");
      figure.classList.remove("error");
    });
    this.image.addEventListener("error", () => {
      figure.classList.add("error");
      figure.classList.remove("loaded");
    });

    this.error = document.createElement("span");
    this.error.className = "wysiwym-image-error";
    this.error.textContent = "图片加载失败";

    figure.append(this.image, this.error);
    figure.addEventListener("click", () => {
      const pos = this.getPos();
      if (typeof pos === "number") {
        window.dispatchEvent(
          new CustomEvent("mw:image-selected", {
            detail: {
              pos,
              src: String(this.node.attrs.src ?? ""),
              alt: String(this.node.attrs.alt ?? ""),
              title: String(this.node.attrs.title ?? ""),
              rect: figure.getBoundingClientRect().toJSON(),
            },
          }),
        );
        view.focus();
      }
    });
    this.dom = figure;
    this.render();
  }

  update(node: ProseNode): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.render();
    return true;
  }

  selectNode(): void {
    this.dom.classList.add("selected");
  }

  deselectNode(): void {
    this.dom.classList.remove("selected");
  }

  stopEvent(event: Event): boolean {
    return event.target === this.image || this.dom.contains(event.target as Node);
  }

  destroy(): void {
    this.revokeObjectUrl();
  }

  private render(): void {
    const src = String(this.node.attrs.src ?? "");
    this.image.alt = String(this.node.attrs.alt ?? "");
    this.dom.classList.remove("loaded", "error");
    const version = ++this.renderVersion;
    this.revokeObjectUrl();
    if (isRemoteOrDisplayUrl(src)) {
      this.image.src = src;
      return;
    }
    if (!src) {
      this.image.removeAttribute("src");
      this.dom.classList.add("error");
      return;
    }
    void loadAssetDisplayUrl(src, this.getDocumentPath())
      .then((url) => {
        if (version !== this.renderVersion) {
          URL.revokeObjectURL(url);
          return;
        }
        this.objectUrl = url;
        this.image.src = url;
      })
      .catch(() => {
        if (version === this.renderVersion) this.dom.classList.add("error");
      });
  }

  private revokeObjectUrl(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }
}

export function imageNodeViewPlugin(getDocumentPath: () => string | null): Plugin {
  return new Plugin({
    props: {
      nodeViews: {
        image(node, view, getPos) {
          return new ImageNodeView(node, view, getPos, getDocumentPath);
        },
      },
    },
  });
}

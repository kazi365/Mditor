import { useEffect } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import {
  importImageAsset,
  pickImageFiles,
  writeClipboardImage,
} from "../../services/imageAssetService";
import { runEditorCommand } from "../../services/editorCommandService";
import { useDocumentStore } from "../../stores/documentStore";
import { useEditorUiStore } from "../../stores/editorUiStore";

const SUPPORTED_IMAGE = /\.(png|jpe?g|gif|webp)$/i;

export function ImageAssetController() {
  const filePath = useDocumentStore((state) => state.filePath);
  const isComposing = useEditorUiStore((state) => state.isComposing);

  useEffect(() => {
    const insertImported = async (paths: string[]) => {
      for (const path of paths.filter((value) => SUPPORTED_IMAGE.test(value))) {
        try {
          const asset = await importImageAsset(path, filePath);
          runEditorCommand("insert.image", {
            src: asset.relativePath,
            alt: asset.fileName.replace(/\.[^.]+$/, ""),
          });
        } catch (error) {
          useDocumentStore.setState({
            errorMessage: error instanceof Error ? error.message : String(error),
          });
        }
      }
    };

    const pick = () => {
      void pickImageFiles().then(insertImported);
    };
    window.addEventListener("mw:pick-image", pick);
    const replace = (event: Event) => {
      const pos = (event as CustomEvent<{ pos: number }>).detail.pos;
      void pickImageFiles().then(async (paths) => {
        const path = paths.find((value) => SUPPORTED_IMAGE.test(value));
        if (!path) return;
        try {
          const asset = await importImageAsset(path, filePath);
          runEditorCommand("image.update", {
            pos,
            src: asset.relativePath,
            alt: asset.fileName.replace(/\.[^.]+$/, ""),
          });
        } catch (error) {
          useDocumentStore.setState({
            errorMessage: error instanceof Error ? error.message : String(error),
          });
        }
      });
    };
    window.addEventListener("mw:replace-image", replace);

    const onPaste = (event: ClipboardEvent) => {
      if (isComposing || !document.activeElement?.closest(".wysiwym-host")) return;
      const images = [...(event.clipboardData?.items ?? [])].filter(
        (item) => item.kind === "file" && item.type.startsWith("image/"),
      );
      if (!images.length) return;
      event.preventDefault();
      void (async () => {
        for (const [index, item] of images.entries()) {
          const blob = item.getAsFile();
          if (!blob) continue;
          try {
            const asset = await writeClipboardImage(
              blob,
              filePath,
              `clipboard-${Date.now()}-${index + 1}`,
            );
            runEditorCommand("insert.image", {
              src: asset.relativePath,
              alt: "图片",
            });
          } catch (error) {
            useDocumentStore.setState({
              errorMessage: error instanceof Error ? error.message : String(error),
            });
          }
        }
      })();
    };
    document.addEventListener("paste", onPaste, true);

    let unlisten: (() => void) | undefined;
    void getCurrentWebview()
      .onDragDropEvent((event) => {
        if (event.payload.type === "drop") {
          void insertImported(event.payload.paths);
        }
      })
      .then((value) => {
        unlisten = value;
      })
      .catch(() => {
        // Browser-only test/dev environments do not expose Tauri drag events.
      });

    return () => {
      window.removeEventListener("mw:pick-image", pick);
      window.removeEventListener("mw:replace-image", replace);
      document.removeEventListener("paste", onPaste, true);
      unlisten?.();
    };
  }, [filePath, isComposing]);

  return null;
}

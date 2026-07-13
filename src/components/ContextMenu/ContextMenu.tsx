import { useEffect, useLayoutEffect, useRef, useState } from "react";

export type ContextMenuItem = {
  id: string;
  label: string;
  disabled?: boolean;
  separator?: boolean;
  onSelect?: () => void;
};

type Props = {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
};

export function ContextMenu({ x, y, items, onClose }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [focusIndex, setFocusIndex] = useState(() =>
    items.findIndex((item) => !item.separator && !item.disabled),
  );

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const left = Math.min(x, window.innerWidth - rect.width - 8);
    const top = Math.min(y, window.innerHeight - rect.height - 8);
    setPos({ left: Math.max(8, left), top: Math.max(8, top) });
  }, [x, y, items]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      const actionable = items
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => !item.separator && !item.disabled);
      if (!actionable.length) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const current = Math.max(
          0,
          actionable.findIndex(({ index }) => index === focusIndex),
        );
        const next =
          event.key === "ArrowDown"
            ? actionable[(current + 1) % actionable.length]
            : actionable[(current - 1 + actionable.length) % actionable.length];
        setFocusIndex(next.index);
      } else if (event.key === "Enter") {
        event.preventDefault();
        const target = items[focusIndex];
        if (target && !target.disabled && !target.separator) {
          target.onSelect?.();
          onClose();
        }
      }
    };
    const onPointer = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const onScroll = () => onClose();
    const onBlur = () => onClose();
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("mousedown", onPointer, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("mousedown", onPointer, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [focusIndex, items, onClose]);

  return (
    <div
      ref={ref}
      className="context-menu"
      role="menu"
      style={{ left: pos.left, top: pos.top }}
    >
      {items.map((item, index) =>
        item.separator ? (
          <div key={item.id || `sep-${index}`} className="context-menu-sep" />
        ) : (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            className={`context-menu-item ${index === focusIndex ? "focused" : ""}`}
            disabled={item.disabled}
            onMouseEnter={() => setFocusIndex(index)}
            onClick={() => {
              if (item.disabled) return;
              item.onSelect?.();
              onClose();
            }}
          >
            {item.label}
          </button>
        ),
      )}
    </div>
  );
}

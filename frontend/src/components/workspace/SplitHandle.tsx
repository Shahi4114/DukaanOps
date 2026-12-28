"use client";

import { PointerEvent as ReactPointerEvent, RefObject, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { safeGetItem, safeSetItem } from "../../lib/storage";

const STORAGE_KEY = "quickops-ai:builder-split";
export const DEFAULT_CHAT_WIDTH = 440;
const MIN_CHAT = 320;
const MIN_WORKSPACE = 360;
const KEY_STEP = 24;

const listeners = new Set<() => void>();
// Used when localStorage can't store the width (full or blocked).
let memoryWidth: number | null = null;
const savedWidth = {
  subscribe(cb: () => void) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
  get() {
    const saved = memoryWidth ?? Number(safeGetItem(STORAGE_KEY));
    return saved >= MIN_CHAT ? saved : DEFAULT_CHAT_WIDTH;
  },
  // The server can't read localStorage; the client switches to the saved width after hydration.
  getServer: () => DEFAULT_CHAT_WIDTH,
};

/**
 * The builder's chat-panel width in px: the saved width, or the live width
 * while dragging. `save` stores it in localStorage and ends the drag.
 */
export function useChatPanelWidth() {
  const saved = useSyncExternalStore(savedWidth.subscribe, savedWidth.get, savedWidth.getServer);
  const [live, setLive] = useState<number | null>(null);

  const save = (w: number) => {
    const rounded = Math.round(w);
    memoryWidth = safeSetItem(STORAGE_KEY, String(rounded)) ? null : rounded;
    setLive(null);
    listeners.forEach((l) => l());
  };
  return { width: live ?? saved, setWidth: setLive, save };
}

type Props = {
  /** The row holding the chat panel, this handle and the workspace. */
  containerRef: RefObject<HTMLElement | null>;
  width: number;
  onResize: (width: number) => void;
  onResizeEnd: (width: number) => void;
};

/**
 * The draggable line between the chat panel and the workspace (side-by-side
 * layout only). Drag it, use ←/→ when focused, or double-click to reset.
 */
export default function SplitHandle({ containerRef, width, onResize, onResizeEnd }: Props) {
  const [dragging, setDragging] = useState(false);
  // Set and read in event handlers only.
  const drag = useRef({ x: 0, width: 0, last: 0 });

  const clamp = (w: number) => {
    const total = containerRef.current?.getBoundingClientRect().width ?? Infinity;
    return Math.round(Math.min(Math.max(w, MIN_CHAT), Math.max(MIN_CHAT, total - MIN_WORKSPACE)));
  };

  const set = (w: number, end = false) => {
    const next = clamp(w);
    drag.current.last = next;
    onResize(next);
    if (end) onResizeEnd(next);
  };

  // Ends a drag however it finishes. A drag that never ends leaves the
  // full-page overlay up: a stuck ↔ cursor and a page that ignores clicks.
  const endDrag = () => {
    setDragging(false);
    onResizeEnd(drag.current.last);
  };

  const onDragMove = (e: ReactPointerEvent) => {
    if (!dragging) return;
    if (e.buttons === 0) return endDrag(); // The button was released where we didn't see it.
    set(drag.current.width + e.clientX - drag.current.x);
  };

  // Switching windows or pressing Escape mid-drag also ends it.
  useEffect(() => {
    if (!dragging) return;
    const end = () => {
      setDragging(false);
      onResizeEnd(drag.current.last);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && end();
    window.addEventListener("blur", end);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("blur", end);
      window.removeEventListener("keydown", onKey);
    };
  }, [dragging, onResizeEnd]);

  return (
    <>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize chat and workspace"
        aria-valuenow={width}
        aria-valuemin={MIN_CHAT}
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, width, last: width };
          setDragging(true);
        }}
        onPointerMove={onDragMove}
        onPointerUp={(e) => {
          if (!dragging) return;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
          endDrag();
        }}
        onPointerCancel={() => dragging && endDrag()}
        // The browser took the pointer away (window switch, context menu, …).
        onLostPointerCapture={() => dragging && endDrag()}
        onDoubleClick={() => set(DEFAULT_CHAT_WIDTH, true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") set(width - KEY_STEP, true);
          else if (e.key === "ArrowRight") set(width + KEY_STEP, true);
          else if (e.key === "Home") set(MIN_CHAT, true);
          else if (e.key === "End") set(Infinity, true);
          else return;
          e.preventDefault();
        }}
        className="group hidden lg:block relative w-px shrink-0 bg-white/[0.07] cursor-col-resize outline-none touch-none z-10"
      >
        {/* Wider invisible grab area */}
        <span className="absolute inset-y-0 -left-[5px] -right-[5px]" />
        {/* Highlight line */}
        <span
          className={`absolute inset-y-0 -left-px w-[3px] transition-colors duration-150 ${
            dragging ? "bg-white/35" : "bg-transparent group-hover:bg-white/20 group-focus-visible:bg-white/35"
          }`}
        />
        {/* Grip */}
        <span
          className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[5px] h-9 rounded-full border transition-colors duration-150 ${
            dragging
              ? "bg-white/70 border-white/70"
              : "bg-[#2a2a2a] border-white/15 group-hover:bg-white/50 group-hover:border-white/50"
          }`}
        />
      </div>

      {/* While dragging, cover the page so the preview iframe can't swallow
          pointer events, and keep the resize cursor everywhere. */}
      {dragging && (
        <div
          className="fixed inset-0 z-50 cursor-col-resize select-none"
          // If the pointer ends up here instead of on the handle, keep
          // following it, and let go on release.
          onPointerMove={onDragMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
      )}
    </>
  );
}

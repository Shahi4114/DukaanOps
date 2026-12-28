import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { vi } from "vitest";
import SplitHandle, { DEFAULT_CHAT_WIDTH, useChatPanelWidth } from "@/components/workspace/SplitHandle";

const KEY = "quickops-ai:builder-split";

function Harness({ onEnd = () => {} }: { onEnd?: (w: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { width, setWidth, save } = useChatPanelWidth();
  return (
    <div ref={ref} data-testid="row">
      <output data-testid="width">{width}</output>
      <SplitHandle
        containerRef={ref}
        width={width}
        onResize={setWidth}
        onResizeEnd={(w) => {
          save(w);
          onEnd(w);
        }}
      />
    </div>
  );
}

const setup = (onEnd = vi.fn()) => {
  render(<Harness onEnd={onEnd} />);
  const row = screen.getByTestId("row");
  vi.spyOn(row, "getBoundingClientRect").mockReturnValue({ width: 1400 } as DOMRect);
  return { handle: screen.getByRole("separator", { name: "Resize chat and workspace" }), onEnd };
};
const width = () => Number(screen.getByTestId("width").textContent);
const overlay = () => document.querySelector(".fixed.inset-0.cursor-col-resize");

const startDrag = (handle: HTMLElement, x = 500) =>
  fireEvent.pointerDown(handle, { button: 0, buttons: 1, pointerId: 1, clientX: x });

describe("SplitHandle", () => {
  it("drags to resize and saves on release", () => {
    const { handle, onEnd } = setup();
    startDrag(handle);
    expect(overlay()).not.toBeNull();
    fireEvent.pointerMove(handle, { buttons: 1, pointerId: 1, clientX: 600 });
    expect(width()).toBe(DEFAULT_CHAT_WIDTH + 100);
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 600 });
    expect(overlay()).toBeNull();
    expect(onEnd).toHaveBeenCalledWith(DEFAULT_CHAT_WIDTH + 100);
    expect(localStorage.getItem(KEY)).toBe(String(DEFAULT_CHAT_WIDTH + 100));
  });

  it("clamps between the chat minimum and the workspace minimum", () => {
    const { handle } = setup();
    startDrag(handle);
    fireEvent.pointerMove(handle, { buttons: 1, clientX: -5000 });
    expect(width()).toBe(320);
    fireEvent.pointerMove(handle, { buttons: 1, clientX: 5000 });
    expect(width()).toBe(1400 - 360);
  });

  it.each([
    ["the pointer is released off-screen (buttons = 0)", (h: HTMLElement) => fireEvent.pointerMove(h, { buttons: 0 })],
    ["pointer capture is lost", (h: HTMLElement) => fireEvent.lostPointerCapture(h, { pointerId: 1 })],
    ["the pointer is cancelled", (h: HTMLElement) => fireEvent.pointerCancel(h)],
    ["the window loses focus", () => fireEvent.blur(window)],
    ["Escape is pressed", () => fireEvent.keyDown(window, { key: "Escape" })],
    ["the pointer is released over the overlay", () => fireEvent.pointerUp(overlay()!)],
  ])("ends the drag (no stuck cursor) when %s", (_label, end) => {
    const { handle, onEnd } = setup();
    startDrag(handle);
    expect(overlay()).not.toBeNull();
    act(() => void end(handle));
    expect(overlay()).toBeNull();
    expect(onEnd).toHaveBeenCalled();
  });

  it("ignores right-clicks", () => {
    const { handle } = setup();
    fireEvent.pointerDown(handle, { button: 2, pointerId: 1 });
    expect(overlay()).toBeNull();
  });

  it("resizes with the keyboard and resets on double-click", () => {
    const { handle } = setup();
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    expect(width()).toBe(DEFAULT_CHAT_WIDTH + 24);
    fireEvent.keyDown(handle, { key: "Home" });
    expect(width()).toBe(320);
    fireEvent.keyDown(handle, { key: "End" });
    expect(width()).toBe(1040);
    expect(handle).toHaveAttribute("aria-valuenow", "1040");
    fireEvent.doubleClick(handle);
    expect(width()).toBe(DEFAULT_CHAT_WIDTH);
  });

  it.each([["garbage"], ["-1"], ["10"]])("ignores an invalid saved width %j", (saved) => {
    localStorage.setItem(KEY, saved);
    setup();
    expect(width()).toBe(DEFAULT_CHAT_WIDTH);
  });

  it("keeps the width in memory when storage is full (F1)", () => {
    const { handle } = setup();
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    expect(width()).toBe(DEFAULT_CHAT_WIDTH + 24);
    setItem.mockRestore();
    fireEvent.doubleClick(handle); // Clears the in-memory fallback.
    expect(localStorage.getItem(KEY)).toBe(String(DEFAULT_CHAT_WIDTH));
  });
});

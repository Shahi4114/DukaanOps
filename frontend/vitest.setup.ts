import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { createElement, forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";
import { afterEach, beforeEach, vi } from "vitest";

/* ------------------------------------------------------------------ */
/* Glisse                                                              */
/* ------------------------------------------------------------------ */
// Glisse draws its glass with SVG filters, canvas and layout measurement that
// jsdom doesn't implement. Tests exercise our components' behaviour, so its
// two components in use become plain, accessible equivalents.
vi.mock("glisse", () => {
  type GlassProps = HTMLAttributes<HTMLDivElement> & { variant?: string; interactive?: boolean; tint?: string };
  const Glass = forwardRef<HTMLDivElement, GlassProps>(function Glass(
    { variant, interactive, tint, ...rest },
    ref,
  ) {
    return createElement("div", {
      ...rest,
      ref,
      "data-glass": variant ?? "",
      "data-interactive": interactive || undefined,
      "data-tint": tint,
    });
  });

  type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
    icon?: ReactNode;
    variant?: string;
    destructive?: boolean;
    tint?: string;
    loading?: boolean;
    size?: string;
  };
  const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
    { icon, variant, destructive, tint, loading, size, children, ...rest },
    ref,
  ) {
    return createElement(
      "button",
      {
        type: "button",
        ...rest,
        ref,
        "data-variant": variant,
        "data-size": size,
        "data-tint": tint,
        "data-destructive": destructive || undefined,
        disabled: rest.disabled || loading,
      },
      icon,
      children,
    );
  });

  return { Glass, Button };
});

/* ------------------------------------------------------------------ */
/* Browser APIs jsdom doesn't have                                     */
/* ------------------------------------------------------------------ */

function installBrowserApis() {
  window.matchMedia = vi.fn((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })) as unknown as typeof window.matchMedia;

  class NoopObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  vi.stubGlobal("ResizeObserver", NoopObserver);
  vi.stubGlobal("IntersectionObserver", NoopObserver);

  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;

  // Pointer capture, used by the split handle.
  const captured = new WeakMap<Element, Set<number>>();
  Element.prototype.setPointerCapture = function (id: number) {
    (captured.get(this) ?? captured.set(this, new Set()).get(this)!).add(id);
  };
  Element.prototype.releasePointerCapture = function (id: number) {
    captured.get(this)?.delete(id);
  };
  Element.prototype.hasPointerCapture = function (id: number) {
    return captured.get(this)?.has(id) ?? false;
  };

  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: vi.fn(() => Promise.resolve()), readText: vi.fn(() => Promise.resolve("")) },
  });

  if (!URL.createObjectURL) URL.createObjectURL = vi.fn(() => "blob:mock");
  if (!URL.revokeObjectURL) URL.revokeObjectURL = vi.fn();
}

/* ------------------------------------------------------------------ */
/* Console guard                                                       */
/* ------------------------------------------------------------------ */
// A test that makes React (or our code) log an error or warning fails, so
// warnings can't pile up unnoticed. A test that expects one calls
// allowConsole() from __tests__/helpers/console.ts.

type ConsoleHit = { level: "error" | "warn"; args: unknown[] };
const consoleHits: ConsoleHit[] = [];
let consoleAllowed = false;

(globalThis as { __allowConsole?: () => void }).__allowConsole = () => {
  consoleAllowed = true;
};

// API route tests run in the node environment (no window, no storage).
const hasDom = typeof window !== "undefined";

beforeEach(() => {
  if (hasDom) {
    localStorage.clear();
    sessionStorage.clear();
    installBrowserApis();
  }

  consoleHits.length = 0;
  consoleAllowed = false;
  vi.spyOn(console, "error").mockImplementation((...args) => void consoleHits.push({ level: "error", args }));
  vi.spyOn(console, "warn").mockImplementation((...args) => void consoleHits.push({ level: "warn", args }));
});

afterEach(() => {
  if (hasDom) cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  if (hasDom) {
    localStorage.clear();
    sessionStorage.clear();
  }

  if (consoleHits.length && !consoleAllowed) {
    const report = consoleHits
      .map((h) => `console.${h.level}: ${h.args.map((a) => (a instanceof Error ? a.message : String(a))).join(" ")}`)
      .join("\n");
    throw new Error(`Unexpected console output during the test:\n${report}`);
  }
});

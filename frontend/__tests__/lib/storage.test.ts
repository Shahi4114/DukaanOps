import { vi } from "vitest";
import {
  loadConversations,
  loadFiles,
  removeFiles,
  safeGetItem,
  safeRemoveItem,
  safeSetItem,
  saveConversations,
  saveFiles,
} from "@/lib/storage";
import type { Conversation } from "@/types/chat";

const KEY = "quickops-ai:conversations";
const conv = (id: string, extra: Partial<Conversation> = {}): Conversation => ({
  id,
  title: `Chat ${id}`,
  messages: [
    { id: `${id}-u`, role: "user", content: "hi", createdAt: "2026-12-01T10:00:00.000Z" },
    { id: `${id}-a`, role: "assistant", content: "hello", createdAt: "2026-12-01T10:00:01.000Z" },
  ],
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:01.000Z",
  ...extra,
});

const quotaError = () => new DOMException("The quota has been exceeded.", "QuotaExceededError");

describe("conversations round trip", () => {
  it("saves and loads conversations unchanged", () => {
    const data = [conv("a"), conv("b")];
    expect(saveConversations(data)).toBe(true);
    expect(loadConversations()).toEqual(data);
  });

  it("never persists a reply as still pending", () => {
    const c = conv("a");
    c.messages[1].pending = true;
    saveConversations([c]);
    expect(localStorage.getItem(KEY)).not.toContain("pending");
    expect(loadConversations()[0].messages[1].pending).toBeUndefined();
  });

  it("returns [] when nothing is stored", () => {
    expect(loadConversations()).toEqual([]);
  });
});

describe("F2: corrupted or unexpected stored data", () => {
  it.each([
    ["invalid JSON", "{not json"],
    ["an object", '{"id":"a"}'],
    ["null", "null"],
    ["a string", '"hello"'],
    ["a number", "42"],
  ])("falls back to [] for %s", (_label, raw) => {
    localStorage.setItem(KEY, raw);
    expect(loadConversations()).toEqual([]);
  });

  it("drops invalid conversations and keeps the valid ones", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify([conv("good"), null, 7, "x", { id: "no-messages" }, { messages: [] }, { id: "", messages: [] }]),
    );
    expect(loadConversations().map((c) => c.id)).toEqual(["good"]);
  });

  it("drops invalid messages and keeps the conversation", () => {
    const c = conv("a") as unknown as { messages: unknown[] };
    c.messages.push(
      { id: "x", role: "system", content: "s" },
      { id: "y", role: "user" },
      { role: "user", content: "no id" },
      "junk",
    );
    localStorage.setItem(KEY, JSON.stringify([c]));
    expect(loadConversations()[0].messages.map((m) => m.id)).toEqual(["a-u", "a-a"]);
  });

  it("fills in fields missing from older saved data", () => {
    localStorage.setItem(KEY, JSON.stringify([{ id: "old", messages: [{ id: "m", role: "user", content: "hi" }] }]));
    const [c] = loadConversations();
    expect(c.title).toBe("New chat");
    expect(typeof c.createdAt).toBe("string");
    expect(c.updatedAt).toBe(c.createdAt);
    expect(typeof c.messages[0].createdAt).toBe("string");
  });

  it("keeps only valid fileOps on a message", () => {
    const c = conv("a");
    (c.messages[1] as unknown as { fileOps: unknown[] }).fileOps = [
      { path: "index.html", action: "created" },
      { path: "x", action: "deleted" },
      { action: "updated" },
    ];
    localStorage.setItem(KEY, JSON.stringify([c]));
    expect(loadConversations()[0].messages[1].fileOps).toEqual([{ path: "index.html", action: "created" }]);
  });

  it("drops duplicate conversation ids, keeping the first", () => {
    localStorage.setItem(KEY, JSON.stringify([conv("a", { title: "first" }), conv("a", { title: "second" })]));
    expect(loadConversations()).toHaveLength(1);
    expect(loadConversations()[0].title).toBe("first");
  });
});

describe("F1: storage that is full or blocked", () => {
  it("saveConversations reports failure instead of throwing when the quota is exceeded", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw quotaError();
    });
    expect(() => saveConversations([conv("a")])).not.toThrow();
    expect(saveConversations([conv("a")])).toBe(false);
  });

  it("saveFiles reports failure instead of throwing when the quota is exceeded", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw quotaError();
    });
    expect(saveFiles("a", { "index.html": "x" })).toBe(false);
  });

  it("reads fall back safely when storage access itself throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    expect(loadConversations()).toEqual([]);
    expect(loadFiles("a")).toEqual({});
    expect(safeGetItem("k")).toBeNull();
  });

  it("removing never throws", () => {
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    expect(() => safeRemoveItem("k")).not.toThrow();
    expect(() => removeFiles("a")).not.toThrow();
  });

  it("safeSetItem reports success", () => {
    expect(safeSetItem("k", "v")).toBe(true);
    expect(localStorage.getItem("k")).toBe("v");
  });
});

describe("builder files", () => {
  it("round-trips files per conversation", () => {
    saveFiles("a", { "index.html": "<h1>A</h1>" });
    saveFiles("b", { "index.html": "<h1>B</h1>" });
    expect(loadFiles("a")).toEqual({ "index.html": "<h1>A</h1>" });
    expect(loadFiles("b")).toEqual({ "index.html": "<h1>B</h1>" });
  });

  it("removes the entry when saving no files, and on removeFiles", () => {
    saveFiles("a", { x: "1" });
    saveFiles("a", {});
    expect(localStorage.getItem("quickops-ai:files:a")).toBeNull();
    saveFiles("a", { x: "1" });
    removeFiles("a");
    expect(loadFiles("a")).toEqual({});
  });

  it.each([
    ["invalid JSON", "{"],
    ["an array", '["a"]'],
    ["null", "null"],
  ])("falls back to {} for %s", (_l, raw) => {
    localStorage.setItem("quickops-ai:files:a", raw);
    expect(loadFiles("a")).toEqual({});
  });

  it("drops non-string file contents", () => {
    localStorage.setItem("quickops-ai:files:a", JSON.stringify({ "ok.html": "x", "bad.js": 5, "n.css": null }));
    expect(loadFiles("a")).toEqual({ "ok.html": "x" });
  });
});

describe("secret exposure", () => {
  it("stores only chat content, files and UI settings under the app's own keys", () => {
    saveConversations([conv("a")]);
    saveFiles("a", { "index.html": "x" });
    for (let i = 0; i < localStorage.length; i++) expect(localStorage.key(i)).toMatch(/^quickops-ai:/);
    const dump = JSON.stringify({ ...localStorage });
    expect(dump).not.toMatch(/AI_BACKEND_URL|api[_-]?key|secret|token|password|bearer/i);
  });
});

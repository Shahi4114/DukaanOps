import { act, renderHook, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import { useChat } from "@/hooks/useChat";
import { MAX_PROMPT_CHARS } from "@/lib/limits";
import type { Conversation } from "@/types/chat";
import { bodyOf, errorResponse, mockFetch, streamResponse } from "../helpers/streams";

const KEY = "quickops-ai:conversations";
const stored = (): Conversation[] => JSON.parse(localStorage.getItem(KEY) ?? "[]");
const seed = (convs: Conversation[]) => localStorage.setItem(KEY, JSON.stringify(convs));
const conv = (id: string, content = "earlier"): Conversation => ({
  id,
  title: `Chat ${id}`,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  messages: [
    { id: `${id}-u`, role: "user", content, createdAt: "2026-12-01T10:00:00.000Z" },
    { id: `${id}-a`, role: "assistant", content: "reply", createdAt: "2026-12-01T10:00:01.000Z" },
  ],
});

async function mount() {
  const hook = renderHook(() => useChat());
  await waitFor(() => expect(hook.result.current.hasLoaded).toBe(true));
  return hook;
}

/** Resolves when the hook finishes the reply. */
const send = (hook: Awaited<ReturnType<typeof mount>>, text: string) =>
  act(() => hook.result.current.sendMessage(text));

describe("useChat: sending", () => {
  it("creates a conversation titled from the prompt and streams the reply into it", async () => {
    mockFetch(() => streamResponse(["Hel", "lo!"]));
    const hook = await mount();
    await send(hook, "  Hi there  ");
    const { active, isStreaming } = hook.result.current;
    expect(isStreaming).toBe(false);
    expect(active?.title).toBe("Hi there");
    expect(active?.messages.map((m) => [m.role, m.content, !!m.pending])).toEqual([
      ["user", "Hi there", false],
      ["assistant", "Hello!", false],
    ]);
  });

  it.each(["", "   ", "\n\t "])("ignores an empty prompt %j", async (text) => {
    const fetch = mockFetch(() => streamResponse(["x"]));
    const hook = await mount();
    await send(hook, text);
    expect(fetch).not.toHaveBeenCalled();
    expect(hook.result.current.conversations).toEqual([]);
  });

  it("ignores a prompt over the length limit", async () => {
    const fetch = mockFetch(() => streamResponse(["x"]));
    const hook = await mount();
    await send(hook, "x".repeat(MAX_PROMPT_CHARS + 1));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends the whole history on a follow-up, leaving out failed replies", async () => {
    seed([
      {
        ...conv("a"),
        messages: [
          ...conv("a").messages,
          { id: "e", role: "assistant", content: "Something went wrong", createdAt: "2026-12-01T10:00:02Z", error: true },
        ],
      },
    ]);
    const fetch = mockFetch(() => streamResponse(["ok"]));
    const hook = await mount();
    await send(hook, "follow up");
    expect(bodyOf(fetch.mock.calls[0])).toEqual({
      messages: [
        { role: "user", content: "earlier" },
        { role: "assistant", content: "reply" },
        { role: "user", content: "follow up" },
      ],
    });
  });

  it("ignores a second send while a reply is streaming (no double submit)", async () => {
    let release!: () => void;
    const fetch = mockFetch(
      () => new Promise<Response>((r) => (release = () => r(streamResponse(["done"])))),
    );
    const hook = await mount();
    let first!: Promise<void>;
    act(() => {
      first = hook.result.current.sendMessage("one");
    });
    await waitFor(() => expect(hook.result.current.isStreaming).toBe(true));
    await act(() => hook.result.current.sendMessage("two"));
    expect(fetch).toHaveBeenCalledTimes(1);
    await act(async () => {
      release();
      await first;
    });
    expect(hook.result.current.active?.messages).toHaveLength(2);
  });
});

describe("useChat: failures and stopping", () => {
  it("shows the server's error in the reply and marks it failed", async () => {
    mockFetch(() => errorResponse(502, "Could not reach the AI backend."));
    const hook = await mount();
    await send(hook, "hi");
    const reply = hook.result.current.active!.messages[1];
    expect(reply).toMatchObject({ error: true, pending: false });
    expect(reply.content).toBe("Something went wrong: Could not reach the AI backend.");
  });

  it("keeps the partial reply when the stream drops", async () => {
    mockFetch(() => streamResponse(["half an ans"], { failWith: new TypeError("network error") }));
    const hook = await mount();
    await send(hook, "hi");
    expect(hook.result.current.active!.messages[1]).toMatchObject({
      error: true,
      content: "Something went wrong: network error",
    });
  });

  it("stop() keeps what streamed so far, without an error", async () => {
    mockFetch(() => streamResponse(["partial "], { hang: true }));
    const hook = await mount();
    let done!: Promise<void>;
    act(() => {
      done = hook.result.current.sendMessage("hi");
    });
    await waitFor(() => expect(hook.result.current.active?.messages[1].content).toBe("partial "));
    await act(async () => {
      hook.result.current.stop();
      await done;
    });
    expect(hook.result.current.active!.messages[1]).toMatchObject({ content: "partial ", error: false, pending: false });
    expect(hook.result.current.isStreaming).toBe(false);
  });

  it("stop() before any text arrives says Stopped", async () => {
    mockFetch(() => streamResponse([], { hang: true }));
    const hook = await mount();
    let done!: Promise<void>;
    act(() => {
      done = hook.result.current.sendMessage("hi");
    });
    await waitFor(() => expect(hook.result.current.isStreaming).toBe(true));
    await act(async () => {
      hook.result.current.stop();
      await done;
    });
    expect(hook.result.current.active!.messages[1].content).toBe("_Stopped._");
  });

  it("switching chats mid-stream stops the reply and leaves the other chat untouched", async () => {
    seed([conv("other")]);
    mockFetch(() => streamResponse(["streaming"], { hang: true }));
    const hook = await mount();
    act(() => hook.result.current.newChat());
    let done!: Promise<void>;
    act(() => {
      done = hook.result.current.sendMessage("new question");
    });
    await waitFor(() => expect(hook.result.current.isStreaming).toBe(true));
    const newId = hook.result.current.activeId!;
    await act(async () => {
      hook.result.current.selectChat("other");
      await done;
    });
    const { conversations, activeId } = hook.result.current;
    expect(activeId).toBe("other");
    expect(conversations.find((c) => c.id === "other")).toEqual(conv("other"));
    expect(conversations.find((c) => c.id === newId)!.messages[1]).toMatchObject({ pending: false, error: false });
  });
});

describe("useChat: persistence", () => {
  it("first mount restores saved chats and does not overwrite them", async () => {
    seed([conv("a"), conv("b")]);
    const before = localStorage.getItem(KEY);
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const hook = await mount();
    expect(hook.result.current.conversations.map((c) => c.id)).toEqual(["a", "b"]);
    expect(hook.result.current.activeId).toBe("a");
    // Any write after loading must carry the same data.
    for (const [key, value] of setItem.mock.calls) if (key === KEY) expect(JSON.parse(value)).toEqual(JSON.parse(before!));
  });

  it("a conversation survives a remount", async () => {
    mockFetch(() => streamResponse(["remembered"]));
    const first = await mount();
    await send(first, "remember me");
    first.unmount();
    const second = await mount();
    expect(second.result.current.active?.messages.map((m) => m.content)).toEqual(["remember me", "remembered"]);
  });

  it("recovers from corrupted saved data", async () => {
    localStorage.setItem(KEY, "{corrupt");
    const hook = await mount();
    expect(hook.result.current.conversations).toEqual([]);
  });

  it("keeps working when storage is full (QuotaExceededError)", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    mockFetch(() => streamResponse(["still works"]));
    const hook = await mount();
    await send(hook, "hi");
    expect(hook.result.current.active?.messages[1].content).toBe("still works");
  });

  it("renames, trims and refuses blank titles", async () => {
    seed([conv("a")]);
    const hook = await mount();
    act(() => hook.result.current.renameChat("a", "  New name  "));
    expect(hook.result.current.conversations[0].title).toBe("New name");
    act(() => hook.result.current.renameChat("a", "   "));
    expect(hook.result.current.conversations[0].title).toBe("New name");
    await waitFor(() => expect(stored()[0].title).toBe("New name"));
  });

  it("delete removes the chat and its files from storage", async () => {
    seed([conv("a"), conv("b")]);
    localStorage.setItem("quickops-ai:files:a", JSON.stringify({ "index.html": "x" }));
    const hook = await mount();
    act(() => hook.result.current.deleteChat("a"));
    expect(hook.result.current.activeId).toBeNull();
    await waitFor(() => expect(stored().map((c) => c.id)).toEqual(["b"]));
    expect(localStorage.getItem("quickops-ai:files:a")).toBeNull();
  });
});

describe("useChat: builder mode", () => {
  const site = '<file path="index.html"><h1>Hi</h1></file>';

  it("posts the builder payload and applies <file> blocks as they stream", async () => {
    const fetch = mockFetch((url) =>
      String(url).includes("website-files") ? Response.json({ files: {} }) : streamResponse([site.slice(0, 20), site.slice(20)]),
    );
    const hook = await mount();
    act(() => hook.result.current.setMode("builder"));
    await send(hook, "A site");
    const builderCall = fetch.mock.calls.find(([u]) => u === "/api/website-builder")!;
    expect(bodyOf(builderCall)).toEqual({
      prompt: "A site",
      fileTree: [],
      activeFiles: {},
      messages: [{ role: "user", content: "A site" }],
    });
    expect(hook.result.current.files).toEqual({ "index.html": "<h1>Hi</h1>" });
    expect(hook.result.current.active!.messages[1].fileOps).toEqual([{ path: "index.html", action: "created" }]);
    expect(hook.result.current.previewHtml).toContain("<h1>Hi</h1>");
    expect(JSON.parse(localStorage.getItem(`quickops-ai:files:${hook.result.current.activeId}`)!)).toEqual({
      "index.html": "<h1>Hi</h1>",
    });
  });

  it("sends earlier builder replies as summaries, with the files in activeFiles", async () => {
    const fetch = mockFetch((url) =>
      String(url).includes("website-files") ? Response.json({ files: {} }) : streamResponse([site]),
    );
    const hook = await mount();
    act(() => hook.result.current.setMode("builder"));
    await send(hook, "first");
    await send(hook, "second");
    const calls = fetch.mock.calls.filter(([u]) => u === "/api/website-builder");
    const body = bodyOf(calls[1]);
    expect(body.activeFiles).toEqual({ "index.html": "<h1>Hi</h1>" });
    expect(body.messages[1].content).not.toContain("<file");
  });

  it("uses the files the agent wrote to disk when the reply has no blocks", async () => {
    mockFetch((url) =>
      String(url).includes("website-files")
        ? Response.json({ files: { "index.html": "<p>disk</p>" } })
        : streamResponse(["I built your site."]),
    );
    const hook = await mount();
    act(() => hook.result.current.setMode("builder"));
    await send(hook, "A site");
    expect(hook.result.current.files).toEqual({ "index.html": "<p>disk</p>" });
    expect(hook.result.current.active!.messages[1].fileOps).toEqual([{ path: "index.html", action: "created" }]);
  });

  it("polls generated_websites/ while the agent works", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const files = vi.fn(() => Response.json({ files: { "index.html": "<p>wip</p>" } }));
    mockFetch((url) =>
      String(url).includes("website-files")
        ? files()
        : streamResponse([{ delayMs: 0 }, "working"], { hang: true }),
    );
    const hook = await mount();
    act(() => hook.result.current.setMode("builder"));
    let done!: Promise<void>;
    act(() => {
      done = hook.result.current.sendMessage("A site");
    });
    await act(() => vi.advanceTimersByTimeAsync(2600));
    expect(files).toHaveBeenCalled();
    expect(hook.result.current.files).toEqual({ "index.html": "<p>wip</p>" });
    await act(async () => {
      hook.result.current.stop();
      await done;
    });
  });

  it("ignores a files endpoint that fails (e.g. 404 outside development)", async () => {
    mockFetch((url) =>
      String(url).includes("website-files") ? errorResponse(404, "Not found") : streamResponse(["Done."]),
    );
    const hook = await mount();
    act(() => hook.result.current.setMode("builder"));
    await send(hook, "A site");
    expect(hook.result.current.files).toEqual({});
    expect(hook.result.current.active!.messages[1].content).toBe("Done.");
    expect(hook.result.current.active!.messages[1].error).toBeFalsy();
  });
});

import { vi } from "vitest";
import {
  fetchGeneratedFiles,
  RequestTooLargeError,
  streamChat,
  streamRequest,
  StreamTimeoutError,
  streamWebsiteBuilder,
} from "@/lib/api";
import { BUILDER_IDLE_TIMEOUT_MS, CHAT_IDLE_TIMEOUT_MS, MAX_REQUEST_BYTES } from "@/lib/limits";
import { bodyOf, errorResponse, mockFetch, splitBytes, streamResponse } from "../helpers/streams";

describe("streamRequest: chunk assembly", () => {
  it("calls onToken for every chunk and resolves with the whole reply", async () => {
    mockFetch(() => streamResponse(["Hel", "lo, ", "world"]));
    const tokens: string[] = [];
    await expect(streamRequest("/x", {}, (t) => tokens.push(t))).resolves.toBe("Hello, world");
    expect(tokens).toEqual(["Hel", "lo, ", "world"]);
  });

  it("reassembles multi-byte UTF-8 characters split across chunks", async () => {
    const text = "Café ☕ 日本 👋🏽!";
    // Cut through the middle of é, ☕, 日 and the emoji's bytes.
    mockFetch(() => streamResponse(splitBytes(text, [4, 8, 11, 14, 18, 22])));
    const reply = await streamRequest("/x", {}, () => {});
    expect(reply).toBe(text);
    expect(reply).not.toContain("\uFFFD");
  });

  it("flushes a trailing incomplete character instead of dropping it", async () => {
    const bytes = new TextEncoder().encode("ok☕");
    mockFetch(() => streamResponse([bytes.slice(0, bytes.length - 1)]));
    const tokens: string[] = [];
    const reply = await streamRequest("/x", {}, (t) => tokens.push(t));
    expect(reply).toBe("ok\uFFFD");
    expect(tokens.join("")).toBe(reply);
  });

  it("handles a byte-by-byte slow stream", async () => {
    const text = "slow ✓";
    const bytes = new TextEncoder().encode(text);
    mockFetch(() => streamResponse([...bytes].map((b) => new Uint8Array([b]))));
    await expect(streamRequest("/x", {}, () => {})).resolves.toBe(text);
  });

  it("resolves with an empty string for an empty body", async () => {
    mockFetch(() => streamResponse([]));
    await expect(streamRequest("/x", {}, () => {})).resolves.toBe("");
  });
});

describe("streamRequest: request", () => {
  it("POSTs the body as JSON", async () => {
    const fetch = mockFetch(() => streamResponse(["ok"]));
    await streamRequest("/api/x", { a: 1 }, () => {});
    expect(fetch).toHaveBeenCalledWith("/api/x", expect.objectContaining({ method: "POST" }));
    expect(bodyOf(fetch.mock.calls[0])).toEqual({ a: 1 });
  });

  it("serialises control characters, quotes and raw HTML in prompts into valid JSON", async () => {
    const fetch = mockFetch(() => streamResponse(["ok"]));
    const nasty = 'quote " backslash \\ nul \u0000 bell \u0007 newline \n tab \t <script>alert(1)</script> \u2028 💥';
    await streamRequest("/x", { prompt: nasty }, () => {});
    expect(bodyOf(fetch.mock.calls[0]).prompt).toBe(nasty);
  });

  it("refuses to send a body over the 1 MB cap, without calling fetch", async () => {
    const fetch = mockFetch(() => streamResponse(["ok"]));
    const big = "x".repeat(MAX_REQUEST_BYTES);
    await expect(streamRequest("/x", { big }, () => {})).rejects.toBeInstanceOf(RequestTooLargeError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("counts bytes, not characters, against the cap", async () => {
    mockFetch(() => streamResponse(["ok"]));
    // 300k three-byte characters: under 1M characters, over 1 MB.
    await expect(streamRequest("/x", { s: "☕".repeat(350_000) }, () => {})).rejects.toBeInstanceOf(RequestTooLargeError);
  });
});

describe("streamRequest: failures", () => {
  it.each([
    [400, "Body must be { messages: [...] }"],
    [413, "Request body too large (max 1024 KB)."],
    [502, "Could not reach the AI backend."],
  ])("rejects with the server's message on HTTP %i", async (status, text) => {
    mockFetch(() => errorResponse(status, text));
    await expect(streamRequest("/x", {}, () => {})).rejects.toThrow(text);
  });

  it("falls back to the status code when the error has no body", async () => {
    mockFetch(() => errorResponse(500));
    await expect(streamRequest("/x", {}, () => {})).rejects.toThrow("Request failed (500)");
  });

  it("rejects when the network fails", async () => {
    mockFetch(() => {
      throw new TypeError("Failed to fetch");
    });
    await expect(streamRequest("/x", {}, () => {})).rejects.toThrow("Failed to fetch");
  });

  it("rejects on a mid-stream drop, after delivering what arrived", async () => {
    mockFetch(() => streamResponse(["part one, "], { failWith: new TypeError("network error") }));
    const tokens: string[] = [];
    await expect(streamRequest("/x", {}, (t) => tokens.push(t))).rejects.toThrow("network error");
    expect(tokens).toEqual(["part one, "]);
  });
});

describe("streamRequest: cancellation", () => {
  it("aborts the fetch when the caller's signal aborts", async () => {
    let fetchSignal: AbortSignal | undefined;
    mockFetch((_url, init) => {
      fetchSignal = init?.signal ?? undefined;
      return streamResponse(["a"], { hang: true });
    });
    const caller = new AbortController();
    const done = streamRequest("/x", {}, () => caller.abort(), caller.signal);
    await expect(done).rejects.toThrow(/abort/i);
    expect(fetchSignal?.aborted).toBe(true);
  });

  it("rejects straight away when the signal is already aborted", async () => {
    const fetch = mockFetch(() => streamResponse(["never"]));
    const caller = new AbortController();
    caller.abort();
    await expect(streamRequest("/x", {}, () => {}, caller.signal)).rejects.toThrow(/abort/i);
    expect(fetch.mock.calls[0]?.[1]?.signal?.aborted ?? true).toBe(true);
  });

  it("stops listening to the caller's signal afterwards", async () => {
    mockFetch(() => streamResponse(["ok"]));
    const caller = new AbortController();
    const remove = vi.spyOn(caller.signal, "removeEventListener");
    await streamRequest("/x", {}, () => {}, caller.signal);
    expect(remove).toHaveBeenCalledWith("abort", expect.any(Function));
  });
});

describe("streamRequest: idle timeout", () => {
  beforeEach(() => vi.useFakeTimers());

  it("times out a stream that goes quiet", async () => {
    mockFetch(() => streamResponse(["first"], { hang: true }));
    const done = streamRequest("/x", {}, () => {}, undefined, { idleTimeoutMs: 1000 });
    const check = expect(done).rejects.toBeInstanceOf(StreamTimeoutError);
    await vi.advanceTimersByTimeAsync(1001);
    await check;
  });

  it("times out while waiting for the response headers", async () => {
    mockFetch(
      (_url, init) =>
        new Promise<Response>((_, reject) =>
          init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))),
        ),
    );
    const done = streamRequest("/x", {}, () => {}, undefined, { idleTimeoutMs: 500 });
    const check = expect(done).rejects.toThrow("no data for 1s");
    await vi.advanceTimersByTimeAsync(501);
    await check;
  });

  it("does not time out a slow stream that keeps sending", async () => {
    mockFetch(() => streamResponse(["a", { delayMs: 800 }, "b", { delayMs: 800 }, "c"]));
    const done = streamRequest("/x", {}, () => {}, undefined, { idleTimeoutMs: 1000 });
    await vi.advanceTimersByTimeAsync(2000);
    await expect(done).resolves.toBe("abc");
  });

  it("can be turned off", async () => {
    mockFetch(() => streamResponse(["a", { delayMs: 10 * 60_000 }, "b"]));
    const done = streamRequest("/x", {}, () => {}, undefined, { idleTimeoutMs: 0 });
    await vi.advanceTimersByTimeAsync(10 * 60_000 + 1);
    await expect(done).resolves.toBe("ab");
  });

  it("uses a 60 s default for chat", async () => {
    mockFetch(() => streamResponse([], { hang: true }));
    const done = streamChat([{ role: "user", content: "hi" }], () => {});
    const check = expect(done).rejects.toBeInstanceOf(StreamTimeoutError);
    await vi.advanceTimersByTimeAsync(CHAT_IDLE_TIMEOUT_MS + 1);
    await check;
  });

  it("gives the website builder 5 minutes, since its agent works silently first", async () => {
    mockFetch(() => streamResponse([{ delayMs: 120_000 }, "done"]));
    const payload = { prompt: "p", fileTree: [], activeFiles: {}, messages: [] };
    const done = streamWebsiteBuilder(payload, () => {});
    await vi.advanceTimersByTimeAsync(120_001);
    await expect(done).resolves.toBe("done");

    mockFetch(() => streamResponse([], { hang: true }));
    const stuck = streamWebsiteBuilder(payload, () => {});
    const check = expect(stuck).rejects.toBeInstanceOf(StreamTimeoutError);
    await vi.advanceTimersByTimeAsync(BUILDER_IDLE_TIMEOUT_MS + 1);
    await check;
  });
});

describe("endpoints", () => {
  it("streamChat posts { messages } to /api/chat", async () => {
    const fetch = mockFetch(() => streamResponse(["ok"]));
    await streamChat([{ role: "user", content: "hi" }], () => {});
    expect(fetch.mock.calls[0][0]).toBe("/api/chat");
    expect(bodyOf(fetch.mock.calls[0])).toEqual({ messages: [{ role: "user", content: "hi" }] });
  });

  it("streamWebsiteBuilder posts the builder payload to /api/website-builder", async () => {
    const fetch = mockFetch(() => streamResponse(["ok"]));
    const payload = { prompt: "p", fileTree: ["a"], activeFiles: { a: "1" }, messages: [] };
    await streamWebsiteBuilder(payload, () => {});
    expect(fetch.mock.calls[0][0]).toBe("/api/website-builder");
    expect(bodyOf(fetch.mock.calls[0])).toEqual(payload);
  });

  it("fetchGeneratedFiles returns the files, {} when there are none, and throws on errors", async () => {
    mockFetch(() => Response.json({ files: { "index.html": "x" } }));
    await expect(fetchGeneratedFiles()).resolves.toEqual({ "index.html": "x" });
    mockFetch(() => Response.json({}));
    await expect(fetchGeneratedFiles()).resolves.toEqual({});
    mockFetch(() => errorResponse(404, "Not found"));
    await expect(fetchGeneratedFiles()).rejects.toThrow("(404)");
  });
});

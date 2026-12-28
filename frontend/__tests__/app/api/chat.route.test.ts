// @vitest-environment node
import { vi } from "vitest";
import { POST } from "@/app/api/chat/route";
import { MAX_REQUEST_BYTES } from "@/lib/limits";

const req = (body: unknown) =>
  new Request("http://localhost/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const ok = { messages: [{ role: "user", content: "hi" }] };

describe("POST /api/chat: validation", () => {
  it.each([
    ["no messages", {}],
    ["an empty list", { messages: [] }],
    ["messages not an array", { messages: "hi" }],
    ["an unknown role", { messages: [{ role: "system", content: "x" }] }],
    ["non-string content", { messages: [{ role: "user", content: 5 }] }],
    ["a null message", { messages: [null] }],
  ])("returns 400 for %s", async (_l, body) => {
    expect((await POST(req(body))).status).toBe(400);
  });

  it("returns 400 for invalid JSON", async () => {
    expect((await POST(req("{bad"))).status).toBe(400);
  });

  it("returns 413 for a body over 1 MB", async () => {
    const res = await POST(req({ messages: [{ role: "user", content: "x".repeat(MAX_REQUEST_BYTES) }] }));
    expect(res.status).toBe(413);
  });
});

describe("POST /api/chat: forwarding", () => {
  beforeEach(() => vi.stubEnv("AI_BACKEND_URL", "http://backend.test/"));

  it("forwards { messages } to AI_BACKEND_URL and streams the reply back", async () => {
    const fetch = vi.fn(async () => new Response("streamed reply", { headers: { "content-type": "text/plain" } }));
    vi.stubGlobal("fetch", fetch);
    const res = await POST(req(ok));
    expect(fetch).toHaveBeenCalledWith("http://backend.test/", expect.objectContaining({ method: "POST" }));
    expect(JSON.parse(String((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual(ok);
    expect(res.headers.get("content-type")).toMatch(/text\/plain/);
    expect(await res.text()).toBe("streamed reply");
  });

  it("unwraps a JSON reply", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ reply: "from json" })));
    expect(await (await POST(req(ok))).text()).toBe("from json");
  });

  it("turns a backend error into 502 with its message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("model overloaded", { status: 503 })));
    const res = await POST(req(ok));
    expect(res.status).toBe(502);
    expect(await res.text()).toBe("model overloaded");
  });

  it("returns 502 when the backend can't be reached", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("ECONNREFUSED"))));
    const res = await POST(req(ok));
    expect(res.status).toBe(502);
    expect(await res.text()).toBe("Could not reach the AI backend.");
  });
});

describe("POST /api/chat: without a backend", () => {
  it("streams a mock reply", async () => {
    vi.stubEnv("AI_BACKEND_URL", "");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    vi.useFakeTimers();
    const res = await POST(req(ok));
    const text = res.text();
    await vi.runAllTimersAsync();
    expect(await text).toMatch(/mock reply/);
    expect(fetch).not.toHaveBeenCalled();
  });
});

// @vitest-environment node
import { vi } from "vitest";
import { POST } from "@/app/api/website-builder/route";
import { applyBuilderOutput } from "@/lib/builder";

const req = (body: unknown) =>
  new Request("http://localhost/api/website-builder", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const valid = { prompt: "A bakery site", fileTree: [], activeFiles: {}, messages: [{ role: "user", content: "A bakery site" }] };

describe("POST /api/website-builder: validation", () => {
  it.each([
    ["no prompt", { ...valid, prompt: undefined }],
    ["a blank prompt", { ...valid, prompt: "   " }],
    ["a non-array fileTree", { ...valid, fileTree: "index.html" }],
    ["non-string fileTree entries", { ...valid, fileTree: [1] }],
    ["non-string file contents", { ...valid, activeFiles: { "a.html": 1 } }],
    ["activeFiles missing", { ...valid, activeFiles: undefined }],
    ["malformed messages", { ...valid, messages: [{ role: "hacker", content: "x" }] }],
  ])("returns 400 for %s", async (_l, body) => {
    expect((await POST(req(body))).status).toBe(400);
  });

  it("accepts a request without messages", async () => {
    vi.stubEnv("AI_BACKEND_URL", "http://backend.test");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("ok")));
    const noMessages: Partial<typeof valid> = { ...valid };
    delete noMessages.messages;
    expect((await POST(req(noMessages))).status).toBe(200);
  });

  it("returns 413 when the files push the body over 1 MB", async () => {
    const res = await POST(req({ ...valid, activeFiles: { "big.js": "x".repeat(1024 * 1024) } }));
    expect(res.status).toBe(413);
  });
});

describe("POST /api/website-builder: forwarding", () => {
  it.each(["http://backend.test", "http://backend.test/", "http://backend.test///"])(
    "joins %s and /website-builder without doubling slashes",
    async (base) => {
      vi.stubEnv("AI_BACKEND_URL", base);
      const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => new Response("ok"));
      vi.stubGlobal("fetch", fetch);
      await POST(req(valid));
      expect(fetch.mock.calls[0][0]).toBe("http://backend.test/website-builder");
    },
  );

  it("passes the stream through unbuffered", async () => {
    vi.stubEnv("AI_BACKEND_URL", "http://backend.test");
    const upstream = new ReadableStream({ start: (c) => (c.enqueue(new TextEncoder().encode("chunk")), c.close()) });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(upstream)));
    const res = await POST(req(valid));
    expect(res.body).toBe(upstream);
    expect(res.headers.get("cache-control")).toMatch(/no-transform/);
    expect(res.headers.get("x-accel-buffering")).toBe("no");
  });

  it("returns 502 for backend errors and unreachable backends", async () => {
    vi.stubEnv("AI_BACKEND_URL", "http://backend.test");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    const res = await POST(req(valid));
    expect(res.status).toBe(502);
    expect(await res.text()).toBe("AI backend error (500)");

    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("down"))));
    expect((await POST(req(valid))).status).toBe(502);
  });
});

describe("POST /api/website-builder: mock mode", () => {
  beforeEach(() => {
    vi.stubEnv("AI_BACKEND_URL", "");
    vi.useFakeTimers();
  });

  const run = async (body: unknown) => {
    const text = (await POST(req(body))).text();
    await vi.runAllTimersAsync();
    return text;
  };

  it("streams a site the builder parser understands", async () => {
    const { files } = applyBuilderOutput({}, await run(valid));
    expect(Object.keys(files).sort()).toEqual(["css/styles.css", "index.html", "js/app.js"]);
  });

  it("streams a patch when the site already exists", async () => {
    const base = applyBuilderOutput({}, await run(valid)).files;
    const { results } = applyBuilderOutput(base, await run({ ...valid, activeFiles: base, fileTree: Object.keys(base) }));
    expect(results).toEqual([{ path: "css/styles.css", action: "updated" }]);
  });

  it("escapes the prompt in the generated HTML", async () => {
    const { files } = applyBuilderOutput({}, await run({ ...valid, prompt: '<script>alert("x")</script>' }));
    expect(files["index.html"]).not.toContain("<script>alert");
    expect(files["index.html"]).toContain("&lt;script&gt;");
  });
});

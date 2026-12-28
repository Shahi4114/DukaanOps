// @vitest-environment node
import { readJsonBody } from "@/lib/server/readJsonBody";
import { MAX_REQUEST_BYTES } from "@/lib/limits";

const post = (body: BodyInit, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/x", { method: "POST", body, headers, duplex: "half" } as RequestInit);

/** A streamed body with no Content-Length, so only the read-time check can catch it. */
const streamed = (bytes: number) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      const chunk = new Uint8Array(64 * 1024).fill(0x20);
      for (let sent = 0; sent < bytes; sent += chunk.length) c.enqueue(chunk);
      c.close();
    },
  });

describe("readJsonBody", () => {
  it("parses a JSON body", async () => {
    const r = await readJsonBody(post('{"a":1}'));
    expect(r).toEqual({ ok: true, data: { a: 1 } });
  });

  it("accepts a body exactly at the limit", async () => {
    const json = JSON.stringify({ s: "x".repeat(100 - 8) });
    expect(json).toHaveLength(100);
    expect((await readJsonBody(post(json), 100)).ok).toBe(true);
  });

  it("refuses an oversize body with 413 from its Content-Length", async () => {
    const r = await readJsonBody(post("{}", { "content-length": String(MAX_REQUEST_BYTES + 1) }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(413);
  });

  it("refuses an oversize streamed body with no Content-Length (enforced while reading)", async () => {
    const r = await readJsonBody(post(streamed(MAX_REQUEST_BYTES + 1)));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.response.status).toBe(413);
      expect(await r.response.text()).toMatch(/too large/);
    }
  });

  it("refuses a body whose Content-Length understates its real size", async () => {
    const r = await readJsonBody(post(streamed(2048), { "content-length": "10" }), 1024);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(413);
  });

  it.each([
    ["invalid JSON", "{nope"],
    ["an empty body", ""],
  ])("returns 400 for %s", async (_l, body) => {
    const r = await readJsonBody(post(body));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(400);
  });

  it("returns 400 when there is no body", async () => {
    const r = await readJsonBody(new Request("http://localhost/api/x", { method: "POST" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(400);
  });
});

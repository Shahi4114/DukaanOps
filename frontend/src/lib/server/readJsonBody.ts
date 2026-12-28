import { MAX_REQUEST_BYTES } from "../limits";

export type JsonBodyResult = { ok: true; data: unknown } | { ok: false; response: Response };

const tooLarge = (limit: number) =>
  new Response(`Request body too large (max ${Math.round(limit / 1024)} KB).`, { status: 413 });

/**
 * Reads a request's JSON body, refusing anything over `limit` bytes with 413.
 * The size is enforced while reading, so a missing or false Content-Length
 * can't get a large body through.
 */
export async function readJsonBody(req: Request, limit = MAX_REQUEST_BYTES): Promise<JsonBodyResult> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) return { ok: false, response: tooLarge(limit) };

  if (!req.body) return { ok: false, response: new Response("Request body is required.", { status: 400 }) };

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel().catch(() => {});
        return { ok: false, response: tooLarge(limit) };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, response: new Response("Could not read request body.", { status: 400 }) };
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }

  try {
    return { ok: true, data: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { ok: false, response: new Response("Request body must be valid JSON.", { status: 400 }) };
  }
}

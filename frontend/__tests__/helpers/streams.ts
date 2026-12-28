import { vi } from "vitest";

/** One piece of a streamed body: text, raw bytes, or a pause before the next piece. */
export type StreamPart = string | Uint8Array | { delayMs: number };

export type StreamOptions = {
  status?: number;
  headers?: Record<string, string>;
  /** Error the stream with this after the parts are sent (a mid-stream drop). */
  failWith?: Error;
  /** Never close the stream after the parts (a hung backend). */
  hang?: boolean;
};

const encoder = new TextEncoder();

/**
 * A Response whose body streams `parts` one chunk at a time, like the
 * backend's text/plain stream.
 */
export function streamResponse(parts: StreamPart[], opts: StreamOptions = {}): Response {
  // Pull-based: a chunk is handed over only when the reader asks for one, so
  // everything before a drop is delivered first (controller.error() would
  // otherwise discard chunks still queued).
  let i = 0;
  const body = new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        while (i < parts.length) {
          const part = parts[i++];
          if (typeof part === "object" && "delayMs" in part) {
            await new Promise((r) => setTimeout(r, part.delayMs));
            continue;
          }
          controller.enqueue(typeof part === "string" ? encoder.encode(part) : part);
          return;
        }
        if (opts.failWith) controller.error(opts.failWith);
        else if (opts.hang) await new Promise(() => {}); // Never resolves: a hung backend.
        else controller.close();
      },
    },
    { highWaterMark: 0 },
  );
  return new Response(body, {
    status: opts.status ?? 200,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...opts.headers },
  });
}

/** Encodes `text` and splits its bytes at the given offsets, e.g. through a multi-byte character. */
export function splitBytes(text: string, offsets: number[]): Uint8Array[] {
  const bytes = encoder.encode(text);
  const cuts = [0, ...offsets.filter((o) => o > 0 && o < bytes.length).sort((a, b) => a - b), bytes.length];
  return cuts.slice(1).map((end, i) => bytes.slice(cuts[i], end));
}

/** A plain-text error response, like the API routes return. */
export const errorResponse = (status: number, text = "") =>
  new Response(text, { status, headers: { "Content-Type": "text/plain" } });

export type FetchHandler = (url: string, init?: RequestInit) => Response | Promise<Response>;

/**
 * Replaces global fetch. The handler gets the URL and init; an abort of the
 * request's signal rejects like the real fetch does.
 */
export function mockFetch(handler: FetchHandler) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const signal = init?.signal;
    if (signal?.aborted) throw abortError(signal);
    const res = await handler(url, init);
    if (!signal || !res.body) return res;

    // Like real fetch: aborting the signal errors the body stream.
    const reader = res.body.getReader();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        signal.addEventListener("abort", () => {
          controller.error(abortError(signal));
          reader.cancel().catch(() => {});
        });
      },
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          if (done) controller.close();
          else controller.enqueue(value);
        } catch (e) {
          controller.error(e);
        }
      },
    });
    return new Response(body, { status: res.status, headers: res.headers });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

function abortError(signal: AbortSignal) {
  return signal.reason instanceof Error ? signal.reason : new DOMException("The operation was aborted.", "AbortError");
}

/** The JSON body a mocked fetch call was made with. */
export const bodyOf = (call: unknown[]) => JSON.parse(String((call[1] as RequestInit).body));

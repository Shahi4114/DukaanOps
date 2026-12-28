import type { ChatRequestMessage, SiteFiles, WebsiteBuilderRequest } from "../types/chat";
import { BUILDER_IDLE_TIMEOUT_MS, CHAT_IDLE_TIMEOUT_MS, MAX_REQUEST_BYTES } from "./limits";

/** Thrown when the stream sends nothing for longer than its idle timeout. */
export class StreamTimeoutError extends Error {
  constructor(public readonly idleMs: number) {
    super(`The AI backend stopped responding (no data for ${Math.round(idleMs / 1000)}s).`);
    this.name = "StreamTimeoutError";
  }
}

/** Thrown before sending when the JSON body is over the API routes' 1 MB cap. */
export class RequestTooLargeError extends Error {
  constructor() {
    super("This request is too large to send (over 1 MB). Start a new chat or remove some files.");
    this.name = "RequestTooLargeError";
  }
}

export type StreamOptions = {
  /**
   * Abort when no data arrives for this long, counted from the request and
   * reset by every chunk. 0 or Infinity turns it off.
   */
  idleTimeoutMs?: number;
};

/**
 * POSTs `body` as JSON to `url` and calls onToken for every chunk of the
 * streamed text reply. Resolves with the full reply text.
 *
 * Rejects with the caller's abort reason when `signal` aborts, with a
 * StreamTimeoutError when the stream goes quiet for `idleTimeoutMs`, and with
 * RequestTooLargeError (without sending) when the body is over 1 MB.
 */
export async function streamRequest(
  url: string,
  body: unknown,
  onToken: (chunk: string) => void,
  signal?: AbortSignal,
  { idleTimeoutMs = CHAT_IDLE_TIMEOUT_MS }: StreamOptions = {},
): Promise<string> {
  const json = JSON.stringify(body);
  if (new TextEncoder().encode(json).byteLength > MAX_REQUEST_BYTES) throw new RequestTooLargeError();

  // One controller for the request: aborted by the caller's signal or by the idle timer.
  const controller = new AbortController();
  const onAbort = () => controller.abort(signal?.reason);
  if (signal?.aborted) onAbort();
  else signal?.addEventListener("abort", onAbort, { once: true });

  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const armTimer = () => {
    if (!idleTimeoutMs || !Number.isFinite(idleTimeoutMs)) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, idleTimeoutMs);
  };

  try {
    armTimer();
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json,
      signal: controller.signal,
    });

    if (!res.ok || !res.body) {
      const detail = await res.text().catch(() => "");
      throw new Error(detail || `Request failed (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let full = "";

    while (true) {
      armTimer();
      const { done, value } = await reader.read();
      if (done) break;
      // stream: true keeps a multi-byte character split across chunks for the next one.
      const chunk = decoder.decode(value, { stream: true });
      if (chunk) {
        full += chunk;
        onToken(chunk);
      }
    }

    // Flush whatever the decoder still holds (a trailing incomplete character
    // becomes U+FFFD instead of disappearing).
    const tail = decoder.decode();
    if (tail) {
      full += tail;
      onToken(tail);
    }

    return full;
  } catch (err) {
    if (timedOut) throw new StreamTimeoutError(idleTimeoutMs);
    throw err;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

/** Streams a normal chat reply from /api/chat. */
export function streamChat(
  messages: ChatRequestMessage[],
  onToken: (chunk: string) => void,
  signal?: AbortSignal,
  options?: StreamOptions,
): Promise<string> {
  return streamRequest("/api/chat", { messages }, onToken, signal, options);
}

/** Streams website-builder output (<file> / <patch> blocks) from /api/website-builder. */
export function streamWebsiteBuilder(
  payload: WebsiteBuilderRequest,
  onToken: (chunk: string) => void,
  signal?: AbortSignal,
  options: StreamOptions = { idleTimeoutMs: BUILDER_IDLE_TIMEOUT_MS },
): Promise<string> {
  return streamRequest("/api/website-builder", payload, onToken, signal, options);
}

/**
 * Reads the website the backend agent wrote to disk (generated_websites/),
 * via /api/website-files.
 */
export async function fetchGeneratedFiles(signal?: AbortSignal): Promise<SiteFiles> {
  const res = await fetch("/api/website-files", { cache: "no-store", signal });
  if (!res.ok) throw new Error(`Couldn't read generated files (${res.status})`);
  const data = (await res.json()) as { files?: SiteFiles };
  return data.files ?? {};
}

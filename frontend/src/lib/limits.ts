/** Shared input bounds, used by the client and the API routes. */

/** Longest prompt the composer will send, in characters. */
export const MAX_PROMPT_CHARS = 50_000;

/** Largest JSON body the API routes accept, in bytes (1 MB). */
export const MAX_REQUEST_BYTES = 1024 * 1024;

/** A stream that sends nothing for this long is treated as dead (chat). */
export const CHAT_IDLE_TIMEOUT_MS = 60_000;

/**
 * The website builder's agent works silently with its tools before it streams
 * anything (a build took 57 s with no output), so it gets a longer allowance.
 */
export const BUILDER_IDLE_TIMEOUT_MS = 300_000;

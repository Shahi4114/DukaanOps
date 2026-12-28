import type { Conversation, FileOpResult, Message, SiteFiles } from "../types/chat";

const KEY = "quickops-ai:conversations";

/* ---------- Safe localStorage access ----------
 * localStorage can be missing (server, some privacy modes), throw on access
 * (SecurityError) or be full (QuotaExceededError). None of that may crash the
 * app: reads fall back to null, writes report failure.
 */

export function safeGetItem(key: string): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Returns false when the value couldn't be stored (quota exceeded, storage blocked). */
export function safeSetItem(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeRemoveItem(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nothing to do: storage is unavailable.
  }
}

function parseJson(raw: string | null): unknown {
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/* ---------- Schema checks ----------
 * Stored data may be corrupt, from an older version, or edited by hand. Keep
 * what's valid and drop the rest rather than letting a bad shape reach React.
 */

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === "string";

function toFileOp(v: unknown): FileOpResult | null {
  if (!isObject(v) || !isString(v.path)) return null;
  if (v.action !== "created" && v.action !== "updated" && v.action !== "failed") return null;
  return { path: v.path, action: v.action, ...(isString(v.reason) ? { reason: v.reason } : {}) };
}

function toMessage(v: unknown): Message | null {
  if (!isObject(v) || !isString(v.id) || !isString(v.content)) return null;
  if (v.role !== "user" && v.role !== "assistant") return null;
  const message: Message = {
    id: v.id,
    role: v.role,
    content: v.content,
    createdAt: isString(v.createdAt) ? v.createdAt : new Date(0).toISOString(),
  };
  if (v.error === true) message.error = true;
  if (Array.isArray(v.fileOps)) {
    message.fileOps = v.fileOps.map(toFileOp).filter((x): x is FileOpResult => x !== null);
  }
  // `pending` is never restored: a reply can't still be streaming after a reload.
  return message;
}

export function toConversation(v: unknown): Conversation | null {
  if (!isObject(v) || !isString(v.id) || !v.id || !Array.isArray(v.messages)) return null;
  const createdAt = isString(v.createdAt) ? v.createdAt : new Date(0).toISOString();
  return {
    id: v.id,
    title: isString(v.title) && v.title.trim() ? v.title : "New chat",
    messages: v.messages.map(toMessage).filter((m): m is Message => m !== null),
    createdAt,
    updatedAt: isString(v.updatedAt) ? v.updatedAt : createdAt,
  };
}

/* ---------- Conversations ---------- */

export function loadConversations(): Conversation[] {
  const data = parseJson(safeGetItem(KEY));
  if (!Array.isArray(data)) return [];
  const seen = new Set<string>();
  return data
    .map(toConversation)
    .filter((c): c is Conversation => c !== null && !seen.has(c.id) && !!seen.add(c.id));
}

/** Returns false when they couldn't be stored; they stay in memory for this session. */
export function saveConversations(conversations: Conversation[]): boolean {
  // Never persist half-streamed replies as pending.
  const clean = conversations.map((c) => ({
    ...c,
    messages: c.messages.map((m) => ({ ...m, pending: undefined })),
  }));
  return safeSetItem(KEY, JSON.stringify(clean));
}

/* ---------- Website builder files, one entry per conversation ---------- */

const filesKey = (conversationId: string) => `quickops-ai:files:${conversationId}`;

export function loadFiles(conversationId: string): SiteFiles {
  const data = parseJson(safeGetItem(filesKey(conversationId)));
  if (!isObject(data)) return {};
  return Object.fromEntries(Object.entries(data).filter((e): e is [string, string] => isString(e[1])));
}

/** Returns false when they couldn't be stored; they stay in memory for this session. */
export function saveFiles(conversationId: string, files: SiteFiles): boolean {
  if (!Object.keys(files).length) {
    safeRemoveItem(filesKey(conversationId));
    return true;
  }
  return safeSetItem(filesKey(conversationId), JSON.stringify(files));
}

export function removeFiles(conversationId: string) {
  safeRemoveItem(filesKey(conversationId));
}

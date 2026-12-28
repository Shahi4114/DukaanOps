import type { Conversation } from "../../types/chat";

export type ConversationGroup = { label: string; items: Conversation[] };

const DAY = 24 * 60 * 60 * 1000;

/** Most recently active first, bucketed by local calendar day of `updatedAt`. */
export function groupConversations(conversations: Conversation[], now = new Date()): ConversationGroup[] {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const buckets: ConversationGroup[] = [
    { label: "Today", items: [] },
    { label: "Yesterday", items: [] },
    { label: "Previous 7 Days", items: [] },
    { label: "Older", items: [] },
  ];

  const sorted = [...conversations].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );

  for (const c of sorted) {
    const t = new Date(c.updatedAt).getTime();
    const i = t >= startOfToday ? 0 : t >= startOfToday - DAY ? 1 : t >= startOfToday - 7 * DAY ? 2 : 3;
    buckets[i].items.push(c);
  }

  return buckets.filter((g) => g.items.length > 0);
}

/** Case-insensitive match on the title or any message in the conversation. */
export function matchesQuery(c: Conversation, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return c.title.toLowerCase().includes(q) || c.messages.some((m) => m.content.toLowerCase().includes(q));
}

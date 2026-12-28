import { groupConversations, matchesQuery } from "@/components/sidebar/groups";
import type { Conversation } from "@/types/chat";

const NOW = new Date(2026, 11, 28, 15, 0); // 28 Dec 2026, 15:00 local
const at = (daysAgo: number, hour = 12) => new Date(2026, 11, 28 - daysAgo, hour).toISOString();
const conv = (id: string, updatedAt: string, content = ""): Conversation => ({
  id,
  title: id,
  createdAt: updatedAt,
  updatedAt,
  messages: content ? [{ id: "m", role: "user", content, createdAt: updatedAt }] : [],
});

describe("groupConversations", () => {
  it("buckets by calendar day and sorts newest first within each group", () => {
    const groups = groupConversations(
      [
        conv("older", at(30)),
        conv("today-early", at(0, 1)),
        conv("yesterday", at(1, 23)),
        conv("today-late", at(0, 14)),
        conv("week", at(5)),
      ],
      NOW,
    );
    expect(groups.map((g) => [g.label, g.items.map((c) => c.id)])).toEqual([
      ["Today", ["today-late", "today-early"]],
      ["Yesterday", ["yesterday"]],
      ["Previous 7 Days", ["week"]],
      ["Older", ["older"]],
    ]);
  });

  it("puts midnight today in Today and one minute before in Yesterday", () => {
    const midnight = new Date(2026, 11, 28, 0, 0).toISOString();
    const before = new Date(2026, 11, 27, 23, 59).toISOString();
    const groups = groupConversations([conv("a", midnight), conv("b", before)], NOW);
    expect(groups.map((g) => g.label)).toEqual(["Today", "Yesterday"]);
  });

  it("omits empty groups", () => {
    expect(groupConversations([], NOW)).toEqual([]);
  });

  it("does not reorder the input array", () => {
    const input = [conv("a", at(3)), conv("b", at(0))];
    groupConversations(input, NOW);
    expect(input.map((c) => c.id)).toEqual(["a", "b"]);
  });
});

describe("matchesQuery", () => {
  const c = conv("Postgres tips", at(0), "When should I add an INDEX?");
  it("matches everything for an empty or blank query", () => {
    expect(matchesQuery(c, "")).toBe(true);
    expect(matchesQuery(c, "   ")).toBe(true);
  });
  it("matches the title or message text, ignoring case", () => {
    expect(matchesQuery(c, "postgres")).toBe(true);
    expect(matchesQuery(c, "index")).toBe(true);
    expect(matchesQuery(c, "mysql")).toBe(false);
  });
  it("treats regex characters literally", () => {
    expect(matchesQuery(c, ".*")).toBe(false);
    expect(matchesQuery(conv("a+b (c)", at(0)), "a+b (c)")).toBe(true);
  });
});

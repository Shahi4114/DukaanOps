import { formatTime, titleFrom } from "@/lib/format";
import { createId } from "@/lib/id";

describe("titleFrom", () => {
  it("uses the first line, trimmed", () => expect(titleFrom("  Build a site\nwith pages")).toBe("Build a site"));
  it("caps long titles at 40 characters with an ellipsis", () => {
    expect(titleFrom("a".repeat(50))).toBe(`${"a".repeat(40)}…`);
  });
  it("falls back to New chat", () => expect(titleFrom("   ")).toBe("New chat"));
  it("keeps HTML as plain text (rendered by React, never as markup)", () => {
    expect(titleFrom("<img src=x onerror=alert(1)>")).toBe("<img src=x onerror=alert(1)>");
  });
});

describe("formatTime", () => {
  it("formats an ISO time as hours and minutes", () => {
    expect(formatTime("2026-12-28T15:04:00")).toMatch(/\d{1,2}:\d{2}/);
  });
});

describe("createId", () => {
  it("returns unique ids", () => {
    const ids = new Set(Array.from({ length: 1000 }, createId));
    expect(ids.size).toBe(1000);
  });
});

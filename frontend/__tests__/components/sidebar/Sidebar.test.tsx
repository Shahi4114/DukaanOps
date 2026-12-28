import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import Sidebar from "@/components/sidebar/Sidebar";
import type { Conversation } from "@/types/chat";

const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
const conv = (id: string, title: string, daysAgo: number, content = ""): Conversation => ({
  id,
  title,
  createdAt: iso(daysAgo),
  updatedAt: iso(daysAgo),
  messages: content ? [{ id: `${id}-m`, role: "user", content, createdAt: iso(daysAgo) }] : [],
});
const CONVS = [
  conv("a", "Deploy checklist", 0, "kubernetes rollout"),
  conv("b", "Postgres indexes", 0),
  conv("c", "Old notes", 40),
];

function setup(extra: Partial<Omit<Parameters<typeof Sidebar>[0], "onRename">> = {}) {
  const props = {
    conversations: CONVS,
    activeId: "a",
    open: false,
    onClose: vi.fn(),
    onNewChat: vi.fn(),
    onSelect: vi.fn(),
    onDelete: vi.fn(),
    onRename: vi.fn<(id: string, title: string) => void>(),
    ...extra,
  };
  render(<Sidebar {...props} />);
  return { ...props, user: userEvent.setup(), nav: screen.getByRole("navigation", { name: "Conversations" }) };
}

describe("Sidebar", () => {
  it("lists chats in date groups and marks the active one", () => {
    const { nav } = setup();
    expect(within(nav).getAllByRole("heading").map((h) => h.textContent)).toEqual(["Today", "Older"]);
    expect(within(nav).getByRole("button", { name: "Deploy checklist" })).toHaveAttribute("aria-current", "page");
  });

  it("selects a chat and starts a new one", async () => {
    const { user, nav, onSelect, onNewChat } = setup();
    await user.click(within(nav).getByRole("button", { name: "Old notes" }));
    expect(onSelect).toHaveBeenCalledWith("c");
    await user.click(screen.getByRole("button", { name: "New chat" }));
    expect(onNewChat).toHaveBeenCalled();
  });

  it("searches titles and message text, clears, and says when nothing matches", async () => {
    const { user, nav } = setup();
    const search = screen.getByRole("textbox", { name: "Search chats" });
    await user.type(search, "KUBERNETES");
    expect(within(nav).getAllByRole("listitem")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(within(nav).getAllByRole("listitem")).toHaveLength(3);
    await user.type(search, "zzz");
    expect(screen.getByText("No chats match your search.")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(search).toHaveValue("");
  });

  it("shows an empty state with no chats", () => {
    setup({ conversations: [] });
    expect(screen.getByText("No conversations yet.")).toBeInTheDocument();
  });

  it("renames with Enter, cancels with Escape", async () => {
    const { user, nav, onRename } = setup();
    const row = within(nav).getByRole("button", { name: "Postgres indexes" }).closest("li")!;
    await user.click(within(row).getByRole("button", { name: "Rename" }));
    const input = within(nav).getByRole("textbox", { name: "Rename conversation" });
    expect(input).toHaveFocus();
    await user.clear(input);
    await user.type(input, "Index tips{Enter}");
    expect(onRename).toHaveBeenCalledWith("b", "Index tips");

    onRename.mockClear();
    await user.click(within(row).getByRole("button", { name: "Rename" }));
    await user.type(within(nav).getByRole("textbox", { name: "Rename conversation" }), "junk{Escape}");
    expect(onRename).not.toHaveBeenCalled();
  });

  it("deletes a chat", async () => {
    const { user, nav, onDelete } = setup();
    const row = within(nav).getByRole("button", { name: "Old notes" }).closest("li")!;
    await user.click(within(row).getByRole("button", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledWith("c");
  });

  it("renders a hostile title as text", () => {
    const { nav } = setup({ conversations: [conv("x", '<img src=x onerror="window.pwned=1">', 0)] });
    expect(nav.querySelector("img")).toBeNull();
    expect(within(nav).getByRole("button", { name: '<img src=x onerror="window.pwned=1">' })).toBeInTheDocument();
  });

  it("closes the mobile drawer on Escape", async () => {
    const { user, onClose } = setup({ open: true });
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });

  it("remembers the collapsed state across mounts", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Close sidebar", expanded: true }));
    expect(localStorage.getItem("quickops-ai:sidebar-collapsed")).toBe("1");
    expect(screen.getByRole("button", { name: "Open sidebar" })).toHaveAttribute("aria-expanded", "false");
  });

  it("restores a saved collapsed state", () => {
    localStorage.setItem("quickops-ai:sidebar-collapsed", "1");
    setup();
    expect(screen.getByRole("button", { name: "Open sidebar" })).toBeInTheDocument();
  });

  it("still toggles when storage is full (F1)", async () => {
    const { user } = setup();
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    await user.click(screen.getByRole("button", { name: "Close sidebar", expanded: true }));
    expect(screen.getByRole("button", { name: "Open sidebar" })).toBeInTheDocument();
    // Toggle back with working storage so the in-memory fallback is cleared.
    setItem.mockRestore();
    await user.click(screen.getByRole("button", { name: "Open sidebar" }));
    expect(localStorage.getItem("quickops-ai:sidebar-collapsed")).toBe("0");
  });
});

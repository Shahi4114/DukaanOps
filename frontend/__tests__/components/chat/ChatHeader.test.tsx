import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { vi } from "vitest";
import ChatHeader from "@/components/chat/ChatHeader";
import type { ChatMode } from "@/types/chat";

function Harness({ onNewChat = () => {}, onOpenSidebar = () => {} }) {
  const [mode, setMode] = useState<ChatMode>("chat");
  return <ChatHeader title="My chat" mode={mode} onModeChange={setMode} onNewChat={onNewChat} onOpenSidebar={onOpenSidebar} />;
}

describe("ChatHeader", () => {
  it("switches mode by click", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.getByRole("radio", { name: "Chat" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Builder" }));
    expect(screen.getByRole("radio", { name: "Builder" })).toBeChecked();
  });

  it("switches mode with the arrow keys and moves focus (roving tabindex)", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const chat = screen.getByRole("radio", { name: "Chat" });
    expect(chat).toHaveAttribute("tabindex", "0");
    chat.focus();
    await user.keyboard("{ArrowRight}");
    const builder = screen.getByRole("radio", { name: "Builder" });
    expect(builder).toBeChecked();
    expect(builder).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(chat).toBeChecked();
    await user.keyboard("{ArrowLeft}");
    expect(builder).toBeChecked();
  });

  it("calls the sidebar and new chat buttons", async () => {
    const user = userEvent.setup();
    const onNewChat = vi.fn();
    const onOpenSidebar = vi.fn();
    render(<Harness onNewChat={onNewChat} onOpenSidebar={onOpenSidebar} />);
    await user.click(screen.getByRole("button", { name: "Open sidebar" }));
    await user.click(screen.getByRole("button", { name: "New chat" }));
    expect(onOpenSidebar).toHaveBeenCalledTimes(1);
    expect(onNewChat).toHaveBeenCalledTimes(1);
  });
});

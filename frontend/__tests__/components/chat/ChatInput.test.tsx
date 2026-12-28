import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import ChatInput from "@/components/chat/ChatInput";
import { MAX_PROMPT_CHARS } from "@/lib/limits";

const setup = (props: Partial<Parameters<typeof ChatInput>[0]> = {}) => {
  const onSend = vi.fn();
  const onStop = vi.fn();
  render(<ChatInput onSend={onSend} onStop={onStop} isStreaming={false} {...props} />);
  return { onSend, onStop, box: screen.getByRole("textbox", { name: "Message QuickOps AI" }), user: userEvent.setup() };
};

describe("ChatInput", () => {
  it("sends on Enter and clears the box", async () => {
    const { onSend, box, user } = setup();
    await user.type(box, "Hello{Enter}");
    expect(onSend).toHaveBeenCalledWith("Hello");
    expect(box).toHaveValue("");
  });

  it("adds a new line on Shift+Enter instead of sending", async () => {
    const { onSend, box, user } = setup();
    await user.type(box, "line 1{Shift>}{Enter}{/Shift}line 2");
    expect(onSend).not.toHaveBeenCalled();
    expect(box).toHaveValue("line 1\nline 2");
  });

  it("does not send while an IME composition is in progress", () => {
    const { onSend, box } = setup();
    fireEvent.change(box, { target: { value: "日本" } });
    fireEvent.keyDown(box, { key: "Enter", isComposing: true });
    expect(onSend).not.toHaveBeenCalled();
  });

  it("sends with the Send button", async () => {
    const { onSend, box, user } = setup();
    await user.type(box, "Hi");
    await user.click(screen.getByRole("button", { name: "Send message" }));
    expect(onSend).toHaveBeenCalledWith("Hi");
  });

  it("disables Send for an empty or whitespace prompt", async () => {
    const { onSend, box, user } = setup();
    const send = screen.getByRole("button", { name: "Send message" });
    expect(send).toBeDisabled();
    await user.type(box, "   {Enter}");
    expect(send).toBeDisabled();
    expect(onSend).not.toHaveBeenCalled();
  });

  it("shows Stop while streaming, and Enter does not send", async () => {
    const { onSend, onStop, box, user } = setup({ isStreaming: true });
    expect(screen.queryByRole("button", { name: "Send message" })).not.toBeInTheDocument();
    await user.type(box, "queued{Enter}");
    expect(onSend).not.toHaveBeenCalled();
    expect(box).toHaveValue("queued");
    await user.click(screen.getByRole("button", { name: "Stop generating" }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("shows a counter near the limit and blocks prompts over it", () => {
    const { onSend, box } = setup();
    fireEvent.change(box, { target: { value: "x".repeat(MAX_PROMPT_CHARS * 0.95) } });
    expect(screen.getByText(/47,500 \/ 50,000/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();

    fireEvent.change(box, { target: { value: "x".repeat(MAX_PROMPT_CHARS + 1) } });
    expect(screen.getByText(/too long to send/)).toBeInTheDocument();
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(box).toHaveAccessibleDescription(/50,001 \/ 50,000/);
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSend).not.toHaveBeenCalled();
  });

  it("accepts a prompt exactly at the limit", () => {
    const { onSend, box } = setup();
    fireEvent.change(box, { target: { value: "x".repeat(MAX_PROMPT_CHARS) } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it("does not log prompts to the console (F7)", async () => {
    const log = vi.spyOn(console, "log");
    const { box, user } = setup();
    await user.type(box, "my private prompt{Enter}");
    expect(log).not.toHaveBeenCalled();
  });
});

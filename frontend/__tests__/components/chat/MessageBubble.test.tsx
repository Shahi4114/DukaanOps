import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MessageBubble from "@/components/chat/MessageBubble";
import MarkdownText from "@/components/chat/MarkdownText";
import type { Message } from "@/types/chat";

const msg = (extra: Partial<Message>): Message => ({
  id: "m",
  role: "assistant",
  content: "",
  createdAt: "2026-12-28T10:00:00.000Z",
  ...extra,
});

const XSS = [
  "<script>window.pwned = true</script>",
  '<img src=x onerror="window.pwned = true">',
  '<a href="javascript:window.pwned=true">click</a>',
  '<iframe src="javascript:window.pwned=true"></iframe>',
  '<svg onload="window.pwned = true"></svg>',
  "[click](javascript:window.pwned=true)",
];

describe("XSS: messages render as text, never markup", () => {
  afterEach(() => {
    expect((window as unknown as { pwned?: boolean }).pwned).toBeUndefined();
  });

  it.each(XSS)("user message %s", (payload) => {
    const { container } = render(<MessageBubble message={msg({ role: "user", content: payload })} />);
    expect(screen.getByText(payload)).toBeInTheDocument();
    expect(container.querySelector("script, img, iframe, svg[onload], a[href^='javascript']")).toBeNull();
  });

  it.each(XSS)("assistant message %s", (payload) => {
    const { container } = render(<MessageBubble message={msg({ content: `**Bold** ${payload} \`${payload}\`` })} />);
    expect(container.querySelector("script, img, iframe, [onerror], [onload], a")).toBeNull();
    expect(container.textContent).toContain(payload);
  });

  it("code blocks show HTML as text", () => {
    const { container } = render(<MarkdownText text={"```html\n<script>window.pwned=true</script>\n```"} />);
    expect(container.querySelector("code")!.textContent).toBe("<script>window.pwned=true</script>");
    expect(container.querySelector("script")).toBeNull();
  });

  it("builder file pills show a hostile path as text", () => {
    const content = '<file path="<img src=x onerror=alert(1)>.html">x</file>';
    const { container } = render(<MessageBubble message={msg({ content })} />);
    expect(container.querySelector("img")).toBeNull();
  });
});

describe("MarkdownText", () => {
  it("renders the supported markdown", () => {
    const { container } = render(
      <MarkdownText text={"# Title\n\n**bold** _it_ `code`\n\n- a\n- b\n\n1. one\n2. two\n\n> quote"} />,
    );
    expect(screen.getByText("Title")).toBeInTheDocument();
    expect(container.querySelector("strong")).toHaveTextContent("bold");
    expect(container.querySelector("em")).toHaveTextContent("it");
    expect(container.querySelector("ul")!.children).toHaveLength(2);
    expect(container.querySelector("ol")!.children).toHaveLength(2);
    expect(container.querySelector("blockquote")).toHaveTextContent("quote");
  });

  it("copies a code block's contents", async () => {
    const user = userEvent.setup();
    render(<MarkdownText text={"```js\nconst a = 1;\n```"} />);
    expect(screen.getByText("js")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(await navigator.clipboard.readText()).toBe("const a = 1;");
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  });

  it("renders an unclosed code fence while it streams", () => {
    const { container } = render(<MarkdownText text={"```py\nprint(1)"} />);
    expect(container.querySelector("code")).toHaveTextContent("print(1)");
  });
});

describe("MessageBubble", () => {
  it("shows the typing indicator before the first token", () => {
    const { container } = render(<MessageBubble message={msg({ pending: true })} />);
    expect(container.textContent).not.toContain("Copy");
  });

  it("copies the reply", async () => {
    const user = userEvent.setup();
    render(<MessageBubble message={msg({ content: "the answer" })} />);
    await user.click(screen.getByRole("button", { name: /copy/i }));
    expect(await navigator.clipboard.readText()).toBe("the answer");
  });

  it("shows a pill for each file op", () => {
    const content = '<file path="index.html">x</file><patch path="css/a.css"><<<SEARCH\na\n===\nb\n>>>REPLACE</patch><file path="js/app.js">';
    render(
      <MessageBubble
        message={msg({
          content,
          pending: true,
          fileOps: [
            { path: "index.html", action: "created" },
            { path: "css/a.css", action: "failed", reason: "SEARCH text not found" },
          ],
        })}
      />,
    );
    expect(screen.getByText("index.html").parentElement).toHaveTextContent("Created index.html");
    const failed = screen.getByTitle("css/a.css: SEARCH text not found");
    expect(within(failed).getByText(/Couldn.t update/)).toBeInTheDocument();
    expect(screen.getByText("app.js").parentElement).toHaveTextContent("Writing app.js…");
  });

  it("shows disk-written files as pills under the summary", () => {
    render(<MessageBubble message={msg({ content: "Built it.", fileOps: [{ path: "about.html", action: "updated" }] })} />);
    expect(screen.getByText("Built it.")).toBeInTheDocument();
    expect(screen.getByText("about.html").parentElement).toHaveTextContent("Updated about.html");
  });
});

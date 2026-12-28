import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Home from "@/app/page";
import { bodyOf, mockFetch, streamResponse } from "../helpers/streams";

const box = () => screen.getByRole("textbox", { name: /Message QuickOps AI|Describe your website/ });
const history = () => screen.getByRole("navigation", { name: "Conversations" });

describe("Home page (integration)", () => {
  it("runs a multi-turn chat and keeps it after a reload", async () => {
    const replies = [["Hi! ", "How can I help?"], ["Sure ", "thing."]];
    const fetch = mockFetch(() => streamResponse(replies.shift()!));
    const user = userEvent.setup();
    const { unmount } = render(<Home />);

    await user.type(await waitFor(box), "Hello{Enter}");
    expect(await screen.findByText("Hi! How can I help?")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Send message" })).toBeInTheDocument());
    await user.type(box(), "Again{Enter}");
    expect(await screen.findByText("Sure thing.")).toBeInTheDocument();
    expect(bodyOf(fetch.mock.calls[1]).messages).toHaveLength(3);
    expect(within(history()).getByRole("button", { name: "Hello" })).toBeInTheDocument();

    unmount();
    render(<Home />);
    expect(await screen.findByText("Sure thing.")).toBeInTheDocument();
  });

  it("builds a site in Builder mode and previews it", async () => {
    mockFetch((url) =>
      String(url).includes("website-files")
        ? Response.json({ files: {} })
        : streamResponse(['<file path="index.html"><h1>Bakery</h1></file>']),
    );
    const user = userEvent.setup();
    render(<Home />);
    await user.click(await screen.findByRole("radio", { name: "Builder" }));
    expect(screen.getByText("What should we build?")).toBeInTheDocument();
    await user.type(box(), "A bakery site{Enter}");
    await waitFor(() => expect((screen.getByTitle("Website preview") as HTMLIFrameElement).srcdoc).toContain("<h1>Bakery</h1>"));
    expect(screen.getByText("index.html").parentElement).toHaveTextContent("Created index.html");
    expect(screen.getByRole("separator", { name: "Resize chat and workspace" })).toBeInTheDocument();
  });

  it("switching chats from the sidebar mid-stream stops the reply", async () => {
    localStorage.setItem(
      "quickops-ai:conversations",
      JSON.stringify([
        {
          id: "old",
          title: "Earlier chat",
          createdAt: "2026-12-01T10:00:00.000Z",
          updatedAt: "2026-12-01T10:00:00.000Z",
          messages: [{ id: "u", role: "user", content: "earlier question", createdAt: "2026-12-01T10:00:00.000Z" }],
        },
      ]),
    );
    mockFetch(() => streamResponse(["streaming…"], { hang: true }));
    const user = userEvent.setup();
    render(<Home />);
    expect(await screen.findByText("earlier question")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "New chat" })[0]);
    await user.type(box(), "New question{Enter}");
    expect(await screen.findByRole("button", { name: "Stop generating" })).toBeInTheDocument();
    await user.click(within(history()).getByRole("button", { name: "Earlier chat" }));
    expect(await screen.findByRole("button", { name: "Send message" })).toBeInTheDocument();
    expect(screen.getByText("earlier question")).toBeInTheDocument();
  });
});

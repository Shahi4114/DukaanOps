import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import Workspace from "@/components/workspace/Workspace";
import { PREVIEW_NAVIGATE } from "@/lib/builder";
import type { SiteFiles } from "@/types/chat";

const SITE: SiteFiles = {
  "index.html": "<h1>Home</h1>\n<p>line 2</p>",
  "about.html": "<h1>About</h1>",
  "css/styles.css": "h1 { color: red; }",
  "js/app.js": "console.log(1)",
};

const frame = () => screen.getByTitle("Website preview") as HTMLIFrameElement;
const post = (data: unknown, source: MessageEventSource | null) =>
  act(() => void window.dispatchEvent(new MessageEvent("message", { data, source })));

describe("Workspace: empty and building", () => {
  it("shows a placeholder before any files exist", () => {
    render(<Workspace files={{}} isBuilding={false} />);
    expect(screen.getByText("Your website will appear here")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /download/i })).toBeDisabled();
  });

  it("says it is building", () => {
    render(<Workspace files={{}} isBuilding />);
    expect(screen.getByText("Building your site…")).toBeInTheDocument();
  });

  it("explains why there is no preview without an HTML page", () => {
    render(<Workspace files={{ "css/a.css": "x" }} isBuilding={false} />);
    expect(screen.getByText(/No index.html yet/)).toBeInTheDocument();
  });
});

describe("Workspace: preview sandbox (security)", () => {
  it("renders the site in a sandboxed iframe without same-origin access", () => {
    render(<Workspace files={SITE} isBuilding={false} />);
    const sandbox = frame().getAttribute("sandbox")!.split(" ");
    expect(sandbox).toContain("allow-scripts");
    expect(sandbox).not.toContain("allow-same-origin");
    expect(sandbox).not.toContain("allow-top-navigation");
    expect(sandbox).not.toContain("allow-top-navigation-by-user-activation");
    expect(frame().getAttribute("src")).toBeNull();
    expect(frame().srcdoc).toContain("<h1>Home</h1>");
  });

  it("opens another page of the site when its own preview asks", () => {
    render(<Workspace files={SITE} isBuilding={false} />);
    post({ type: PREVIEW_NAVIGATE, path: "about.html", hash: "" }, frame().contentWindow);
    expect(frame().srcdoc).toContain("<h1>About</h1>");
    expect(screen.getByRole("button", { name: "about.html" })).toBeInTheDocument();
  });

  it("goes back home with the page chip", async () => {
    const user = userEvent.setup();
    render(<Workspace files={SITE} isBuilding={false} />);
    post({ type: PREVIEW_NAVIGATE, path: "about.html" }, frame().contentWindow);
    await user.click(screen.getByRole("button", { name: "about.html" }));
    expect(frame().srcdoc).toContain("<h1>Home</h1>");
  });

  it("ignores navigation messages from any other window", () => {
    render(<Workspace files={SITE} isBuilding={false} />);
    post({ type: PREVIEW_NAVIGATE, path: "about.html" }, window);
    post({ type: PREVIEW_NAVIGATE, path: "about.html" }, null);
    expect(frame().srcdoc).toContain("<h1>Home</h1>");
  });

  it.each([
    ["a page that doesn't exist", { type: PREVIEW_NAVIGATE, path: "secret.html" }],
    ["a non-HTML file", { type: PREVIEW_NAVIGATE, path: "js/app.js" }],
    ["a path traversal", { type: PREVIEW_NAVIGATE, path: "../../etc/passwd" }],
    ["an app route", { type: PREVIEW_NAVIGATE, path: "/api/chat" }],
    ["a wrong message type", { type: "other", path: "about.html" }],
    ["a non-string path", { type: PREVIEW_NAVIGATE, path: { toString: (): string => "about.html" } }],
    ["a null message", null],
  ])("ignores %s even from its own preview", (_label, data) => {
    render(<Workspace files={SITE} isBuilding={false} />);
    post(data, frame().contentWindow);
    expect(frame().srcdoc).toContain("<h1>Home</h1>");
  });

  it("reloads the preview", async () => {
    const user = userEvent.setup();
    render(<Workspace files={SITE} isBuilding={false} />);
    const before = frame();
    await user.click(screen.getByRole("button", { name: "Reload preview" }));
    expect(frame()).not.toBe(before);
  });
});

describe("Workspace: code view", () => {
  it("lists files with index.html first, shows line numbers, and switches files", async () => {
    const user = userEvent.setup();
    render(<Workspace files={SITE} isBuilding={false} />);
    await user.click(screen.getByRole("tab", { name: "Code" }));
    expect(screen.getByRole("tab", { name: "Code" })).toHaveAttribute("aria-selected", "true");
    const files = within(screen.getByRole("navigation", { name: "Files" })).getAllByRole("button");
    expect(files.map((b) => b.title)).toEqual(["index.html", "about.html", "css/styles.css", "js/app.js"]);
    expect(screen.getByText("line 2", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    await user.click(files[2]);
    expect(screen.getByText("h1 { color: red; }")).toBeInTheDocument();
  });

  it("shows file contents as text, never as markup", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Workspace files={{ "index.html": '<img src=x onerror="window.pwned=1"><script>window.pwned=1</script>' }} isBuilding={false} />,
    );
    await user.click(screen.getByRole("tab", { name: "Code" }));
    expect(container.querySelector("pre img, pre script")).toBeNull();
    expect((window as unknown as { pwned?: number }).pwned).toBeUndefined();
  });

  it("copies the open file", async () => {
    const user = userEvent.setup();
    render(<Workspace files={SITE} isBuilding={false} />);
    await user.click(screen.getByRole("tab", { name: "Code" }));
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(await navigator.clipboard.readText()).toBe(SITE["index.html"]);
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  });
});

describe("Workspace: download and sync", () => {
  it("downloads the site as website.zip", async () => {
    const user = userEvent.setup();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<Workspace files={SITE} isBuilding={false} />);
    expect(screen.getByText("4 files")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /download/i }));
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe("website.zip");
  });

  it("syncs, and shows a sync error instead of crashing", async () => {
    const user = userEvent.setup();
    const onSync = vi.fn().mockRejectedValueOnce(new Error("Could not load generated files (404)"));
    render(<Workspace files={SITE} isBuilding={false} onSync={onSync} />);
    await user.click(screen.getByRole("button", { name: /sync/i }));
    expect(await screen.findByText("Could not load generated files (404)")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /sync/i }));
    expect(onSync).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/404/)).not.toBeInTheDocument();
  });

  it("disables sync while building, and hides it without a handler", () => {
    const { rerender } = render(<Workspace files={SITE} isBuilding onSync={vi.fn()} />);
    expect(screen.getByRole("button", { name: /sync/i })).toBeDisabled();
    rerender(<Workspace files={SITE} isBuilding={false} />);
    expect(screen.queryByRole("button", { name: /sync/i })).not.toBeInTheDocument();
  });
});

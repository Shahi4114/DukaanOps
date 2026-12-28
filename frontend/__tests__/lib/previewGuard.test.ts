/**
 * Runs the real preview document (with its injected navigation guard) in its
 * own JSDOM window and clicks around in it, the way a user would in the
 * builder's preview iframe.
 */
import { JSDOM } from "jsdom";
import { vi } from "vitest";
import { buildPreviewHtml, PREVIEW_NAVIGATE } from "@/lib/builder";
import type { SiteFiles } from "@/types/chat";

const SITE: SiteFiles = {
  "index.html": `<!DOCTYPE html><html><head></head><body>
    <a id="to-contact" href="#contact">Contact</a>
    <a id="to-top" href="#top">Top</a>
    <a id="to-about" href="about.html#team">About</a>
    <a id="to-about-abs" href="/about.html">About (absolute)</a>
    <a id="to-root" href="/">Root</a>
    <a id="to-api" href="/api/website-files">API</a>
    <a id="to-missing" href="pricing.html">Missing page</a>
    <a id="to-ext" href="https://example.com/x">External</a>
    <a id="to-js" href="javascript:void(window.__jsRan = true)">JS link</a>
    <a id="handled" href="#contact">Site-handled</a>
    <a id="nested" href="#contact"><span id="nested-inner">Nested</span></a>
    <form id="form"><input name="q"><button id="submit">Send</button></form>
    <form id="form-handled"><button id="submit-handled">Send</button></form>
    <section id="contact">Contact section</section>
    <script>
      document.getElementById("handled").addEventListener("click", function (e) { e.preventDefault(); window.__siteHandled = true; });
      document.getElementById("form-handled").addEventListener("submit", function (e) { e.preventDefault(); window.__siteSubmit = true; });
    </script>
  </body></html>`,
  "about.html": "<html><head></head><body>About</body></html>",
};

function openPreview(page?: string) {
  const html = buildPreviewHtml(SITE, page)!;
  const spies = { postMessage: vi.fn(), open: vi.fn(), scrollIntoView: vi.fn(), scrollTo: vi.fn() };
  const dom = new JSDOM(html, {
    runScripts: "dangerously",
    // A srcdoc iframe resolves links against its parent's URL: this is the bug the guard fixes.
    url: "http://localhost:3000/",
    beforeParse(win) {
      win.parent.postMessage = spies.postMessage as typeof win.postMessage;
      win.open = spies.open as typeof win.open;
      win.scrollTo = spies.scrollTo as typeof win.scrollTo;
      win.HTMLElement.prototype.scrollIntoView = spies.scrollIntoView;
    },
  });
  const { window } = dom;
  const click = (id: string) => {
    const ev = new window.MouseEvent("click", { bubbles: true, cancelable: true });
    window.document.getElementById(id)!.dispatchEvent(ev);
    return ev;
  };
  return { window, spies, click, startUrl: window.location.href };
}

describe("preview navigation guard", () => {
  it("scrolls to an in-page #anchor instead of navigating to the app", () => {
    const { window, click, spies, startUrl } = openPreview();
    const ev = click("to-contact");
    expect(ev.defaultPrevented).toBe(true);
    expect(spies.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(window.location.href).toBe(startUrl);
  });

  it("scrolls to the top for #top when there's no #top element", () => {
    const { click, spies } = openPreview();
    click("to-top");
    expect(spies.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
  });

  it("finds the link when the click lands on an element inside it", () => {
    const { window, spies } = openPreview();
    const ev = new window.MouseEvent("click", { bubbles: true, cancelable: true });
    window.document.getElementById("nested-inner")!.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(spies.scrollIntoView).toHaveBeenCalled();
  });

  it.each([
    ["to-about", "about.html", "#team"],
    ["to-about-abs", "about.html", ""],
  ])("asks the workspace to open another page of the site (%s)", (id, path, hash) => {
    const { click, spies } = openPreview();
    expect(click(id).defaultPrevented).toBe(true);
    expect(spies.postMessage).toHaveBeenCalledWith({ type: PREVIEW_NAVIGATE, path, hash }, "*");
  });

  it("treats / as the generated site's home page, not the app: on index.html it scrolls to the top", () => {
    const { window, click, spies, startUrl } = openPreview();
    expect(click("to-root").defaultPrevented).toBe(true);
    expect(spies.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    expect(spies.postMessage).not.toHaveBeenCalled();
    expect(window.location.href).toBe(startUrl);
  });

  it("opens the site's home page for / from another page", () => {
    const html = buildPreviewHtml({ ...SITE, "about.html": '<head></head><body><a id="home" href="/">Home</a></body>' }, "about.html")!;
    const postMessage = vi.fn();
    const dom = new JSDOM(html, {
      runScripts: "dangerously",
      url: "http://localhost:3000/",
      beforeParse(win) {
        win.parent.postMessage = postMessage as typeof win.postMessage;
      },
    });
    const ev = new dom.window.MouseEvent("click", { bubbles: true, cancelable: true });
    dom.window.document.getElementById("home")!.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(postMessage).toHaveBeenCalledWith({ type: PREVIEW_NAVIGATE, path: "index.html", hash: "" }, "*");
  });

  it.each(["to-api", "to-missing"])("blocks %s and shows a notice instead of loading the app", (id) => {
    const { window, click, spies, startUrl } = openPreview();
    expect(click(id).defaultPrevented).toBe(true);
    expect(spies.postMessage).not.toHaveBeenCalled();
    expect(spies.open).not.toHaveBeenCalled();
    expect(window.location.href).toBe(startUrl);
    expect(window.document.querySelector('[role="status"]')?.textContent).toMatch(/isn’t part of this site/);
  });

  it("opens external links in a new tab without opener access", () => {
    const { click, spies } = openPreview();
    expect(click("to-ext").defaultPrevented).toBe(true);
    expect(spies.open).toHaveBeenCalledWith("https://example.com/x", "_blank", "noopener,noreferrer");
  });

  it("leaves javascript: links to the site (they run inside the sandbox, not the app)", () => {
    const { click, spies } = openPreview();
    expect(click("to-js").defaultPrevented).toBe(false);
    expect(spies.open).not.toHaveBeenCalled();
    expect(spies.postMessage).not.toHaveBeenCalled();
  });

  it("lets the site's own click handler win", () => {
    const { window, click, spies } = openPreview();
    click("handled");
    expect((window as unknown as { __siteHandled?: boolean }).__siteHandled).toBe(true);
    expect(spies.scrollIntoView).not.toHaveBeenCalled();
  });

  it("stops a real form submission and tells the user", () => {
    const { window } = openPreview();
    const form = window.document.getElementById("form") as HTMLFormElement;
    const ev = new window.Event("submit", { bubbles: true, cancelable: true });
    form.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(window.document.querySelector('[role="status"]')?.textContent).toMatch(/Forms don’t submit/);
  });

  it("still runs the site's own submit handler", () => {
    const { window } = openPreview();
    const form = window.document.getElementById("form-handled") as HTMLFormElement;
    form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    expect((window as unknown as { __siteSubmit?: boolean }).__siteSubmit).toBe(true);
  });

  it("turns form.submit() into a notice instead of a navigation", () => {
    const { window, startUrl } = openPreview();
    (window.document.getElementById("form") as HTMLFormElement).submit();
    expect(window.location.href).toBe(startUrl);
    expect(window.document.querySelector('[role="status"]')).not.toBeNull();
  });

  it("gives the site a working in-memory localStorage when the real one is blocked", () => {
    const html = buildPreviewHtml({ "index.html": "<head></head><body></body>" })!;
    const dom = new JSDOM(html, {
      runScripts: "dangerously",
      url: "http://localhost:3000/",
      beforeParse(win) {
        // Like a sandboxed srcdoc frame: touching storage throws.
        Object.defineProperty(win, "localStorage", {
          configurable: true,
          get() {
            throw new win.DOMException("blocked", "SecurityError");
          },
        });
      },
    });
    const ls = dom.window.localStorage;
    ls.setItem("k", "v");
    expect(ls.getItem("k")).toBe("v");
    expect(ls.length).toBe(1);
  });
});

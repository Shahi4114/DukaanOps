import { composer, expect, stubBuilder, test } from "./fixtures";

/** A generated site that tries every way out of the preview. */
const HOSTILE_SITE = `<file path="index.html"><!DOCTYPE html>
<html><body>
<h1>Home page</h1>
<nav>
  <a href="/">Root</a>
  <a href="/api/chat">App API</a>
  <a href="about.html">About</a>
  <a href="#contact">Contact</a>
  <a href="https://example.com/">External</a>
</nav>
<form action="/api/chat" method="post"><button>Submit form</button></form>
<button id="escape" onclick="location.href='/'">Script navigation</button>
<button id="steal" onclick="try { this.textContent = 'read ' + parent.localStorage.length } catch (e) { this.textContent = 'blocked' }">Read app storage</button>
<button id="top" onclick="try { top.location.href = '/'; } catch (e) { this.textContent = 'top blocked' }">Top navigation</button>
<div style="height:2000px"></div><h2 id="contact">Contact section</h2>
</body></html></file>
<file path="about.html"><!DOCTYPE html><html><body><h1>About page</h1><a href="index.html">Home</a></body></html></file>`;

test.beforeEach(async ({ page }) => {
  await stubBuilder(page, HOSTILE_SITE);
  await page.goto("/");
  await page.getByRole("radio", { name: "Builder" }).click();
  await composer(page).fill("Hostile site");
  await composer(page).press("Enter");
});

const preview = (page: import("@playwright/test").Page) => page.frameLocator('iframe[title="Website preview"]');

/** The app's own UI must never appear inside the preview. */
async function expectNoAppInPreview(page: import("@playwright/test").Page) {
  await expect(preview(page).getByText("QuickOps", { exact: false })).toHaveCount(0);
  await expect(preview(page).getByRole("textbox", { name: /Message QuickOps/ })).toHaveCount(0);
}

test("links to app routes are blocked with a notice", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await expect(preview(page).getByRole("heading", { name: "Home page" })).toBeVisible();
  await preview(page).getByRole("link", { name: "App API" }).click();
  await expect(preview(page).getByText(/isn.t part of this site/)).toBeVisible();
  await preview(page).getByRole("link", { name: "Root" }).click();
  await expect(preview(page).getByRole("heading", { name: "Home page" })).toBeVisible();
  await expectNoAppInPreview(page);
});

test("site pages open inside the preview, with a chip back home", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await preview(page).getByRole("link", { name: "About" }).click();
  await expect(preview(page).getByRole("heading", { name: "About page" })).toBeVisible();
  await page.getByRole("button", { name: "about.html" }).click();
  await expect(preview(page).getByRole("heading", { name: "Home page" })).toBeVisible();
});

test("in-page anchors scroll", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await preview(page).getByRole("link", { name: "Contact" }).click();
  await expect(preview(page).getByRole("heading", { name: "Contact section" })).toBeInViewport();
});

test("external links open a new tab, never inside the preview", async ({ page, context, consoleErrors }) => {
  void consoleErrors;
  // A local stand-in, so the tab has a real URL but nothing leaves the machine.
  await context.route("https://example.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>External stand-in</h1>" }),
  );
  const popup = page.waitForEvent("popup");
  await preview(page).getByRole("link", { name: "External" }).click();
  const tab = await popup;
  expect(tab.url()).toBe("https://example.com/");
  // Opened with noopener: the new tab can't reach back into the app.
  expect(await tab.evaluate(() => window.opener)).toBeNull();
  await expect(preview(page).getByRole("heading", { name: "Home page" })).toBeVisible();
});

test("forms and script navigation cannot load the app in the preview", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await preview(page).getByRole("button", { name: "Submit form" }).click();
  await expect(preview(page).getByText(/Forms don.t submit/)).toBeVisible();
  await preview(page).getByRole("button", { name: "Script navigation" }).click();
  await page.waitForTimeout(500);
  await expectNoAppInPreview(page);
});

test("generated code cannot read the app's storage or navigate the app", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await preview(page).getByRole("button", { name: "Read app storage" }).click();
  await expect(preview(page).getByRole("button", { name: "blocked" })).toBeVisible();
  await preview(page).getByRole("button", { name: "Top navigation" }).click();
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/localhost:3100\/$/);
  await expect(page.getByRole("radio", { name: "Builder" })).toBeChecked();
});

import { test as base, expect } from "@playwright/test";

/**
 * Every test: block requests to any host but the app, and fail on page errors
 * or console errors.
 */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: async ({ page, context, baseURL }, provide) => {
    const origin = new URL(baseURL!).origin;
    await context.route(
      (url) => url.origin !== origin && url.protocol.startsWith("http"),
      (route) => route.abort("blockedbyclient"),
    );
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      const text = m.text();
      // Expected: the browser blocking an external request we aborted, and
      // the sandbox refusing what generated code may not do.
      if (/ERR_BLOCKED_BY_CLIENT|Blocked script execution|sandboxed|frame-ancestors|X-Frame-Options/i.test(text)) return;
      errors.push(text);
    });
    await provide(errors);
    expect(errors, "unexpected console errors").toEqual([]);
  },
});
export { expect };

export const composer = (page: import("@playwright/test").Page) =>
  page.getByRole("textbox", { name: /Message QuickOps AI|Describe your website/ });

/** Stubs /api/website-builder with a fixed reply, streamed as the real route does. */
export async function stubBuilder(page: import("@playwright/test").Page, reply: string) {
  await page.route("**/api/website-builder", (route) =>
    route.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: reply }),
  );
}

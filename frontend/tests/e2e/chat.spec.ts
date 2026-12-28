import { composer, expect, test } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("sends a message, streams the mock reply and keeps it after reload", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await composer(page).fill("Hello from Playwright");
  await composer(page).press("Enter");
  await expect(page.getByText("Hello from Playwright").first()).toBeVisible();
  await expect(page.getByText(/This is a mock reply/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Send message" })).toBeVisible({ timeout: 20_000 });

  await page.reload();
  await expect(page.getByText(/This is a mock reply/)).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Conversations" }).getByRole("button", { name: "Hello from Playwright" })).toBeVisible();
});

test("Shift+Enter adds a line, Stop ends a reply early", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await composer(page).pressSequentially("line 1");
  await composer(page).press("Shift+Enter");
  await composer(page).pressSequentially("line 2");
  await expect(composer(page)).toHaveValue("line 1\nline 2");
  await composer(page).press("Enter");
  await page.getByRole("button", { name: "Stop generating" }).click();
  await expect(page.getByRole("button", { name: "Send message" })).toBeVisible();
});

test("renders a script payload as text", async ({ page, consoleErrors }) => {
  void consoleErrors;
  const payload = `<img src=x onerror="window.pwned=1"><script>window.pwned=1</script>`;
  await composer(page).fill(payload);
  await composer(page).press("Enter");
  await expect(page.getByText(payload).first()).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { pwned?: number }).pwned)).toBeUndefined();
});

test("the app refuses to be framed", async ({ request }) => {
  const res = await request.get("/");
  expect(res.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(res.headers()["x-frame-options"]).toBe("DENY");
});

test("the API rejects bad and oversize bodies", async ({ request }) => {
  expect((await request.post("/api/chat", { data: { messages: "nope" } })).status()).toBe(400);
  const big = { messages: [{ role: "user", content: "x".repeat(1024 * 1024) }] };
  expect((await request.post("/api/chat", { data: big })).status()).toBe(413);
});

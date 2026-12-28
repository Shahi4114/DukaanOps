import { composer, expect, test } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Builder" }).click();
});

test("builds the mock site, runs its script in the preview, and edits it", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await composer(page).fill("Coffee shop");
  await composer(page).press("Enter");
  await expect(page.getByText("Created app.js")).toBeVisible({ timeout: 20_000 });

  const preview = page.frameLocator('iframe[title="Website preview"]');
  await expect(preview.getByRole("heading", { name: "Coffee shop" })).toBeVisible();
  await preview.getByRole("button", { name: "Click me" }).click();
  await expect(preview.getByRole("button", { name: "Clicked!" })).toBeVisible();

  await expect(page.getByRole("button", { name: "Send message" })).toBeVisible();
  await composer(page).fill("Make it pink");
  await composer(page).press("Enter");
  await expect(page.getByText("Updated styles.css")).toBeVisible({ timeout: 20_000 });

  await page.getByRole("tab", { name: "Code" }).click();
  await page.getByRole("navigation", { name: "Files" }).getByRole("button", { name: /styles\.css/ }).click();
  await expect(page.getByText("--accent: #ff5e8a;")).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download/ }).click();
  expect((await download).suggestedFilename()).toBe("website.zip");
});

test("dragging the divider resizes the chat panel and never sticks", async ({ page, consoleErrors }) => {
  void consoleErrors;
  const handle = page.getByRole("separator", { name: "Resize chat and workspace" });
  const before = Number(await handle.getAttribute("aria-valuenow"));
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + 1, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 151, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(handle).toHaveAttribute("aria-valuenow", String(before + 150));
  // No leftover overlay: the page takes clicks again.
  await expect(page.locator(".fixed.inset-0.cursor-col-resize")).toHaveCount(0);
  await page.getByRole("tab", { name: "Code" }).click();
  await expect(page.getByRole("tab", { name: "Code" })).toHaveAttribute("aria-selected", "true");

  // The width is saved; the mode isn't, so switch back to Builder.
  await page.reload();
  await page.getByRole("radio", { name: "Builder" }).click();
  await expect(page.getByRole("separator", { name: "Resize chat and workspace" })).toHaveAttribute(
    "aria-valuenow",
    String(before + 150),
  );
});

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0, // A flaky test is a bug: fix it rather than retry it.
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1440, height: 900 }, // lg+: the builder shows side by side.
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: `npx next dev --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      // Blank: the API routes use their built-in mock replies. No LLM or backend is ever called.
      AI_BACKEND_URL: "",
      // An empty folder, so /api/website-files never serves the real generated_websites/.
      GENERATED_WEBSITES_DIR: mkdtempSync(path.join(tmpdir(), "qo-e2e-sites-")),
    },
  },
});

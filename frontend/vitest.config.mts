import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Resolves the "@/…" alias from tsconfig.json (Vite's built-in support;
  // replaces the vite-tsconfig-paths plugin, which Vite now warns about).
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./vitest.setup.ts",
    include: ["__tests__/**/*.test.{ts,tsx}"],
    // Playwright owns tests/e2e.
    exclude: ["node_modules", ".next", "tests/e2e/**"],
    restoreMocks: true,
    unstubGlobals: true,
    unstubEnvs: true,
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      // Types only; the root layout is Next.js boilerplate covered by E2E.
      exclude: ["src/types/**", "src/app/layout.tsx"],
      reporter: ["text-summary", "text", "html"],
      reportsDirectory: "./coverage",
      // Fails the run if coverage drops well below today's level (~96% statements).
      thresholds: { statements: 90, branches: 85, functions: 85, lines: 90 },
    },
  },
});

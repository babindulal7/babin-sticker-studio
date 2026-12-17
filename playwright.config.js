// Browser acceptance tests (tests-e2e/). Run with: npm run test:e2e
// First time on a computer: npx playwright install chromium
// Playwright builds the app and starts `vite preview`, then drives it in Chromium.
import os from "node:os";
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.STICKER_E2E_PORT || 4173);
if (!Number.isInteger(PORT) || PORT < 1024 || PORT > 65535) throw Error("Invalid Sticker Studio test port.");

const defaultWorkers = process.env.CI
  ? process.platform === "darwin"
    ? Math.min(6, Math.max(2, Math.floor(os.cpus().length * 0.6)))
    : 2
  : undefined;
const workers = process.env.STICKER_E2E_WORKERS ? Number(process.env.STICKER_E2E_WORKERS) : defaultWorkers;

export default defineConfig({
  testDir: "./tests-e2e",
  testMatch: "**/*.spec.js",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop-chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command:
      process.env.CI && process.env.STICKER_E2E_PREBUILT === "1"
        ? `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port ${PORT} --strictPort`
        : `npm run build && npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});

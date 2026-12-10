import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    allowedHosts: true,
  },
  // Unit tests only. Browser tests in tests-e2e/ run with Playwright (npm run test:e2e).
  test: {
    include: ["tests/**/*.test.{js,jsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "json-summary", "lcov"],
      reportsDirectory: "coverage",
      include: ["src/**/*.{js,jsx}"],
      exclude: ["src/**/*.config.js"],
      thresholds: {
        // The app is a mix of UI and pure logic. These floors catch accidental drops in
        // coverage without failing on files that are not unit-testable yet.
        lines: 50,
        functions: 50,
        branches: 40,
        statements: 50,
      },
    },
  },
});

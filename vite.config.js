import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { AUTO_PRINT_SCRIPT } from "./src/utils/printScript.js";

// Content-Security-Policy for the built app (the page the desktop window loads). Only the app's own files run,
// pictures and fonts may be inline (data:), and nothing may reach the network. Added at build time only,
// because the dev server needs inline scripts for hot reload.
// Browser print windows run one fixed script (printScript.js). It is allowed by hash, so no other inline script can run.
const AUTO_PRINT_HASH = `sha256-${createHash("sha256").update(AUTO_PRINT_SCRIPT).digest("base64")}`;
const APP_CSP = [
  "default-src 'self'",
  `script-src 'self' '${AUTO_PRINT_HASH}'`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

function appContentSecurityPolicy() {
  return {
    name: "babin-app-content-security-policy",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler: (html) =>
        html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${APP_CSP}" />`),
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), appContentSecurityPolicy()],
  server: {
    host: "127.0.0.1",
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

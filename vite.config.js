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
  },
});

// The browser print window runs one fixed script, allowed by hash in the app's Content-Security-Policy. A print window
// opened from the app inherits that policy, so the hash in the policy must be the hash of the script the document runs.
// The desktop app refuses print titles longer than its IPC limit, so the title is cut to that limit before it is sent.
import { createHash } from "node:crypto";
import { describe, it, expect, vi, afterEach } from "vitest";
import config from "../vite.config.js";
import { AUTO_PRINT_SCRIPT } from "../src/utils/printScript.js";
import { buildPrintDocumentHtml, executePrintHtml } from "../src/utils/printUtils.ts";

function appPolicy() {
  const plugin = config.plugins.find((p) => p && p.name === "babin-app-content-security-policy");
  return plugin.transformIndexHtml.handler("<html><head></head><body></body></html>");
}

describe("the browser print script and the app Content-Security-Policy", () => {
  it("allows exactly the auto-print script by hash for scripts", () => {
    const hash = createHash("sha256").update(AUTO_PRINT_SCRIPT).digest("base64");
    const policy = appPolicy();
    expect(policy).toContain(`script-src 'self' 'sha256-${hash}'`);
    expect(policy).not.toMatch(/script-src[^;]*unsafe-inline/);
  });

  it("a printed document carries that script verbatim and marks its auto-close option on the body", () => {
    const html = buildPrintDocumentHtml({ contentHtml: "<p>x</p>", autoClose: true, suppressWindowPrint: false });
    expect(html).toContain(`<script>${AUTO_PRINT_SCRIPT}</script>`);
    expect(html).toContain('<body data-auto-close="1">');
  });

  it("a document without auto-close says so on the body", () => {
    const html = buildPrintDocumentHtml({ contentHtml: "<p>x</p>", autoClose: false, suppressWindowPrint: false });
    expect(html).toContain('<body data-auto-close="0">');
  });
});

describe("print titles sent to the desktop app", () => {
  afterEach(() => {
    delete globalThis.window;
  });

  it("are cut to the 200-character limit rather than refused", async () => {
    const printHtml = vi.fn(async () => ({ ok: true }));
    globalThis.window = { desktopPrint: { isElectron: true, printHtml } };
    await executePrintHtml("<p>x</p>", "T".repeat(300));
    expect(printHtml).toHaveBeenCalledTimes(1);
    expect(printHtml.mock.calls[0][0].title).toHaveLength(200);
  });
});

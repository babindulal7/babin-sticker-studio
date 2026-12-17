// Tests for the desktop app's request checks (electron/ipcGuards.cjs). Plain Node, no Electron.
import { describe, it, expect } from "vitest";
import "./helpers/nodeRequire.js";
import guards from "../electron/ipcGuards.cjs";

const {
  MAX_STORAGE_KEY_LENGTH,
  MAX_STORAGE_VALUE_LENGTH,
  MAX_PRINT_TITLE_LENGTH,
  MAIN_WINDOW_WEB_PREFERENCES,
  PRINT_WINDOW_WEB_PREFERENCES,
  PRINT_DOCUMENT_CSP,
  withPrintCsp,
  resolveDevUrl,
  makeTrustedOrigins,
  isTrustedSenderUrl,
  isTrustedSender,
  checkStorageKey,
  checkStorageValue,
  checkPrintPayload,
  windowOpenDecision,
  navigationDecision,
  isStalePrintTempFile,
} = guards;

describe("sender checks", () => {
  const mac = makeTrustedOrigins({
    indexFilePath: "/Applications/Babin Rentals Sticker App.app/Contents/Resources/app.asar/dist/index.html",
    platform: "darwin",
  });

  it("accepts the app's own page, with or without #part", () => {
    // On Windows, pathToFileURL doesn't understand macOS paths, so skip this test on Windows
    if (process.platform === "win32") {
      return;
    }
    const url = "file:///Applications/Babin%20Rentals%20Sticker%20App.app/Contents/Resources/app.asar/dist/index.html";
    expect(isTrustedSenderUrl(url, mac)).toBe(true);
    expect(isTrustedSenderUrl(`${url}#print`, mac)).toBe(true);
  });

  it("rejects other files, blank print windows and websites", () => {
    expect(isTrustedSenderUrl("file:///tmp/babin-print-1-abc.html", mac)).toBe(false);
    expect(isTrustedSenderUrl("about:blank", mac)).toBe(false);
    expect(isTrustedSenderUrl("https://babinrentals.com/", mac)).toBe(false);
    expect(isTrustedSenderUrl("", mac)).toBe(false);
    expect(isTrustedSenderUrl(null, mac)).toBe(false);
    expect(isTrustedSenderUrl("not a url", mac)).toBe(false);
  });

  it("only accepts the dev server origin when one is set", () => {
    const dev = makeTrustedOrigins({
      indexFilePath: "/app/dist/index.html",
      devUrl: "http://127.0.0.1:5173/",
      platform: "linux",
    });
    expect(isTrustedSenderUrl("http://127.0.0.1:5173/", dev)).toBe(true);
    expect(isTrustedSenderUrl("http://127.0.0.1:5173/index.html?x=1", dev)).toBe(true);
    expect(isTrustedSenderUrl("http://127.0.0.1:5174/", dev)).toBe(false);
    expect(isTrustedSenderUrl("http://localhost:5173/", dev)).toBe(false);
    const prod = makeTrustedOrigins({ indexFilePath: "/app/dist/index.html", platform: "linux" });
    expect(isTrustedSenderUrl("http://127.0.0.1:5173/", prod)).toBe(false);
  });

  it("on Windows, ignores drive letter case", () => {
    // pathToFileURL only understands Windows paths when running on Windows, so build the
    // trusted value by hand here the way makeTrustedOrigins would on a Windows PC.
    const win = {
      indexUrl: "file:///c:/program files/babin/resources/app.asar/dist/index.html",
      devOrigin: null,
      platform: "win32",
    };
    expect(isTrustedSenderUrl("file:///C:/Program%20Files/Babin/resources/app.asar/dist/index.html", win)).toBe(true);
    expect(isTrustedSenderUrl("file:///C:/Program%20Files/Babin/resources/app.asar/dist/other.html", win)).toBe(false);
  });

  it("reads the sender from event.senderFrame and rejects a missing frame", () => {
    // On Windows, pathToFileURL doesn't understand Linux paths, so skip this test on Windows
    if (process.platform === "win32") {
      return;
    }
    const t = makeTrustedOrigins({ indexFilePath: "/app/dist/index.html", platform: "linux" });
    expect(isTrustedSender({ senderFrame: { url: "file:///app/dist/index.html" } }, t)).toBe(true);
    expect(isTrustedSender({ senderFrame: { url: "about:blank" } }, t)).toBe(false);
    expect(isTrustedSender({ senderFrame: null }, t)).toBe(false);
    expect(isTrustedSender(undefined, t)).toBe(false);
  });
});

describe("payload limits", () => {
  it("checks storage keys", () => {
    expect(checkStorageKey("babin_items")).toBeNull();
    expect(checkStorageKey("")).toBeTruthy();
    expect(checkStorageKey(42)).toBeTruthy();
    expect(checkStorageKey({ toString: () => "x" })).toBeTruthy();
    expect(checkStorageKey("k".repeat(MAX_STORAGE_KEY_LENGTH))).toBeNull();
    expect(checkStorageKey("k".repeat(MAX_STORAGE_KEY_LENGTH + 1))).toBeTruthy();
  });

  it("checks storage values", () => {
    expect(MAX_STORAGE_VALUE_LENGTH).toBe(50 * 1024 * 1024);
    expect(checkStorageValue("[]")).toBeNull();
    expect(checkStorageValue(123)).toBeTruthy();
    expect(checkStorageValue(null)).toBeTruthy();
    expect(checkStorageValue("x".repeat(MAX_STORAGE_VALUE_LENGTH + 1))).toBeTruthy();
  });

  it("checks print requests", () => {
    expect(checkPrintPayload({ html: "<p>x</p>" })).toBeNull();
    expect(checkPrintPayload({ html: "<p>x</p>", title: "Batch 1" })).toBeNull();
    expect(checkPrintPayload({ html: "<p>x</p>", title: "t".repeat(MAX_PRINT_TITLE_LENGTH) })).toBeNull();
    expect(checkPrintPayload({ html: "<p>x</p>", title: "t".repeat(MAX_PRINT_TITLE_LENGTH + 1) })).toBeTruthy();
    expect(checkPrintPayload({ html: "<p>x</p>", title: { toString: () => "x" } })).toBeTruthy();
    expect(checkPrintPayload(null)).toBeTruthy();
    expect(checkPrintPayload("html")).toBeTruthy();
    expect(checkPrintPayload({ html: "   " })).toBeTruthy();
    expect(checkPrintPayload({ html: 5 })).toBeTruthy();
  });

  it("inserts the print Content-Security-Policy at the top of head", () => {
    const out = withPrintCsp("<!doctype html><html><head><title>x</title></head><body>ok</body></html>");
    expect(out).toContain(`<head><meta http-equiv="Content-Security-Policy" content="${PRINT_DOCUMENT_CSP}">`);
    expect(PRINT_DOCUMENT_CSP).toContain("default-src 'none'");
    expect(withPrintCsp("<html><body>ok</body></html>")).toContain("<head><meta http-equiv=");
    expect(withPrintCsp("<p>fragment</p>")).toMatch(/^<meta http-equiv=/);
  });

  it("ignores ELECTRON_START_URL in packaged builds and rejects non-http(s) URLs", () => {
    expect(resolveDevUrl(true, { ELECTRON_START_URL: "https://attacker.example" })).toBe("");
    expect(resolveDevUrl(true, { ELECTRON_START_URL: "http://127.0.0.1:5173" })).toBe("");
    expect(resolveDevUrl(false, { ELECTRON_START_URL: "http://127.0.0.1:5173" })).toBe("http://127.0.0.1:5173/");
    expect(resolveDevUrl(false, { ELECTRON_START_URL: "file:///etc/passwd" })).toBe("");
    expect(resolveDevUrl(false, { ELECTRON_START_URL: "not a url" })).toBe("");
    expect(resolveDevUrl(false, {})).toBe("");
  });
});

describe("window and navigation rules", () => {
  it("allows only the blank print window; web links go to the browser", () => {
    expect(windowOpenDecision("about:blank")).toBe("print-window");
    expect(windowOpenDecision("")).toBe("print-window");
    expect(windowOpenDecision("https://babinrentals.com")).toBe("external");
    expect(windowOpenDecision("http://example.com")).toBe("external");
    expect(windowOpenDecision("file:///etc/passwd")).toBe("deny");
    expect(windowOpenDecision("javascript:alert(1)")).toBe("deny");
    expect(windowOpenDecision("data:text/html,hi")).toBe("deny");
  });

  it("lets a page reload itself but not go anywhere else", () => {
    const app = "file:///app/dist/index.html";
    expect(navigationDecision(app, app)).toBe("allow");
    expect(navigationDecision(app, `${app}#x`)).toBe("allow");
    expect(navigationDecision(app, "file:///app/dist/other.html")).toBe("deny");
    expect(navigationDecision(app, "https://babinrentals.com")).toBe("external");
    expect(navigationDecision(app, "data:text/html,hi")).toBe("deny");
    expect(navigationDecision("http://127.0.0.1:5173/", "http://127.0.0.1:5173/")).toBe("allow");
  });
});

describe("window settings", () => {
  it("keeps the app window isolated from Node", () => {
    expect(MAIN_WINDOW_WEB_PREFERENCES.contextIsolation).toBe(true);
    expect(MAIN_WINDOW_WEB_PREFERENCES.nodeIntegration).toBe(false);
    expect(MAIN_WINDOW_WEB_PREFERENCES.webSecurity).toBe(true);
  });

  it("sandboxes print windows", () => {
    expect(PRINT_WINDOW_WEB_PREFERENCES).toEqual({
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    });
  });
});

describe("stale print files", () => {
  const now = Date.parse("2026-12-09T12:00:00Z");
  const day = 24 * 60 * 60 * 1000;
  it("removes only our own print files older than a day", () => {
    expect(isStalePrintTempFile("babin-print-123-4f1a-bb.html", now - day - 1000, now)).toBe(true);
    expect(isStalePrintTempFile("babin-print-123-4f1a-bb.html", now - 1000, now)).toBe(false);
    expect(isStalePrintTempFile("other-file.html", now - 10 * day, now)).toBe(false);
    expect(isStalePrintTempFile("babin-print-123.txt", now - 10 * day, now)).toBe(false);
    expect(isStalePrintTempFile("babin-print-../../x.html", now - 10 * day, now)).toBe(false);
  });
});

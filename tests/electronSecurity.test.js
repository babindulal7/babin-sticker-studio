// Security regression tests for the desktop app, without starting Electron.
// 1. The rules themselves are tested on small made-up sources (runs everywhere).
// 2. The real electron/main.cjs and preload.cjs are checked as text. Those files are found from
//    the folder the tests run in (the project folder under `npm test`). When they cannot be found
//    (the local bundled test runner runs from a temporary folder) that part is skipped; CI also
//    runs `node scripts/check-electron-security.mjs`, which always finds them.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import "./helpers/nodeRequire.js";
import guards from "../electron/ipcGuards.cjs";
import {
  checkMainSource,
  checkPreloadSource,
  checkGuardSettings,
  checkGuardPrintCsp,
  checkViteConfigSource,
  checkElectronSecurity,
} from "../scripts/lib/electronSecurityRules.mjs";

function findProjectFile(rel) {
  const p = path.join(process.cwd(), rel);
  return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
}

const mainSrc = findProjectFile("electron/main.cjs");
const preloadSrc = findProjectFile("electron/preload.cjs");
const viteSrc = findProjectFile("vite.config.js");
const haveSources = Boolean(mainSrc && preloadSrc && viteSrc);
const itWithSources = haveSources ? it : it.skip;

const GOOD_PRELOAD = `
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("storage", {
  get: (key) => ipcRenderer.invoke("storage:get", key),
  set: (key, value) => ipcRenderer.invoke("storage:set", key, value),
});
contextBridge.exposeInMainWorld("desktopPrint", {
  isElectron: true,
  printHtml: (payload) => ipcRenderer.invoke("print:html", payload),
  printPdf: (payload) => ipcRenderer.invoke("print:pdf", payload),
});
`;

describe("the real desktop sources", () => {
  itWithSources("main.cjs keeps isolation, sender checks, limits and navigation rules", () => {
    expect(checkMainSource(mainSrc)).toEqual([]);
  });

  itWithSources("preload.cjs exposes only storage get/set and desktopPrint", () => {
    expect(checkPreloadSource(preloadSrc)).toEqual([]);
  });

  itWithSources("all rules pass together", () => {
    expect(checkElectronSecurity({ main: mainSrc, preload: preloadSrc, guards, vite: viteSrc })).toEqual([]);
  });

  it("window settings: isolation on, Node off, print windows sandboxed, limits set", () => {
    expect(checkGuardSettings(guards)).toEqual([]);
    expect(guards.PRINT_WINDOW_WEB_PREFERENCES.sandbox).toBe(true);
    expect(guards.MAIN_WINDOW_WEB_PREFERENCES.contextIsolation).toBe(true);
    expect(guards.MAIN_WINDOW_WEB_PREFERENCES.nodeIntegration).toBe(false);
    expect(guards.MAIN_WINDOW_WEB_PREFERENCES.sandbox).toBe(true);
  });
});

describe("the rules catch mistakes", () => {
  it("accepts the expected preload", () => {
    expect(checkPreloadSource(GOOD_PRELOAD)).toEqual([]);
  });

  it("flags a preload that exposes more", () => {
    const bad = GOOD_PRELOAD + `contextBridge.exposeInMainWorld("ipc", ipcRenderer);`;
    expect(checkPreloadSource(bad).length).toBeGreaterThan(0);
    const bad2 = GOOD_PRELOAD + `const fs = require("fs");`;
    expect(checkPreloadSource(bad2).join(" ")).toContain("fs");
    const bad3 = GOOD_PRELOAD.replace('"storage:get"', '"shell:open"');
    expect(checkPreloadSource(bad3).join(" ")).toContain("shell:open");
  });

  it("flags Node turned on, isolation off or the remote module in main", () => {
    expect(checkMainSource("webPreferences: { nodeIntegration: true }").join(" ")).toContain("nodeIntegration");
    expect(checkMainSource("webPreferences: { contextIsolation: false }").join(" ")).toContain("contextIsolation");
    expect(checkMainSource('require("@electron/remote/main")').join(" ")).toContain("remote");
    expect(checkMainSource("enableRemoteModule: true").join(" ")).toContain("enableRemoteModule");
  });

  it("does not let a comment fake a setting", () => {
    const src = "// setWindowOpenHandler( will-navigate isTrustedSender(";
    expect(checkMainSource(src).join(" ")).toContain("setWindowOpenHandler");
  });

  it("flags an IPC handler without a sender check", () => {
    const src = `
      ipcMain.handle("storage:get", async (event, key) => { if (!isTrustedSender(event, t)) return null; });
      ipcMain.handle("storage:set", async (event, key, value) => { return save(key, value); });
    `;
    const problems = checkMainSource(src);
    expect(problems.join(" ")).toContain("storage:set does not check the sender");
    expect(problems.join(" ")).not.toContain("storage:get does not check the sender");
  });

  it("flags a PDF handler that does not check the sender, and an unknown channel", () => {
    const unguarded = `ipcMain.handle("print:pdf", async (event, payload) => { return render(payload); });`;
    expect(checkMainSource(unguarded).join(" ")).toContain("print:pdf does not check the sender");
    const unknown = `ipcMain.handle("shell:run", async (event) => { if (!isTrustedSender(event, t)) return null; });`;
    expect(checkMainSource(unknown).join(" ")).toContain("shell:run");
  });

  it("flags main windows that are not sandboxed", () => {
    const loose = { ...guards, MAIN_WINDOW_WEB_PREFERENCES: { ...guards.MAIN_WINDOW_WEB_PREFERENCES, sandbox: false } };
    expect(checkGuardSettings(loose)).toContain("main window: sandbox must be true");
  });

  it("flags print windows that are not sandboxed", () => {
    const loose = {
      ...guards,
      PRINT_WINDOW_WEB_PREFERENCES: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        webSecurity: false,
        allowRunningInsecureContent: true,
      },
    };
    const msg = checkGuardSettings(loose).join(" ");
    expect(msg).toContain("sandbox");
    expect(msg).toContain("webSecurity");
    expect(msg).toContain("allowRunningInsecureContent");
  });

  it("flags missing packaged dev-URL gate, popup deny handler, webview block, and print CSP", () => {
    const badMain = `
      const DEV_URL = process.env.ELECTRON_START_URL || "";
      ipcMain.handle("storage:get", (event) => { if (!isTrustedSender(event, t)) return null; });
    `;
    const msg = checkMainSource(badMain).join(" ");
    expect(msg).toContain("ELECTRON_START_URL");
    expect(msg).toContain("web-contents-created");
    expect(msg).toContain("embedded webview");
    expect(msg).toContain("print Content-Security-Policy");
  });

  it("validates app CSP in vite.config.js and print CSP in ipcGuards.cjs", () => {
    expect(checkViteConfigSource("export default {}").join(" ")).toContain("Content-Security-Policy");
    expect(
      checkViteConfigSource(
        `const APP_CSP = ["default-src 'self'", "script-src 'self' 'unsafe-inline'"].join("; "); // Content-Security-Policy`
      ).join(" ")
    ).toContain("inline scripts");
    expect(checkGuardPrintCsp({ PRINT_DOCUMENT_CSP: "default-src 'self'; script-src 'self'" }).length).toBe(2);
  });

  it("keeps the Vite dev server on loopback, not every network interface", () => {
    expect(checkViteConfigSource(`server: { host: "0.0.0.0", allowedHosts: true }`).join(" ")).toContain("0.0.0.0");
  });

  itWithSources("the real vite.config.js passes the Vite rules", () => {
    expect(checkViteConfigSource(viteSrc)).toEqual([]);
  });
});

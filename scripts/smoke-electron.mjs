/* global window */
// Actual Electron process and IPC, not the web preview or mocked native bridge.
// Linux CI or dedicated Windows CI only; isolated user data, no physical print or production data.
import assert from "node:assert/strict";
import { mkdtemp, mkdir, realpath, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { _electron as electron } from "@playwright/test";
import { pdfPageBoxes, checkArtworkPages } from "../src/utils/jobBundle.js";

const windows = process.platform === "win32";
const mac = process.platform === "darwin";
const allowedWindows =
  windows &&
  process.env.STICKER_WINDOWS_SMOKE === "1" &&
  process.env.GITHUB_ACTIONS === "true" &&
  process.env.RUNNER_ENVIRONMENT === "self-hosted" &&
  process.env.RUNNER_NAME === "BABIN-WIN-STICKER";
const allowedMac =
  mac &&
  process.env.STICKER_MAC_SMOKE === "1" &&
  process.env.GITHUB_ACTIONS === "true" &&
  process.env.RUNNER_ENVIRONMENT === "self-hosted" &&
  process.env.RUNNER_NAME === "BABIN-MAC-FULL-CI";
if (process.platform !== "linux" && !allowedWindows && !allowedMac) {
  throw Error("Use the isolated Linux CI smoke or the dedicated Windows/Mac CI runner.");
}
const require = createRequire(import.meta.url);
const root = await realpath(await mkdtemp(path.join(os.tmpdir(), "babin-electron-acceptance-")));
const userData = path.join(root, "userdata");
const config = path.join(root, "config");
const cache = path.join(root, "cache");
await Promise.all([userData, config, cache].map((p) => mkdir(p, { recursive: true })));
const env = { ...process.env, XDG_CONFIG_HOME: config, XDG_CACHE_HOME: cache, ELECTRON_START_URL: "" };
if (windows || mac) {
  const temp = path.join(root, "temp");
  await mkdir(temp, { recursive: true });
  Object.assign(env, {
    STICKER_SMOKE_ROOT: root,
    APPDATA: config,
    LOCALAPPDATA: cache,
    TEMP: temp,
    TMP: temp,
  });
}
delete env.ELECTRON_RUN_AS_NODE;
let instance;
const entry = windows
  ? path.join(process.cwd(), "scripts", "smoke-electron-windows.cjs")
  : mac
    ? path.join(process.cwd(), "scripts", "smoke-electron-mac.cjs")
    : process.cwd();
const launch = async () => {
  instance = await electron.launch({
    executablePath: require("electron"),
    args: [entry, "--user-data-dir=" + userData],
    env,
    chromiumSandbox: true,
    timeout: 30000,
  });
  const dir = await realpath(await instance.evaluate(({ app }) => app.getPath("userData")));
  if (windows || mac) {
    const paths = await instance.evaluate(({ app }) => [app.getPath("sessionData"), app.getPath("temp")]);
    for (const candidate of paths) {
      const resolvedCandidate = await realpath(candidate).catch(() => path.resolve(candidate));
      const relative = path.relative(root, resolvedCandidate);
      assert(relative && !relative.startsWith("..") && !path.isAbsolute(relative), "Non-isolated Electron path");
    }
  }
  const relative = path.relative(root, dir);
  assert(
    relative && !relative.startsWith("..") && !path.isAbsolute(relative),
    "Refusing to use non-temporary app data"
  );
  const win = await instance.firstWindow({ timeout: 30000 });
  await win.waitForFunction(
    () => window.desktopPrint?.isElectron === true && typeof window.storage?.get === "function"
  );
  return win;
};
const close = async () => {
  if (instance) {
    await instance.close();
    instance = null;
  }
};
async function poll(read, accept) {
  const until = Date.now() + 15000;
  do {
    const value = await read();
    if (accept(value)) return value;
    await new Promise((r) => setTimeout(r, 100));
  } while (Date.now() < until);
  throw Error("Timed out waiting for native file storage");
}
try {
  const win = await launch();
  await win.getByText("CAM-FX3-01", { exact: true }).first().waitFor({ state: "visible" });
  const preferences = await instance.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences()
  );
  assert.equal(preferences.contextIsolation, true);
  assert.equal(preferences.nodeIntegration, false);
  assert.equal(preferences.webSecurity, true);
  assert.equal(preferences.sandbox, true);
  assert.equal(await win.evaluate(() => typeof window.require), "undefined");
  const invalid = await win.evaluate(() => window.storage.set("", "{}"));
  assert.equal(invalid.ok, false);
  const badPdf = await win.evaluate(() => window.desktopPrint.printPdf({ html: "" }));
  assert.equal(badPdf.ok, false);
  await win
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await win.getByRole("button", { name: "Add 1 to Print Queue", exact: true }).click();
  const saved = await poll(
    () =>
      win.evaluate(async () => {
        const r = await window.storage.get("babin_sticker_queue");
        return r?.value ? JSON.parse(r.value) : null;
      }),
    (q) => Array.isArray(q) && q.length === 1
  );
  assert.equal(saved[0].item.sku, "CAM-FX3-01");
  // Exercise the actual trusted PDF IPC and Chromium writer with synthetic HTML and exact page sizes.
  for (const [w, h] of [
    [210, 297],
    [297, 420],
  ]) {
    const html =
      '<!doctype html><meta charset="utf-8"><style>@page{size:' +
      w +
      "mm " +
      h +
      "mm;margin:0}html,body{margin:0}section{box-sizing:border-box;width:" +
      w +
      "mm;height:" +
      h +
      "mm;overflow:hidden}</style><section>Babin synthetic PDF acceptance</section>";
    const result = await win.evaluate(async (html) => {
      const r = await window.desktopPrint.printPdf({ html, title: "Synthetic PDF acceptance" });
      return r.ok ? { ok: true, bytes: Array.from(r.bytes) } : { ok: false, error: r.error };
    }, html);
    assert.equal(result.ok, true, result.error);
    const checked = checkArtworkPages(pdfPageBoxes(Uint8Array.from(result.bytes)), [{ widthMm: w, heightMm: h }]);
    assert.equal(checked.ok, true, checked.errors.join("; "));
    console.log("Native Electron PDF passed:", w, h);
  }
  const history = await win.evaluate(async () => {
    const r = await window.storage.get("babin_job_history");
    return r?.value ? JSON.parse(r.value) : null;
  });
  assert(
    !(history?.events || []).some((e) =>
      ["printed", "print_submitted", "cut_confirmed", "verified", "applied"].includes(e.type)
    )
  );
  await close();
  const reopened = await launch();
  const persisted = await poll(
    () =>
      reopened.evaluate(async () => {
        const r = await window.storage.get("babin_sticker_queue");
        return r?.value ? JSON.parse(r.value) : null;
      }),
    (q) => Array.isArray(q) && q.length === 1
  );
  assert.deepEqual(persisted, saved);
  console.log(
    "Native Electron acceptance passed: isolated storage restart, actual PDF IPC, A4/A3 dimensions, invalid-input rejection and security preferences. No physical printing."
  );
} finally {
  await close();
  await rm(root, { recursive: true, force: true });
}

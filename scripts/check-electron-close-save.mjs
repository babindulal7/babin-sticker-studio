/* global window */
// Desktop check: a Designer colour change made 115 ms before the window closes must be in the save file once the app has
// quit, and must still show after the app is opened again. At that moment the change is still inside the autosave wait,
// so it is saved only by the page-hide flush, and only if quitting waits for that save. The real main process runs in a
// temporary data folder with synthetic sample data; the user's profile is never read or written.
// Usage: node scripts/check-electron-close-save.mjs [appDir]
//   appDir defaults to this checkout and must hold a built dist/ and electron/main.cjs.
//   STICKER_ELECTRON_EXECUTABLE can name an installed Electron binary when node_modules has none.
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "@playwright/test";

const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = path.resolve(process.argv[2] ?? repo);
const mainFile = path.join(appDir, "electron", "main.cjs");
const entry = path.join(repo, "scripts", "check-electron-close-save-entry.cjs");
const ITEM = "CAM-FX3-01";
const DESIGNS_KEY = "babin_product_designs_v1";
const CLOSE_AFTER_CHANGE_MS = 115;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function electronExecutable() {
  const override = process.env.STICKER_ELECTRON_EXECUTABLE;
  if (override) {
    if (!existsSync(override)) throw new Error(`STICKER_ELECTRON_EXECUTABLE does not exist: ${override}`);
    return override;
  }
  try {
    return require("electron"); // the installed binary's path
  } catch (error) {
    throw new Error(`Electron binary not found (${error.message.split("\n")[0]}); set STICKER_ELECTRON_EXECUTABLE`);
  }
}

// The saved theme of the item's design: "light" is White, "warning" is Yellow. Anything else says why there is none.
async function savedTheme(saveFile) {
  let raw;
  try {
    raw = JSON.parse(await fs.readFile(saveFile, "utf8"));
  } catch {
    return "no save file";
  }
  try {
    const designs = typeof raw[DESIGNS_KEY] === "string" ? JSON.parse(raw[DESIGNS_KEY]) : raw[DESIGNS_KEY];
    const row = designs?.rows?.find((design) => design.sku === ITEM);
    return row ? row.draft.options.theme : "no saved design";
  } catch {
    return "unreadable design store";
  }
}

async function launch(parent, root, executablePath) {
  await Promise.all(
    ["config", "cache", "temp", "userdata"].map((dir) => fs.mkdir(path.join(root, dir), { recursive: true }))
  );
  const env = {
    ...process.env,
    BABIN_CLOSE_SAVE_PARENT: parent,
    BABIN_CLOSE_SAVE_ROOT: root,
    BABIN_CLOSE_SAVE_MAIN: mainFile,
    ELECTRON_START_URL: "",
    XDG_CONFIG_HOME: path.join(root, "config"),
    XDG_CACHE_HOME: path.join(root, "cache"),
    APPDATA: path.join(root, "config"),
    LOCALAPPDATA: path.join(root, "cache"),
    TEMP: path.join(root, "temp"),
    TMP: path.join(root, "temp"),
  };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ executablePath, args: [entry], env, chromiumSandbox: true, timeout: 60000 });
  const page = await app.firstWindow({ timeout: 60000 });
  await page.waitForFunction(() => typeof window.storage?.get === "function", undefined, { timeout: 60000 });
  return { app, page };
}

async function openDesigner(page) {
  await page
    .locator("nav")
    .getByRole("button", { name: /^Designer/ })
    .first()
    .click({ timeout: 30000 });
  const reopen = page.getByTestId("designer-controls-reopen");
  if (await reopen.isVisible().catch(() => false)) {
    await reopen.click({ timeout: 30000 });
  }
  await page.getByRole("radio", { name: "Yellow" }).first().waitFor({ state: "visible", timeout: 30000 });
}

const yellowChecked = (page) =>
  page.getByRole("radio", { name: "Yellow" }).first().getAttribute("aria-checked", { timeout: 30000 });

async function runCheck(parent, root, executablePath) {
  const saveFile = path.join(root, "userdata", "app-storage.json");

  // First session: save a baseline (Square size, theme light), then change the colour and close the window.
  const first = await launch(parent, root, executablePath);
  let savedAfterQuit;
  try {
    await openDesigner(first.page);
    const square = first.page.getByRole("button", { name: /^Square · 40×40 mm/ }).first();
    if ((await square.getAttribute("aria-pressed", { timeout: 30000 })) !== "true") {
      await square.click({ timeout: 30000 });
    }
    await first.page.waitForTimeout(1500); // the size change is saved after the 400 ms autosave wait
    const before = await savedTheme(saveFile);
    if (before !== "light") {
      throw new Error(`setup: expected the saved theme to be light before the change, found "${before}"`);
    }

    const exited = new Promise((resolve) => first.app.process().once("exit", resolve));
    await first.page.getByRole("radio", { name: "Yellow" }).first().click({ timeout: 30000 });
    await sleep(CLOSE_AFTER_CHANGE_MS);
    await first.app.evaluate(async ({ BrowserWindow, app }) => {
      const wins = BrowserWindow.getAllWindows();
      await Promise.all(
        wins.map(
          (win) =>
            new Promise((r) => {
              win.once("closed", r);
              win.close();
            })
        )
      );
      if (process.platform === "darwin") app.quit();
    });
    const quit = await Promise.race([exited.then(() => true), sleep(30000).then(() => false)]);
    if (!quit) throw new Error("the app did not quit within 30 s of the window closing");
    savedAfterQuit = await savedTheme(saveFile);
  } finally {
    await first.app.close().catch(() => {});
  }

  // Second session on the same profile: is the Yellow design shown?
  const second = await launch(parent, root, executablePath);
  let shownAfterRelaunch;
  try {
    await openDesigner(second.page);
    shownAfterRelaunch = await yellowChecked(second.page);
  } finally {
    await second.app.close().catch(() => {});
  }

  console.log(`Electron: ${executablePath}`);
  console.log(`Build: ${appDir}`);
  console.log(`Yellow chosen ${CLOSE_AFTER_CHANGE_MS} ms before the window closed; the app quit on its own.`);
  console.log(`Saved theme after quit: ${savedAfterQuit} (Yellow is "warning")`);
  console.log(`Yellow shown after relaunch: ${shownAfterRelaunch}`);
  return savedAfterQuit === "warning" && shownAfterRelaunch === "true";
}

if (!existsSync(path.join(appDir, "dist", "index.html")) || !existsSync(mainFile)) {
  console.error(`FAIL: ${appDir} is not a built app. Run npm run build there first.`);
  process.exit(1);
}
// On Windows the app can keep a file in the profile locked for a moment after its window closes (EBUSY/EPERM), so
// retry the cleanup. A profile that still cannot be removed after the retries is still reported as a failure.
async function removeProfile(dir) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await fs.rm(dir, { recursive: true, force: true });
      return;
    } catch (error) {
      const transient = error.code === "EBUSY" || error.code === "EPERM" || error.code === "ENOTEMPTY";
      if (!transient || attempt >= 10) throw error;
      await sleep(500);
    }
  }
}

const executablePath = electronExecutable();
const parent = await fs.realpath(os.tmpdir());
const root = await fs.realpath(await fs.mkdtemp(path.join(parent, "babin-close-save-")));
try {
  if (await runCheck(parent, root, executablePath)) {
    await removeProfile(root);
    console.log("PASS: the change was saved when the window closed and is shown after relaunch.");
  } else {
    process.exitCode = 1;
    console.error(`FAIL: the Yellow change was not kept across close and relaunch. Profile kept at ${root}`);
  }
} catch (error) {
  process.exitCode = 1;
  console.error(`FAIL: ${error.message}. Profile kept at ${root}`);
}

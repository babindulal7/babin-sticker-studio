// Test-only entry point for scripts/check-electron-close-save.mjs. It points every Electron data path at the check's own
// temporary folder before the app's main process loads, so the real profile is never read or written.
const { app } = require("electron");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const main = process.env.BABIN_CLOSE_SAVE_MAIN;
assert(main, "BABIN_CLOSE_SAVE_MAIN is required");
const parent = fs.realpathSync(process.env.BABIN_CLOSE_SAVE_PARENT || "");
const root = fs.realpathSync(process.env.BABIN_CLOSE_SAVE_ROOT || "");
assert(
  path.dirname(root) === parent && path.basename(root).startsWith("babin-close-save-"),
  "Refusing a data root that the check did not create in the temporary folder"
);
for (const [key, directory] of [
  ["appData", "config"],
  ["userData", "userdata"],
  ["sessionData", "userdata"],
  ["temp", "temp"],
]) {
  const target = path.join(root, directory);
  fs.mkdirSync(target, { recursive: true });
  app.setPath(key, target);
}
require(main);

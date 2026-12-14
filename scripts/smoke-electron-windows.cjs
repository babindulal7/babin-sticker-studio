// Test-only entry point. Set isolated paths before loading the actual application main process.
const { app } = require("electron");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

assert.equal(process.platform, "win32");
assert.equal(process.env.GITHUB_ACTIONS, "true");
assert.equal(process.env.RUNNER_ENVIRONMENT, "self-hosted");
assert.equal(process.env.RUNNER_NAME, "BABIN-WIN-STICKER");
assert.equal(process.env.STICKER_WINDOWS_SMOKE, "1");
const root = fs.realpathSync(process.env.STICKER_SMOKE_ROOT);
assert(path.basename(root).startsWith("babin-electron-acceptance-"));
for (const [key, directory] of [
  ["appData", "config"],
  ["userData", "userdata"],
  ["sessionData", "userdata"],
  ["temp", "temp"],
]) {
  const target = path.join(root, directory);
  assert.equal(fs.realpathSync(target), target, "Refusing a redirected smoke-test directory");
  app.setPath(key, target);
}
require("../electron/main.cjs");

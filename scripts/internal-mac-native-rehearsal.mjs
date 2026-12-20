/* global window */
// Run two real ad hoc-signed packaged executables, never against the installed app profile.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, realpath, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "@playwright/test";
import { createOfflineStoreSnapshot } from "./internal-mac-snapshot.mjs";
import { isExactQueue, pollUntil, readCommittedQueue } from "./lib/packagedQueueSync.mjs";

assert.equal(process.platform, "darwin");
assert.equal(process.arch, "arm64");
assert.equal(process.env.GITHUB_ACTIONS, "true");
assert.equal(process.env.RUNNER_ENVIRONMENT, "self-hosted");
assert.equal(process.env.RUNNER_NAME, "BABIN-MAC-FULL-CI");

const [oldPath, newPath, oldVersion, newVersion, ...extra] = process.argv.slice(2);
assert(oldPath && newPath && oldVersion && newVersion && !extra.length, "Two bundles and two versions required");
assert.notEqual(oldVersion, newVersion);
const workspace = await realpath(process.cwd());

async function checkBundle(input) {
  const bundle = await realpath(input);
  const relative = path.relative(workspace, bundle);
  assert(relative && !relative.startsWith("..") && !path.isAbsolute(relative));
  assert.equal(path.extname(bundle), ".app");
  execFileSync("codesign", ["--verify", "--deep", "--strict", bundle], { stdio: "inherit" });
  const plist = path.join(bundle, "Contents", "Info.plist");
  const plistValue = (key) =>
    execFileSync("/usr/libexec/PlistBuddy", ["-c", "Print :" + key, plist], { encoding: "utf8" }).trim();
  assert.equal(plistValue("CFBundleIdentifier"), "com.babinrentals.stickerapp");
  const name = plistValue("CFBundleExecutable");
  assert(name && path.basename(name) === name && name !== "." && name !== "..");
  const executable = path.join(bundle, "Contents", "MacOS", name);
  assert.equal(await realpath(executable), executable);
  return { bundle, executable };
}

const oldApp = await checkBundle(oldPath);
const newApp = await checkBundle(newPath);
assert.notEqual(oldApp.bundle, newApp.bundle);
const root = await realpath(await mkdtemp(path.join(os.tmpdir(), "babin-packaged-mac-")));
for (const folder of ["config", "userdata", "temp", "logs", "crashes", "backups"]) {
  await mkdir(path.join(root, folder), { mode: 0o700 });
}
const env = { ...process.env, STICKER_PACKAGED_SMOKE_ROOT: root, STICKER_MAC_SMOKE: "1", ELECTRON_START_URL: "" };
delete env.ELECTRON_RUN_AS_NODE;
let instance;

async function close() {
  if (!instance) return;
  await instance.close();
  instance = null;
}

async function launch(candidate, version) {
  instance = await electron.launch({
    executablePath: candidate.executable,
    args: [],
    env,
    chromiumSandbox: true,
    timeout: 30000,
  });
  const details = await instance.evaluate(({ app }) => ({
    packaged: app.isPackaged,
    version: app.getVersion(),
    userData: app.getPath("userData"),
    sessionData: app.getPath("sessionData"),
    temp: app.getPath("temp"),
  }));
  assert.equal(details.packaged, true);
  assert.equal(details.version, version);
  assert.equal(await realpath(details.userData), path.join(root, "userdata"));
  assert.equal(await realpath(details.sessionData), path.join(root, "userdata"));
  assert.equal(await realpath(details.temp), path.join(root, "temp"));
  const win = await instance.firstWindow({ timeout: 30000 });
  await win.waitForFunction(() => window.desktopPrint?.isElectron && typeof window.storage?.get === "function");
  assert.equal(await win.evaluate(() => typeof window.require), "undefined");
  return win;
}

const key = "babin_internal_acceptance_marker";
const readMarker = (win) => win.evaluate(async (key) => (await window.storage.get(key))?.value, key);
const writeMarker = async (win, value) => {
  const result = await win.evaluate(({ key, value }) => window.storage.set(key, value), { key, value });
  assert.equal(result.ok, true);
};
const readQueue = (win) => win.evaluate(async () => (await window.storage.get("babin_sticker_queue"))?.value);
try {
  const before = await launch(oldApp, oldVersion);
  await before.getByText("CAM-FX3-01", { exact: true }).first().waitFor({ state: "visible" });
  await before
    .locator("tr", { hasText: "CAM-FX3-01" })
    .getByRole("button", { name: /Design/ })
    .click();
  await before.getByRole("button", { name: "Add 1 to Print Queue", exact: true }).click();
  // page.waitForFunction does not wait for an async predicate (a Promise is truthy), so poll a real read instead.
  // The value is accepted only when it is exactly one CAM-FX3-01 line; the "[]" saved at first load is not.
  const queue = await pollUntil(
    () => readQueue(before),
    (value) => isExactQueue(value, "CAM-FX3-01"),
    { label: "the print queue to hold exactly one CAM-FX3-01 line" }
  );
  await writeMarker(before, "before-upgrade");
  await close();
  // Clean close flushes the save chain: the queue must now be committed to the isolated save file itself.
  const userdata = path.join(root, "userdata");
  assert.deepEqual(JSON.parse(await readCommittedQueue(userdata)), JSON.parse(queue), "Queue not committed on close");

  // Restart on the same build: the same single item must come back and must not be replaced by the first-load "[]".
  const restarted = await launch(oldApp, oldVersion);
  assert.equal(await readMarker(restarted), "before-upgrade");
  assert.deepEqual(
    JSON.parse(
      await pollUntil(
        () => readQueue(restarted),
        (value) => isExactQueue(value, "CAM-FX3-01"),
        { label: "the queue after restart" }
      )
    ),
    JSON.parse(queue)
  );
  await close();
  assert.deepEqual(
    JSON.parse(await readCommittedQueue(userdata)),
    JSON.parse(queue),
    "Queue changed by a plain restart"
  );

  const snapshot = await createOfflineStoreSnapshot({
    sourceDir: path.join(root, "userdata"),
    destinationParent: path.join(root, "backups"),
    offlineConfirmed: true,
  });
  assert(snapshot.manifest.files.some((file) => file.name === "app-storage.json"));

  const upgraded = await launch(newApp, newVersion);
  assert.equal(await readMarker(upgraded), "before-upgrade");
  assert.deepEqual(JSON.parse(await readQueue(upgraded)), JSON.parse(queue));
  await writeMarker(upgraded, "after-upgrade");
  await close();
  assert.deepEqual(JSON.parse(await readCommittedQueue(userdata)), JSON.parse(queue), "Queue changed by the upgrade");

  const rolledBack = await launch(oldApp, oldVersion);
  assert.equal(await readMarker(rolledBack), "after-upgrade");
  assert.deepEqual(JSON.parse(await readQueue(rolledBack)), JSON.parse(queue));
  await close();
  assert.deepEqual(JSON.parse(await readCommittedQueue(userdata)), JSON.parse(queue), "Queue changed by the rollback");
  console.log("Packaged Mac version rehearsal passed: isolated startup, queue, snapshot, upgrade and rollback.");
  console.log("Two test versions of the same source commit; no live profile, installation or physical printing.");
} finally {
  await close();
  await rm(root, { recursive: true, force: true });
}

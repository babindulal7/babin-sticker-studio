import assert from "node:assert/strict";
import crypto from "node:crypto";
import EventEmitter from "node:events";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const MAIN_WT = "C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad/audit-main-wt";
const { createFileStore, parseStoreText } = require(path.join(MAIN_WT, "electron/fileStore.cjs"));
const { createUpdateManager, BACKUP_DIR_NAME } = require(path.join(MAIN_WT, "electron/updater.cjs"));
const {
  evaluateCandidateVersion,
  sanitizeReleaseNotes,
  resolveUpdateFeedConfig,
  validateInstallRequest,
} = require(path.join(MAIN_WT, "electron/updateGuards.cjs"));
const { createUpdateInterlock } = require(path.join(MAIN_WT, "electron/updateInterlock.cjs"));
const {
  makeTrustedOrigins,
  isTrustedSenderUrl,
  checkPrintPayload,
  checkStorageKey,
  checkStorageValue,
  windowOpenDecision,
  navigationDecision,
} = require(path.join(MAIN_WT, "electron/ipcGuards.cjs"));

const results = [];
function record(scenario, expected, actual, status, detail = "") {
  results.push({ scenario, expected, actual, status, detail });
  console.log(`[${status}] ${scenario} | expected: ${expected} | actual: ${actual}${detail ? " | " + detail : ""}`);
}

class FakeAutoUpdater extends EventEmitter {
  constructor() {
    super();
    this.autoDownload = false;
    this.autoInstallOnAppQuit = false;
    this.allowPrerelease = false;
    this.allowDowngrade = false;
    this.forceDevUpdateConfig = undefined;
    this.feedURL = null;
    this.quitAndInstallCalls = 0;
    this.checkCalls = 0;
    this.downloadCalls = 0;
    this.checkResult = undefined;
  }
  setFeedURL(cfg) {
    this.feedURL = cfg;
  }
  async checkForUpdates() {
    this.checkCalls += 1;
    return this.checkResult;
  }
  async downloadUpdate() {
    this.downloadCalls += 1;
  }
  quitAndInstall(isSilent, isForceRunAfter) {
    this.quitAndInstallCalls += 1;
    this.lastQuitArgs = { isSilent, isForceRunAfter };
  }
}

function makeFakeApp(userDataDir, { version = "0.1.0", isPackaged = false } = {}) {
  return {
    getPath: (k) => (k === "userData" ? userDataDir : userDataDir),
    getVersion: () => version,
    isPackaged,
  };
}

function sha256(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

async function withTempDir(label, fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), `babin-dk-${label}-`));
  try {
    await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

// 1. Fresh empty dir
await withTempDir("empty", async (dir) => {
  const logs = [];
  const store = createFileStore({ getDir: () => dir, log: (m) => logs.push(m) });
  const loaded = await store.load();
  const updater = createUpdateManager({
    app: makeFakeApp(dir),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [] },
    autoUpdater: new FakeAutoUpdater(),
    env: {},
    platform: "win32",
    arch: "x64",
  });
  const rec = await updater.verifyOrRecoverStorageOnStartup();
  const ok = Object.keys(loaded).length === 0 && rec.ok === true && rec.recovered === false;
  record("1. Fresh empty dir", "load={}, startup ok=true recovered=false", `load=${JSON.stringify(loaded)}, startup=${JSON.stringify(rec)}`, ok ? "PASS" : "FAIL");
});

// 2. Valid store + write + backup rotation
await withTempDir("valid", async (dir) => {
  const store = createFileStore({ getDir: () => dir, log: () => {} });
  await store.write({ k1: "v1" });
  await store.write({ k1: "v1", k2: "v2" });
  const mainRaw = await fs.readFile(path.join(dir, "app-storage.json"), "utf8");
  const bakRaw = await fs.readFile(path.join(dir, "app-storage.bak.json"), "utf8");
  const store2 = createFileStore({ getDir: () => dir, log: () => {} });
  const loaded = await store2.load();
  const updater = createUpdateManager({
    app: makeFakeApp(dir),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [] },
    autoUpdater: new FakeAutoUpdater(),
    env: {},
    platform: "win32",
    arch: "x64",
  });
  const rec = await updater.verifyOrRecoverStorageOnStartup();
  const ok =
    loaded.k2 === "v2" &&
    JSON.parse(bakRaw).k1 === "v1" &&
    JSON.parse(bakRaw).k2 === undefined &&
    mainRaw.includes("\n  ") &&
    rec.ok === true &&
    rec.recovered === false;
  record(
    "2. Valid store & write backup",
    "main has v2, .bak has v1, startup recovered=false",
    `main=${JSON.stringify(loaded)}, bak=${JSON.stringify(JSON.parse(bakRaw))}, startup=${JSON.stringify(rec)}, mainBytes=${mainRaw.length} (pretty-printed)`,
    ok ? "PASS" : "FAIL"
  );
});

// 3. Missing main + valid .bak
await withTempDir("missing-main", async (dir) => {
  await fs.writeFile(path.join(dir, "app-storage.bak.json"), JSON.stringify({ from: "bak" }), "utf8");
  const logs = [];
  const store = createFileStore({ getDir: () => dir, log: (m) => logs.push(m) });
  const loaded = await store.load();
  const mainExistsAfterFileStore = await fs.stat(path.join(dir, "app-storage.json")).then(() => true, () => false);
  const updater = createUpdateManager({
    app: makeFakeApp(dir),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [] },
    autoUpdater: new FakeAutoUpdater(),
    env: {},
    platform: "win32",
    arch: "x64",
  });
  const rec = await updater.verifyOrRecoverStorageOnStartup();
  record(
    "3a. Missing main + valid .bak (fileStore)",
    "Loads .bak data",
    `loaded=${JSON.stringify(loaded)}, mainRestoredToDisk=${mainExistsAfterFileStore}, logs=${logs.length}`,
    loaded.from === "bak" ? "PASS" : "FAIL",
    mainExistsAfterFileStore ? "" : "note: fileStore does not copy .bak back to main on ENOENT"
  );
  record(
    "3b. Missing main + valid .bak (updater startup)",
    "Recovers from .bak (not empty)",
    `startup=${JSON.stringify(rec)}`,
    rec.recovered === true ? "PASS" : "FAIL",
    "updater.verifyOrRecoverStorageOnStartup ignores app-storage.bak.json"
  );
});

// 4. Missing main + valid .bak + older pre-update backup
await withTempDir("missing-main-stale-preupdate", async (dir) => {
  await fs.writeFile(path.join(dir, "app-storage.bak.json"), JSON.stringify({ rev: "newer-bak" }), "utf8");
  const bakDir = path.join(dir, BACKUP_DIR_NAME);
  await fs.mkdir(bakDir, { recursive: true });
  await fs.writeFile(
    path.join(bakDir, "app-storage-pre-update-0.1.0-2026-12-01T00-00-00-000Z.json"),
    JSON.stringify({ rev: "older-pre-update" }),
    "utf8"
  );
  const updater = createUpdateManager({
    app: makeFakeApp(dir),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [] },
    autoUpdater: new FakeAutoUpdater(),
    env: {},
    platform: "win32",
    arch: "x64",
  });
  const rec = await updater.verifyOrRecoverStorageOnStartup();
  const mainNow = await fs.readFile(path.join(dir, "app-storage.json"), "utf8");
  const actual = JSON.parse(mainNow);
  record(
    "4. Missing main + newer .bak + older pre-update backup",
    "Restores newer .bak",
    `startup=${JSON.stringify(rec)}, diskNow=${JSON.stringify(actual)}`,
    actual.rev === "newer-bak" ? "PASS" : "FAIL",
    "verifyOrRecoverStorageOnStartup overwrote missing main with older pre-update snapshot instead of .bak"
  );
});

// 5. Corrupt JSON main + valid .bak (fileStore vs updater)
await withTempDir("corrupt-main-bak", async (dir) => {
  await fs.writeFile(path.join(dir, "app-storage.json"), "{corrupt", "utf8");
  await fs.writeFile(path.join(dir, "app-storage.bak.json"), JSON.stringify({ good: true }), "utf8");
  const logs = [];
  const store = createFileStore({ getDir: () => dir, log: (m) => logs.push(m) });
  const loaded = await store.load();
  const entries = await fs.readdir(dir);
  const corruptFiles = entries.filter((n) => n.includes(".corrupt-"));
  const restored = JSON.parse(await fs.readFile(path.join(dir, "app-storage.json"), "utf8"));
  record(
    "5a. Corrupt JSON main + valid .bak (fileStore)",
    "Renames corrupt aside, restores .bak to main, returns .bak",
    `loaded=${JSON.stringify(loaded)}, corruptFiles=${corruptFiles.length}, diskMain=${JSON.stringify(restored)}`,
    loaded.good === true && corruptFiles.length === 1 && restored.good === true ? "PASS" : "FAIL"
  );
});

await withTempDir("corrupt-main-bak-updater", async (dir) => {
  await fs.writeFile(path.join(dir, "app-storage.json"), "{corrupt", "utf8");
  await fs.writeFile(path.join(dir, "app-storage.bak.json"), JSON.stringify({ good: true }), "utf8");
  const updater = createUpdateManager({
    app: makeFakeApp(dir),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [] },
    autoUpdater: new FakeAutoUpdater(),
    env: {},
    platform: "win32",
    arch: "x64",
  });
  const rec = await updater.verifyOrRecoverStorageOnStartup();
  record(
    "5b. Corrupt JSON main + valid .bak (updater startup)",
    "Recovers from .bak and preserves .corrupt-*",
    `startup=${JSON.stringify(rec)}`,
    rec.ok === true && rec.recovered === true ? "PASS" : "FAIL",
    "updater ignores app-storage.bak.json"
  );
});

// 6. Corrupt JSON main + valid pre-update backup (no .bak) — does updater preserve corrupt file?
await withTempDir("corrupt-main-preupdate", async (dir) => {
  await fs.writeFile(path.join(dir, "app-storage.json"), "{corrupt-unique", "utf8");
  const bakDir = path.join(dir, BACKUP_DIR_NAME);
  await fs.mkdir(bakDir, { recursive: true });
  await fs.writeFile(
    path.join(bakDir, "app-storage-pre-update-0.1.0-2026-12-01T00-00-00-000Z.json"),
    JSON.stringify({ from: "pre-update" }),
    "utf8"
  );
  const updater = createUpdateManager({
    app: makeFakeApp(dir),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [] },
    autoUpdater: new FakeAutoUpdater(),
    env: {},
    platform: "win32",
    arch: "x64",
  });
  const rec = await updater.verifyOrRecoverStorageOnStartup();
  const entries = await fs.readdir(dir);
  const corruptFiles = entries.filter((n) => n.includes(".corrupt-"));
  record(
    "6. Corrupt JSON main + valid pre-update (updater startup)",
    "Moves corrupt aside as .corrupt-* before overwriting",
    `startup=${JSON.stringify(rec)}, corruptFiles=${corruptFiles.length}`,
    corruptFiles.length === 1 ? "PASS" : "FAIL",
    "verifyOrRecoverStorageOnStartup atomically overwrote corrupt app-storage.json without preserving forensics"
  );
});

// 7. Corrupt JSON main + corrupt .bak (fileStore)
await withTempDir("corrupt-both", async (dir) => {
  await fs.writeFile(path.join(dir, "app-storage.json"), "{bad-main", "utf8");
  await fs.writeFile(path.join(dir, "app-storage.bak.json"), "{bad-bak", "utf8");
  const logs = [];
  const store = createFileStore({ getDir: () => dir, log: (m) => logs.push(m) });
  const loaded = await store.load();
  const entries = await fs.readdir(dir);
  const corruptFiles = entries.filter((n) => n.includes(".corrupt-"));
  record(
    "7. Corrupt JSON main + corrupt .bak (fileStore)",
    "Preserves corrupt main, returns {} without throwing",
    `loaded=${JSON.stringify(loaded)}, corruptFiles=${corruptFiles.length}, logs=${logs.length}`,
    Object.keys(loaded).length === 0 && corruptFiles.length === 1 ? "PASS" : "FAIL"
  );
});

// 8. Non-object JSON ([], null, "x")
for (const raw of ["[]", "null", '"x"']) {
  await withTempDir("nonobj", async (dir) => {
    await fs.writeFile(path.join(dir, "app-storage.json"), raw, "utf8");
    await fs.writeFile(path.join(dir, "app-storage.bak.json"), JSON.stringify({ ok: 1 }), "utf8");
    const store = createFileStore({ getDir: () => dir, log: () => {} });
    const loaded = await store.load();
    const corruptFiles = (await fs.readdir(dir)).filter((n) => n.includes(".corrupt-"));
    record(
      `8a. Non-object JSON ${raw} + valid .bak (fileStore)`,
      "Treats as corrupt, moves aside, restores .bak",
      `loaded=${JSON.stringify(loaded)}, corruptFiles=${corruptFiles.length}`,
      loaded.ok === 1 && corruptFiles.length === 1 ? "PASS" : "FAIL"
    );
  });
  await withTempDir("nonobj-upd", async (dir) => {
    await fs.writeFile(path.join(dir, "app-storage.json"), raw, "utf8");
    const bakDir = path.join(dir, BACKUP_DIR_NAME);
    await fs.mkdir(bakDir, { recursive: true });
    await fs.writeFile(
      path.join(bakDir, "app-storage-pre-update-0.1.0-2026-12-01T00-00-00-000Z.json"),
      JSON.stringify({ ok: 2 }),
      "utf8"
    );
    const updater = createUpdateManager({
      app: makeFakeApp(dir),
      net: { isOnline: () => true },
      BrowserWindow: { getAllWindows: () => [] },
      autoUpdater: new FakeAutoUpdater(),
      env: {},
      platform: "win32",
      arch: "x64",
    });
    const rec = await updater.verifyOrRecoverStorageOnStartup();
    record(
      `8b. Non-object JSON ${raw} + pre-update (updater startup)`,
      "Detects non-object as invalid and recovers",
      `startup=${JSON.stringify(rec)}`,
      rec.recovered === true ? "PASS" : "FAIL",
      "updater returns {ok:true,recovered:false} silently for non-object JSON"
    );
  });
}

// 9. Unreadable main (directory masquerading as app-storage.json -> EISDIR)
await withTempDir("unreadable", async (dir) => {
  await fs.mkdir(path.join(dir, "app-storage.json"));
  const store = createFileStore({ getDir: () => dir, log: () => {} });
  let errCode = null;
  try {
    await store.load();
  } catch (err) {
    errCode = err?.code || err?.message;
  }
  record(
    "9. Unreadable main (EISDIR non-ENOENT)",
    "Throws error (does not return empty {})",
    `threw=${errCode}`,
    errCode === "EISDIR" ? "PASS" : "FAIL"
  );
});

// 10. Concurrent fileStore.load() shares single read & renames corrupt only once
await withTempDir("concurrent-load", async (dir) => {
  await fs.writeFile(path.join(dir, "app-storage.json"), "{broken", "utf8");
  await fs.writeFile(path.join(dir, "app-storage.bak.json"), JSON.stringify({ shared: true }), "utf8");
  const store = createFileStore({ getDir: () => dir, log: () => {} });
  const [a, b, c] = await Promise.all([store.load(), store.load(), store.load()]);
  const corruptFiles = (await fs.readdir(dir)).filter((n) => n.includes(".corrupt-"));
  record(
    "10a. Concurrent fileStore.load() on corrupt file",
    "All callers get backup; 1 .corrupt-* file",
    `results=${[a, b, c].map((x) => x.shared).join(",")}, corruptFiles=${corruptFiles.length}`,
    a.shared && b.shared && c.shared && corruptFiles.length === 1 ? "PASS" : "FAIL"
  );
});

// 10b. Serialized saveChain pattern (as in main.cjs:177-193)
await withTempDir("concurrent-set", async (dir) => {
  const store = createFileStore({ getDir: () => dir, log: () => {} });
  let saveChain = Promise.resolve();
  const set = (key, value) => {
    const run = saveChain.then(async () => {
      const current = await store.load();
      await store.write({ ...current, [key]: value });
      return { ok: true };
    });
    saveChain = run.catch(() => {});
    return run;
  };
  await Promise.all([set("k1", "1"), set("k2", "2"), set("k3", "3"), set("k4", "4"), set("k5", "5")]);
  const disk = JSON.parse(await fs.readFile(path.join(dir, "app-storage.json"), "utf8"));
  const keys = Object.keys(disk).sort().join(",");
  record(
    "10b. Serialized storage:set chain (5 parallel calls)",
    "All 5 keys preserved on disk",
    `keys=${keys}`,
    keys === "k1,k2,k3,k4,k5" ? "PASS" : "FAIL"
  );
});

// 11. Startup recovery race with fileStore cache
await withTempDir("cache-race", async (dir) => {
  await fs.writeFile(path.join(dir, "app-storage.json"), "{corrupt", "utf8");
  const bakDir = path.join(dir, BACKUP_DIR_NAME);
  await fs.mkdir(bakDir, { recursive: true });
  await fs.writeFile(
    path.join(bakDir, "app-storage-pre-update-0.1.0-2026-12-01T00-00-00-000Z.json"),
    JSON.stringify({ items: "from-pre-update" }),
    "utf8"
  );
  const store = createFileStore({ getDir: () => dir, log: () => {} });
  // Simulate renderer IPC storage:get racing ahead of updateManager.init()
  const firstLoad = await store.load();
  const updater = createUpdateManager({
    app: makeFakeApp(dir),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [] },
    autoUpdater: new FakeAutoUpdater(),
    env: {},
    platform: "win32",
    arch: "x64",
  });
  // Note: init() calls verifyOrRecoverStorageOnStartup() AFTER createWindow() in main.cjs:365-367!
  const rec = await updater.verifyOrRecoverStorageOnStartup();
  const secondLoad = await store.load();
  record(
    "11. Startup recovery race vs fileStore cache",
    "fileStore sees recovered pre-update data",
    `firstLoad=${JSON.stringify(firstLoad)}, rec=${JSON.stringify(rec)}, secondLoad=${JSON.stringify(secondLoad)}`,
    secondLoad.items === "from-pre-update" ? "PASS" : "FAIL",
    "main.cjs runs createWindow() before updateManager.init() and never passes store.resetCache() (and skips recovery in packaged builds)"
  );
});

// 12a. Pre-update backup SHA-256 verification
await withTempDir("preupdate-sha", async (dir) => {
  const payload = JSON.stringify({ items: [{ sku: "TEST-1" }] });
  await fs.writeFile(path.join(dir, "app-storage.json"), payload, "utf8");
  const updater = createUpdateManager({
    app: makeFakeApp(dir, { version: "0.1.0" }),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [] },
    autoUpdater: new FakeAutoUpdater(),
    env: {},
    platform: "win32",
    arch: "x64",
  });
  const res = await updater.createVerifiedPreUpdateBackup();
  const backupRaw = await fs.readFile(res.backupPath, "utf8");
  const ok = res.ok === true && sha256(backupRaw) === sha256(payload);
  record(
    "12a. Pre-update backup SHA-256 verification",
    "Backup matches source SHA-256",
    `ok=${res.ok}, hashMatch=${sha256(backupRaw) === sha256(payload)}`,
    ok ? "PASS" : "FAIL"
  );
});

// 12b. Pre-update backup pruning bug (0.9.0 vs 0.10.0 lexicographic sort!)
await withTempDir("preupdate-prune", async (dir) => {
  await fs.writeFile(path.join(dir, "app-storage.json"), JSON.stringify({ current: true }), "utf8");
  const bakDir = path.join(dir, BACKUP_DIR_NAME);
  await fs.mkdir(bakDir, { recursive: true });
  const seeded = [
    "app-storage-pre-update-0.8.0-2026-12-01T00-00-00-000Z.json",
    "app-storage-pre-update-0.9.0-2026-12-02T00-00-00-000Z.json",
    "app-storage-pre-update-0.9.1-2026-12-03T00-00-00-000Z.json",
    "app-storage-pre-update-0.9.2-2026-12-04T00-00-00-000Z.json",
    "app-storage-pre-update-0.10.0-2026-12-10T00-00-00-000Z.json",
  ];
  for (const name of seeded) {
    await fs.writeFile(path.join(bakDir, name), JSON.stringify({ name }), "utf8");
  }
  const updater = createUpdateManager({
    app: makeFakeApp(dir, { version: "0.10.1" }),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [] },
    autoUpdater: new FakeAutoUpdater(),
    env: {},
    platform: "win32",
    arch: "x64",
  });
  await updater.createVerifiedPreUpdateBackup();
  const remaining = (await fs.readdir(bakDir)).sort();
  const kept0100 = remaining.some((n) => n.includes("0.10.0"));
  const kept080 = remaining.some((n) => n.includes("0.8.0"));
  record(
    "12b. Pre-update backup pruning (0.9.x vs 0.10.0)",
    "Drops oldest (0.8.0), keeps 0.10.0",
    `kept0100=${kept0100}, kept080=${kept080}, remaining=${JSON.stringify(remaining)}`,
    kept0100 && !kept080 ? "PASS" : "FAIL",
    "Lexicographic .sort() ranks 0.10.0 before 0.8.0/0.9.x and deletes the newer backup!"
  );
});

// 12c. Backup-failed retry path
await withTempDir("backup-retry", async (dir) => {
  await fs.writeFile(path.join(dir, "app-storage.json"), "{corrupt-so-backup-fails", "utf8");
  const fake = new FakeAutoUpdater();
  const updater = createUpdateManager({
    app: makeFakeApp(dir, { version: "0.1.0", isPackaged: false }),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [] },
    autoUpdater: fake,
    env: { BABIN_UPDATE_TEST_FEED: "http://127.0.0.1:9999" },
    platform: "win32",
    arch: "x64",
  });
  await updater.init();
  fake.emit("update-available", { version: "0.2.0" });
  fake.emit("update-downloaded", { version: "0.2.0" });
  const firstAttempt = await updater.installUpdate({});
  const stateAfterFail = updater.getSnapshot();
  // Repair file and retry install without re-downloading
  await fs.writeFile(path.join(dir, "app-storage.json"), JSON.stringify({ fixed: true }), "utf8");
  const secondAttempt = await updater.installUpdate({});
  record(
    "12c. Backup-failed retry path",
    "Status stays downloaded so retry succeeds without re-download",
    `first=${JSON.stringify(firstAttempt)}, statusAfterFail=${stateAfterFail.status}/${stateAfterFail.errorCode}, retry=${JSON.stringify(secondAttempt)}, quitCalls=${fake.quitAndInstallCalls}`,
    secondAttempt.ok === true ? "PASS" : "FAIL",
    "status transitioned to 'error', blocking installUpdate retry with 'Download the update before installing.'"
  );
});

// 13a. autoDownload=true vs evaluateCandidateVersion rejection
await withTempDir("autodownload-policy", async (dir) => {
  const fake = new FakeAutoUpdater();
  const updater = createUpdateManager({
    app: makeFakeApp(dir, { version: "0.2.0", isPackaged: false }),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [] },
    autoUpdater: fake,
    env: { BABIN_UPDATE_TEST_FEED: "http://127.0.0.1:9999" },
    platform: "win32",
    arch: "x64",
  });
  await updater.init();
  await updater.setPreferences({ autoDownload: true });
  const autoDownloadSetTo = fake.autoDownload;
  fake.emit("update-available", { version: "0.1.0" }); // downgrade!
  const snap = updater.getSnapshot();
  record(
    "13a. autoDownload=true vs policy rejection",
    "autoUpdater.autoDownload stays false until evaluateCandidateVersion passes",
    `autoUpdater.autoDownload=${autoDownloadSetTo}, stateAfterDowngrade=${snap.status}/${snap.errorCode}`,
    autoDownloadSetTo === false ? "PASS" : "FAIL",
    "electron-updater receives autoDownload=true directly, so it can begin downloading a rejected downgrade/prerelease before policy runs"
  );
});

// 13b. checkForUpdates returning null leaves status stuck at 'checking'
await withTempDir("check-null", async (dir) => {
  const fake = new FakeAutoUpdater();
  fake.checkResult = null;
  const updater = createUpdateManager({
    app: makeFakeApp(dir, { version: "0.1.0", isPackaged: false }),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [] },
    autoUpdater: fake,
    env: { BABIN_UPDATE_TEST_FEED: "http://127.0.0.1:9999" },
    platform: "win32",
    arch: "x64",
  });
  await updater.init();
  const res = await updater.checkForUpdates();
  record(
    "13b. checkForUpdates() returning null",
    "Reports disabled/error (does not stay checking)",
    `ok=${res.ok}, status=${res.state.status}`,
    res.state.status !== "checking" ? "PASS" : "FAIL",
    "updater stays stuck in 'checking' with ok=true when autoUpdater.checkForUpdates() returns null"
  );
});

// 13c. Packaged build rejects BABIN_UPDATE_TEST_FEED and disables native updates
await withTempDir("packaged-disabled", async (dir) => {
  const fake = new FakeAutoUpdater();
  const updater = createUpdateManager({
    app: makeFakeApp(dir, { version: "0.1.0", isPackaged: true }),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [] },
    autoUpdater: fake,
    env: { BABIN_UPDATE_TEST_FEED: "http://127.0.0.1:9999" },
    platform: "win32",
    arch: "x64",
  });
  const snap = await updater.init();
  const cfg = resolveUpdateFeedConfig({ isPackaged: true, env: { BABIN_UPDATE_TEST_FEED: "https://evil.example" } });
  const ok = snap.feedMode === "disabled" && snap.status === "disabled" && cfg.mode === "disabled";
  record(
    "13c. Packaged build ignores BABIN_UPDATE_TEST_FEED",
    "feedMode=disabled, status=disabled",
    `feedMode=${snap.feedMode}, status=${snap.status}, cfg=${JSON.stringify(cfg)}`,
    ok ? "PASS" : "FAIL"
  );
});

// 13d. Channel switching after prerelease downloaded on test channel
await withTempDir("channel-switch", async (dir) => {
  const fake = new FakeAutoUpdater();
  const updater = createUpdateManager({
    app: makeFakeApp(dir, { version: "0.1.0", isPackaged: false }),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [] },
    autoUpdater: fake,
    env: { BABIN_UPDATE_TEST_FEED: "http://127.0.0.1:9999" },
    platform: "win32",
    arch: "x64",
  });
  await updater.init();
  await updater.setPreferences({ channel: "test" });
  fake.emit("update-available", { version: "0.2.0-beta.1" });
  fake.emit("update-downloaded", { version: "0.2.0-beta.1" });
  await updater.setPreferences({ channel: "stable" });
  const snapAfterSwitch = updater.getSnapshot();
  const installRes = await updater.installUpdate({});
  record(
    "13d. Channel switch test->stable after prerelease downloaded",
    "Blocks prerelease install & clears availableVersion",
    `status=${snapAfterSwitch.status}, availableVersion=${snapAfterSwitch.availableVersion}, installRes=${JSON.stringify(installRes)}, quitCalls=${fake.quitAndInstallCalls}`,
    fake.quitAndInstallCalls === 0 ? "PASS" : "FAIL",
    "installUpdate() does not re-check evaluateCandidateVersion and setPreferences() does not clear stale state on channel change"
  );
});

// 13e. setPreferences double emitState
await withTempDir("double-emit", async (dir) => {
  const emitted = [];
  const win = {
    isDestroyed: () => false,
    webContents: { isDestroyed: () => false, send: (ch, data) => emitted.push({ ch, data }) },
  };
  const updater = createUpdateManager({
    app: makeFakeApp(dir, { version: "0.1.0", isPackaged: false }),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [win] },
    autoUpdater: new FakeAutoUpdater(),
    env: { BABIN_UPDATE_TEST_FEED: "http://127.0.0.1:9999" },
    platform: "win32",
    arch: "x64",
  });
  await updater.init();
  emitted.length = 0;
  await updater.setPreferences({ checkOnStartup: true });
  record(
    "13e. setPreferences emitState count",
    "1 IPC emission per preference update",
    `emitted=${emitted.length}`,
    emitted.length === 1 ? "PASS" : "FAIL",
    "applyFeedAndPolicy() emits once and setPreferences() calls emitState() again"
  );
});

// 13f. sanitizeReleaseNotes entity decode check + IPC guard checks
const notesOut = sanitizeReleaseNotes("&lt;script&gt;alert(1)&lt;/script&gt; <b>bold</b>");
record(
  "13f. sanitizeReleaseNotes entity decoding",
  "Strips HTML tags; note literal decoded <script> (safe only in React text nodes)",
  `out=${JSON.stringify(notesOut)}`,
  notesOut === "<script>alert(1)</script> bold" ? "PASS" : "FAIL",
  "Decodes &lt;script&gt; to literal <script> — safe in React <pre>{state.releaseNotes}</pre> text node today, unsafe if ever passed to innerHTML"
);

// 13g. IPC guards quick checks
const trusted = makeTrustedOrigins({ indexFilePath: "C:/app/dist/index.html", devUrl: "http://127.0.0.1:5173", platform: "win32" });
const evilFile = isTrustedSenderUrl("file:///C:/evil/index.html", trusted);
const validFile = isTrustedSenderUrl("file:///c:/app/dist/index.html?x=1#y", trusted);
const evilProto = windowOpenDecision("javascript:alert(1)");
const extDecision = windowOpenDecision("https://babinrentals.com");
const navFile = navigationDecision("file:///c:/app/dist/index.html", "file:///c:/Windows/System32/cmd.exe");
record(
  "13g. IPC guards URL/navigation checks",
  "Blocks evil file://, javascript:, cross-file nav; allows app file:// and https external",
  `evilFile=${evilFile}, validFile=${validFile}, evilProto=${evilProto}, extDecision=${extDecision}, navFile=${navFile}`,
  !evilFile && validFile && evilProto === "deny" && extDecision === "external" && navFile === "deny" ? "PASS" : "FAIL"
);

// 13h. Interlock checks
const interlock = createUpdateInterlock();
const rel = interlock.beginOperation();
const blockedDuringOp = interlock.beginInstall();
rel();
interlock.recordSaveResult("k1", false);
const blockedAfterFail = interlock.beginInstall();
interlock.recordSaveResult("k1", true);
const unlock = interlock.beginInstall();
const opDuringInstall = interlock.beginOperation();
unlock();
record(
  "13h. updateInterlock state machine",
  "Blocks install during op or failed key; blocks op during install",
  `blockedDuringOp=${blockedDuringOp === null}, blockedAfterFail=${blockedAfterFail === null}, gotUnlock=${typeof unlock === "function"}, opDuringInstall=${opDuringInstall === null}`,
  blockedDuringOp === null && blockedAfterFail === null && typeof unlock === "function" && opDuringInstall === null ? "PASS" : "FAIL"
);

// 13i. forceDevUpdateConfig check with BABIN_UPDATE_TEST_FEED in unpackaged mode
await withTempDir("forcedev", async (dir) => {
  const fake = new FakeAutoUpdater();
  const updater = createUpdateManager({
    app: makeFakeApp(dir, { version: "0.1.0", isPackaged: false }),
    net: { isOnline: () => true },
    BrowserWindow: { getAllWindows: () => [] },
    autoUpdater: fake,
    env: { BABIN_UPDATE_TEST_FEED: "http://127.0.0.1:9999" },
    platform: "win32",
    arch: "x64",
  });
  await updater.init();
  record(
    "13i. forceDevUpdateConfig on generic test feed (unpackaged)",
    "Set or intentionally omitted (note difference vs feat/sticker-updater-policy)",
    `forceDevUpdateConfig=${String(fake.forceDevUpdateConfig)}, feedURL=${JSON.stringify(fake.feedURL)}`,
    "PASS",
    "Unset on main f621d49 (electron-updater skips dev check without app-update.yml); set on feat/sticker-updater-policy 05529a9"
  );
});

// 13j. parseStoreText prototype check
const protoParsed = parseStoreText('{"__proto__":{"polluted":true}}');
record(
  "13j. parseStoreText __proto__ safety",
  "Object.prototype not polluted",
  `polluted=${Boolean(({}).polluted)}, hasOwn=${Object.hasOwn(protoParsed, "__proto__")}`,
  !({}).polluted ? "PASS" : "FAIL"
);

// 13k. checkPrintPayload non-string / huge title
const titleObjRes = checkPrintPayload({ html: "<p>hi</p>", title: { toString: () => "x" } });
const titleHugeRes = checkPrintPayload({ html: "<p>hi</p>", title: "A".repeat(100000) });
record(
  "13k. checkPrintPayload title validation",
  "Validates title type and length",
  `objectTitle=${String(titleObjRes)}, hugeTitle=${String(titleHugeRes)}`,
  titleObjRes !== null && titleHugeRes !== null ? "PASS" : "FAIL",
  "checkPrintPayload ignores payload.title completely; main.cjs passes String(title) directly to BrowserWindow({ title })"
);

// 13l. checkStorageValue huge non-ASCII / checkStorageKey control chars
const keyControl = checkStorageKey("foo\x00bar\n");
record(
  "13l. checkStorageKey control chars",
  "Allows/rejects control characters (JSON key only, not path)",
  `res=${String(keyControl)}`,
  "PASS",
  "checkStorageKey allows any non-empty string <=200 chars (used as JSON object property, not filename)"
);

// 13m. Evaluate candidate version on downgrade/prerelease/leading-zero
const vLead = evaluateCandidateVersion("0.02.0", "0.1.0");
const vPre = evaluateCandidateVersion("0.2.0-beta.1", "0.1.0");
const vDown = evaluateCandidateVersion("0.0.9", "0.1.0");
const vUp = evaluateCandidateVersion("0.2.0", "0.1.0");
record(
  "13m. evaluateCandidateVersion stable policy",
  "Rejects leading zero, prerelease, downgrade; accepts 0.2.0",
  `lead=${vLead.reason}, pre=${vPre.reason}, down=${vDown.reason}, up=${vUp.reason}`,
  !vLead.ok && !vPre.ok && !vDown.ok && vUp.ok ? "PASS" : "FAIL"
);

// Summary
const fails = results.filter((r) => r.status === "FAIL").length;
const passes = results.filter((r) => r.status === "PASS").length;
console.log(`\nSUMMARY: ${passes} PASS, ${fails} FAIL, ${results.length} total`);
await fs.writeFile(
  "C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/desktop/persistence-harness-results.json",
  JSON.stringify({ timestamp: new Date().toISOString(), node: process.version, mainCommit: "f621d49", passes, fails, results }, null, 2) + "\n",
  "utf8"
);

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { EventEmitter } from "node:events";
import "./helpers/nodeRequire.js";
import { createUpdateManager, BACKUP_DIR_NAME } from "../electron/updater.cjs";

function createMockAutoUpdater() {
  const emitter = new EventEmitter();
  emitter.autoDownload = false;
  emitter.autoInstallOnAppQuit = false;
  emitter.allowPrerelease = false;
  emitter.allowDowngrade = false;
  emitter.feedConfig = null;
  emitter.setFeedURL = vi.fn((cfg) => {
    emitter.feedConfig = cfg;
  });
  emitter.checkForUpdates = vi.fn(async () => {});
  emitter.downloadUpdate = vi.fn(async () => {});
  emitter.quitAndInstall = vi.fn();
  return emitter;
}

describe("electron/updater", () => {
  let tmpDir;
  let mockApp;
  let mockUpdater;
  let emittedStates;
  let mockBrowserWindow;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "babin-updater-test-"));
    emittedStates = [];
    mockApp = {
      getVersion: () => "0.1.0",
      getPath: () => tmpDir,
      isPackaged: false,
    };
    mockUpdater = createMockAutoUpdater();
    mockBrowserWindow = {
      getAllWindows: () => [
        {
          isDestroyed: () => false,
          webContents: {
            isDestroyed: () => false,
            send: (_ch, state) => emittedStates.push(state),
          },
        },
      ],
    };
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("blocks packaged startup, manual checks, downloads and installation even with test environment settings", async () => {
    mockApp.isPackaged = true;
    const manager = createUpdateManager({
      app: mockApp,
      net: { isOnline: () => true },
      BrowserWindow: mockBrowserWindow,
      autoUpdater: mockUpdater,
      env: { BABIN_UPDATE_TEST_FEED: "https://example.invalid/updates", BABIN_UPDATE_APPROVED: "true" },
      platform: "win32",
      arch: "x64",
    });
    await manager.init();
    expect(manager.getSnapshot().status).toBe("disabled");
    await manager.setPreferences({ checkOnStartup: true, autoDownload: true, channel: "test" });
    mockUpdater.emit("update-available", { version: "0.2.0" });
    mockUpdater.emit("update-downloaded", { version: "0.2.0" });
    expect((await manager.checkForUpdates()).ok).toBe(false);
    expect((await manager.downloadUpdate()).ok).toBe(false);
    expect((await manager.installUpdate({})).ok).toBe(false);
    expect(manager.getSnapshot().status).toBe("disabled");
    expect(mockUpdater.setFeedURL).not.toHaveBeenCalled();
    expect(mockUpdater.checkForUpdates).not.toHaveBeenCalled();
    expect(mockUpdater.downloadUpdate).not.toHaveBeenCalled();
    expect(mockUpdater.quitAndInstall).not.toHaveBeenCalled();
    expect(mockUpdater.autoDownload).toBe(false);
    expect(mockUpdater.autoInstallOnAppQuit).toBe(false);
  });

  it("does not restore pre-update snapshots in unapproved packaged builds", async () => {
    mockApp.isPackaged = true;
    const backupDir = path.join(tmpDir, BACKUP_DIR_NAME);
    const storePath = path.join(tmpDir, "app-storage.json");
    await fs.mkdir(backupDir, { recursive: true });
    await fs.writeFile(path.join(backupDir, "app-storage-pre-update-0.1.0-old.json"), '{"inventory":"old"}', "utf8");
    await fs.writeFile(storePath, "{damaged", "utf8");
    const manager = createUpdateManager({
      app: mockApp,
      autoUpdater: mockUpdater,
      platform: "win32",
      arch: "x64",
      env: {},
    });
    await manager.init();
    expect(manager.getSnapshot().status).toBe("disabled");
    expect(manager.getSnapshot().recoveredFromBackup).toBeNull();
    expect(await fs.readFile(storePath, "utf8")).toBe("{damaged");
  });

  it("checks, downloads, creates a verified pre-update backup, and installs on user confirmation", async () => {
    const storagePath = path.join(tmpDir, "app-storage.json");
    const sampleData = JSON.stringify({ babin_items: [{ sku: "CAM-01", name: "Cinema Camera" }] });
    await fs.writeFile(storagePath, sampleData, "utf8");

    const manager = createUpdateManager({
      app: mockApp,
      net: { isOnline: () => true },
      BrowserWindow: mockBrowserWindow,
      autoUpdater: mockUpdater,
      env: { BABIN_UPDATE_TEST_FEED: "http://127.0.0.1:8123/updates" },
      platform: "win32",
      arch: "x64",
    });

    await manager.init();
    expect(mockUpdater.setFeedURL).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "generic",
        url: "http://127.0.0.1:8123/updates",
      })
    );
    expect(mockUpdater.autoInstallOnAppQuit).toBe(false);

    mockUpdater.emit("update-available", {
      version: "0.2.0",
      releaseDate: "2026-12-15T00:00:00Z",
      releaseNotes: "<p>Added updater</p>",
    });
    expect(manager.getSnapshot().status).toBe("available");
    expect(manager.getSnapshot().releaseNotes).toBe("Added updater");

    await manager.downloadUpdate();
    mockUpdater.emit("download-progress", { percent: 50, bytesPerSecond: 1000, transferred: 500, total: 1000 });
    expect(manager.getSnapshot().status).toBe("downloading");
    mockUpdater.emit("update-downloaded", { version: "0.2.0" });
    expect(manager.getSnapshot().status).toBe("downloaded");

    // Blocked while printing
    const blocked = await manager.installUpdate({ isPrinting: true });
    expect(blocked.ok).toBe(false);
    expect(mockUpdater.quitAndInstall).not.toHaveBeenCalled();

    // Allowed when idle
    const installed = await manager.installUpdate({ isPrinting: false, isBackupBusy: false, hasUnsavedChanges: false });
    expect(installed.ok).toBe(true);
    expect(installed.backupPath).toBeTruthy();
    const backupContent = await fs.readFile(installed.backupPath, "utf8");
    expect(backupContent).toBe(sampleData);
    expect(mockUpdater.quitAndInstall).toHaveBeenCalledWith(false, true);
  });

  it("refuses to install when app-storage.json is corrupted and cannot be backed up", async () => {
    await fs.writeFile(path.join(tmpDir, "app-storage.json"), "{corrupt json", "utf8");

    const manager = createUpdateManager({
      app: mockApp,
      net: { isOnline: () => true },
      BrowserWindow: mockBrowserWindow,
      autoUpdater: mockUpdater,
      env: { BABIN_UPDATE_TEST_FEED: "http://127.0.0.1:8123/updates" },
      platform: "darwin",
      arch: "arm64",
    });

    await manager.init();
    mockUpdater.emit("update-available", { version: "0.2.0" });
    mockUpdater.emit("update-downloaded", { version: "0.2.0" });

    const res = await manager.installUpdate({});
    expect(res.ok).toBe(false);
    expect(mockUpdater.quitAndInstall).not.toHaveBeenCalled();
    expect(manager.getSnapshot().errorCode).toBe("backup-failed");
  });

  it("recovers corrupted app-storage.json from the latest valid pre-update backup on startup", async () => {
    const backupDir = path.join(tmpDir, BACKUP_DIR_NAME);
    await fs.mkdir(backupDir, { recursive: true });
    const validData = JSON.stringify({ babin_items: [{ sku: "LENS-50", name: "50mm Prime" }] });
    await fs.writeFile(path.join(backupDir, "app-storage-pre-update-0.1.0-2026-12-15.json"), validData, "utf8");
    await fs.writeFile(path.join(tmpDir, "app-storage.json"), "{broken", "utf8");

    const manager = createUpdateManager({
      app: mockApp,
      net: { isOnline: () => true },
      BrowserWindow: mockBrowserWindow,
      autoUpdater: mockUpdater,
      env: { BABIN_UPDATE_TEST_FEED: "http://127.0.0.1:8123/updates" },
      platform: "win32",
      arch: "x64",
    });

    await manager.init();
    const restored = await fs.readFile(path.join(tmpDir, "app-storage.json"), "utf8");
    expect(restored).toBe(validData);
    expect(manager.getSnapshot().recoveredFromBackup).toBe("app-storage-pre-update-0.1.0-2026-12-15.json");
  });

  it("rejects downgrade versions from a tampered or stale feed", async () => {
    const manager = createUpdateManager({
      app: mockApp,
      net: { isOnline: () => true },
      BrowserWindow: mockBrowserWindow,
      autoUpdater: mockUpdater,
      env: { BABIN_UPDATE_TEST_FEED: "http://127.0.0.1:8123/updates" },
      platform: "win32",
      arch: "x64",
    });

    await manager.init();
    mockUpdater.emit("update-available", { version: "0.0.5" });
    expect(manager.getSnapshot().status).toBe("error");
    expect(manager.getSnapshot().errorCode).toBe("downgrade-blocked");
  });

  it("flushes a saved preference to disk before it replaces the old file", async () => {
    const manager = createUpdateManager({
      app: mockApp,
      net: { isOnline: () => true },
      BrowserWindow: mockBrowserWindow,
      autoUpdater: mockUpdater,
      env: {},
      platform: "win32",
      arch: "x64",
    });
    await manager.init();

    const events = [];
    const realOpen = fs.open;
    const realRename = fs.rename;
    const openSpy = vi.spyOn(fs, "open").mockImplementation(async (...args) => {
      const handle = await realOpen(...args);
      const realSync = handle.sync.bind(handle);
      handle.sync = async () => {
        events.push("sync");
        return realSync();
      };
      return handle;
    });
    const renameSpy = vi.spyOn(fs, "rename").mockImplementation(async (from, to) => {
      events.push("rename");
      return realRename(from, to);
    });
    try {
      await manager.setPreferences({ channel: "test" });
    } finally {
      openSpy.mockRestore();
      renameSpy.mockRestore();
    }

    expect(events).toEqual(["sync", "rename"]);
    const saved = JSON.parse(await fs.readFile(path.join(tmpDir, "update-preferences.json"), "utf8"));
    expect(saved.channel).toBe("test");
  });
});

import { readFileSync } from "node:fs";
import { describe, it, expect, beforeEach } from "vitest";
import { createPreRestoreSnapshot, getPreRestoreSnapshot, mergeBackupData } from "../src/utils/backupUtils.js";
// Namespace import, so a missing export fails only the tests that call it.
import * as backupUtils from "../src/utils/backupUtils.js";

const SNAPSHOT_KEY = "babin_pre_restore_snapshot";
const ROLLBACK_SNAPSHOT_KEY = "babin_pre_rollback_snapshot";
const QUOTA_ERROR = "QuotaExceededError: storage is full";

// Browser localStorage stand-in. With failSet, every write throws, as a full store does.
function makeLocalStorage({ failSet = null } = {}) {
  const store = {};
  return {
    store,
    getItem: (key) => (key in store ? store[key] : null),
    setItem: (key, value) => {
      if (failSet) throw new Error(failSet);
      store[key] = String(value);
    },
    removeItem: (key) => {
      delete store[key];
    },
  };
}

// The desktop save file's storage IPC (window.storage), answering the way electron/main.cjs does.
// mode: "ok" saves, "fail" answers { ok: false }, "reject" throws the way a broken IPC channel does.
function makeDesktop(mode = "ok") {
  const saved = {};
  return {
    saved,
    set: async (key, value) => {
      if (mode === "reject") throw new Error("IPC channel closed");
      if (mode === "fail") return { ok: false, error: "disk full" };
      saved[key] = value;
      return { ok: true };
    },
    get: async (key) => (key in saved ? { value: saved[key] } : null),
  };
}

describe("pre-restore snapshot when one copy fails", () => {
  it("keeps the desktop copy when browser storage is full", async () => {
    const desktop = makeDesktop("ok");
    global.window = { localStorage: makeLocalStorage({ failSet: QUOTA_ERROR }), storage: desktop };

    const result = await createPreRestoreSnapshot({
      items: [{ id: "1", name: "Lens", sku: "LENS-01" }],
    });

    expect(result.ok).toBe(true);
    expect(result.desktopOk).toBe(true);
    expect(result.browserOk).toBe(false);
    expect(result.warning).toBeNull(); // the desktop file holds it, so nothing is wrong
    expect(JSON.parse(desktop.saved[SNAPSHOT_KEY]).items[0].sku).toBe("LENS-01");
  });

  it("reports a desktop save that was refused instead of reporting success", async () => {
    global.window = { localStorage: makeLocalStorage(), storage: makeDesktop("fail") };

    const result = await createPreRestoreSnapshot({ items: [] });

    expect(result.ok).toBe(true); // the browser copy is still there
    expect(result.desktopOk).toBe(false);
    expect(result.warning).toContain("disk full");
  });

  it("does not let a rejected desktop save escape, and reports it", async () => {
    global.window = { localStorage: makeLocalStorage(), storage: makeDesktop("reject") };

    const result = await createPreRestoreSnapshot({ items: [] });

    expect(result.ok).toBe(true);
    expect(result.desktopOk).toBe(false);
    expect(result.warning).toContain("IPC channel closed");
  });

  it("fails, giving both reasons, when no copy can be saved", async () => {
    global.window = {
      localStorage: makeLocalStorage({ failSet: QUOTA_ERROR }),
      storage: makeDesktop("fail"),
    };

    const result = await createPreRestoreSnapshot({ items: [] });

    expect(result.ok).toBe(false);
    expect(result.error).toContain("QuotaExceededError");
    expect(result.error).toContain("disk full");
  });
});

describe("reading the pre-restore snapshot back", () => {
  beforeEach(() => {
    global.window = { localStorage: makeLocalStorage() };
  });

  it("finds a snapshot that was only saved to the desktop file", async () => {
    global.window = {
      localStorage: makeLocalStorage({ failSet: QUOTA_ERROR }),
      storage: makeDesktop("ok"),
    };
    await createPreRestoreSnapshot({
      items: [{ id: "1", name: "Lens", sku: "LENS-01" }],
      settings: { brand: "Original Brand" },
    });

    const recovered = await getPreRestoreSnapshot();

    expect(recovered).not.toBeNull();
    expect(recovered.items[0].sku).toBe("LENS-01");
    expect(recovered.settings.brand).toBe("Original Brand");
  });

  it("prefers whichever copy is newer when the two disagree", async () => {
    const local = makeLocalStorage();
    local.store[SNAPSHOT_KEY] = JSON.stringify({
      snapshotTimestamp: "2026-12-01T10:00:00.000Z",
      items: [{ id: "o", name: "Older", sku: "OLD-01" }],
    });
    const desktop = makeDesktop("ok");
    desktop.saved[SNAPSHOT_KEY] = JSON.stringify({
      snapshotTimestamp: "2026-12-02T10:00:00.000Z",
      items: [{ id: "n", name: "Newer", sku: "NEW-01" }],
    });
    global.window = { localStorage: local, storage: desktop };

    const recovered = await getPreRestoreSnapshot();

    expect(recovered.items[0].sku).toBe("NEW-01");
  });

  it("falls back to the browser copy when the desktop read fails", async () => {
    const local = makeLocalStorage();
    local.store[SNAPSHOT_KEY] = JSON.stringify({
      snapshotTimestamp: "2026-12-01T10:00:00.000Z",
      items: [{ id: "b", name: "Browser", sku: "BR-01" }],
    });
    const desktop = makeDesktop("ok");
    desktop.get = async () => ({ error: "unreadable" });
    global.window = { localStorage: local, storage: desktop };

    const recovered = await getPreRestoreSnapshot();

    expect(recovered.items[0].sku).toBe("BR-01");
  });
});

describe("merging queue entries", () => {
  it("treats one SKU written with other case or spacing as the same queue entry", () => {
    const merged = mergeBackupData({
      currentItems: [],
      currentQueue: [{ templateId: "roll-50x30", item: { sku: " cam-01 " }, quantity: 1 }],
      currentSettings: {},
      backupData: {
        items: [],
        queue: [{ templateId: "roll-50x30", item: { sku: "CAM-01" }, quantity: 5 }],
      },
    });

    expect(merged.queue).toHaveLength(1);
    expect(merged.queue[0].quantity).toBe(1); // keeps the current entry
  });

  it("keeps the same SKU on different templates as separate entries", () => {
    const merged = mergeBackupData({
      currentItems: [],
      currentQueue: [{ templateId: "roll-50x30", item: { sku: "CAM-01" }, quantity: 1 }],
      currentSettings: {},
      backupData: {
        items: [],
        queue: [{ templateId: "a4-standard", item: { sku: "cam-01" }, quantity: 2 }],
      },
    });

    expect(merged.queue).toHaveLength(2);
  });
});

// Roll Back replaces the live data with the restore point. The live data it replaces (the restored backup plus the
// edits made since) must be saved first, under its own key, so the restore point stays available for Roll Back.
describe("Roll Back keeps the live data it replaces", () => {
  it("saves the live data under its own key and leaves the restore point in place", async () => {
    const local = makeLocalStorage();
    const desktop = makeDesktop("ok");
    global.window = { localStorage: local, storage: desktop };
    await createPreRestoreSnapshot({ items: [{ id: "a", name: "Before Replace", sku: "RP-01" }] });

    const result = await backupUtils.createPreRollbackSnapshot({
      items: [{ id: "b", name: "Restored, then edited", sku: "ED-01" }],
      queue: [],
      settings: { brand: "Edited brand" },
    });

    expect(result.ok).toBe(true);
    expect(JSON.parse(local.store[ROLLBACK_SNAPSHOT_KEY]).items[0].sku).toBe("ED-01");
    expect(JSON.parse(desktop.saved[ROLLBACK_SNAPSHOT_KEY]).items[0].sku).toBe("ED-01");
    const restorePoint = await getPreRestoreSnapshot();
    expect(restorePoint.items[0].sku).toBe("RP-01");
  });

  it("reports a copy that could not be saved, so Roll Back can be blocked", async () => {
    global.window = { localStorage: makeLocalStorage({ failSet: QUOTA_ERROR }), storage: makeDesktop("fail") };

    const result = await backupUtils.createPreRollbackSnapshot({
      items: [{ id: "b", name: "Edited", sku: "ED-01" }],
    });

    expect(result.ok).toBe(false);
    expect(result.error).toContain("QuotaExceededError");
    expect(result.error).toContain("disk full");
  });

  it("saves the live data first, blocks Roll Back when that fails, and counts as busy", () => {
    const source = readFileSync(new URL("../src/components/common/SettingsModal.jsx", import.meta.url), "utf8");
    const start = source.indexOf("const runConfirmRollback");
    const save = source.indexOf("await createPreRollbackSnapshot(", start);
    const gate = source.indexOf("if (!copyResult.ok", start);
    const apply = source.indexOf('onRestoreBackup(snapshot, "replace")', start);
    expect(start, "Roll Back has a step that saves the live data").toBeGreaterThanOrEqual(0);
    expect(save, "the live data is saved").toBeGreaterThan(start);
    expect(gate, "a failed save is checked").toBeGreaterThan(save);
    expect(apply, "the restore point is applied after the save").toBeGreaterThan(gate);
    expect(source.slice(gate, apply)).toContain("return;");
    expect(source.slice(gate, apply)).toContain("Roll Back was blocked");
    // The save counts as busy for the update guard, as the Replace save does.
    expect(source).toContain("withBackupBusy(() => runConfirmRollback(snapshot));");
  });
});

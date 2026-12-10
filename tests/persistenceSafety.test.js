import { describe, it, expect, beforeEach } from "vitest";
import { createPreRestoreSnapshot, getPreRestoreSnapshot, mergeBackupData } from "../src/utils/backupUtils.js";

const SNAPSHOT_KEY = "babin_pre_restore_snapshot";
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

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { storeSave, storeLoad, storeLoadChecked, STORAGE_ERROR_EVENT } from "../src/utils/storage.js";

// A stand-in for the browser window: an event target with optional desktop storage and localStorage.
function makeLocalStorage({ full = false } = {}) {
  const data = new Map();
  return {
    data,
    setItem(k, v) {
      if (full) throw new Error("QuotaExceededError");
      data.set(k, String(v));
    },
    getItem(k) {
      return data.has(k) ? data.get(k) : null;
    },
  };
}

function makeDesktopStorage(mode = "ok") {
  const data = new Map();
  return {
    data,
    async set(k, v) {
      if (mode === "throw") throw new Error("IPC channel closed");
      if (mode === "fail") return { ok: false, error: "Disk is full" };
      data.set(k, v);
      return { ok: true };
    },
    async get(k) {
      return data.has(k) ? { value: data.get(k) } : null;
    },
  };
}

let events;
let savedWindow;

function installWindow({ desktop, local } = {}) {
  const w = new EventTarget();
  if (desktop) w.storage = desktop;
  if (local) w.localStorage = local;
  w.addEventListener(STORAGE_ERROR_EVENT, (e) => events.push(e.detail));
  globalThis.window = w;
  return w;
}

beforeEach(() => {
  events = [];
  savedWindow = globalThis.window;
});

afterEach(() => {
  if (savedWindow === undefined) delete globalThis.window;
  else globalThis.window = savedWindow;
});

describe("storeSave", () => {
  it("uses the event name the app listens for", () => {
    expect(STORAGE_ERROR_EVENT).toBe("babin-storage-error");
  });

  it("saves to both stores in the desktop app and reports success", async () => {
    const desktop = makeDesktopStorage("ok");
    const local = makeLocalStorage();
    installWindow({ desktop, local });
    const res = await storeSave("babin_items", [{ sku: "CAM-1" }]);
    expect(res).toEqual({ ok: true, electronOk: true, localOk: true, error: null });
    expect(desktop.data.get("babin_items")).toBe('[{"sku":"CAM-1"}]');
    expect(local.data.get("babin_items")).toBe('[{"sku":"CAM-1"}]');
    expect(events).toHaveLength(0);
  });

  it("is still ok when only localStorage is full in the desktop app (big logo)", async () => {
    installWindow({ desktop: makeDesktopStorage("ok"), local: makeLocalStorage({ full: true }) });
    const res = await storeSave("babin_settings", { customLogo: "data:image/png;base64,AAAA" });
    expect(res.ok).toBe(true);
    expect(res.electronOk).toBe(true);
    expect(res.localOk).toBe(false);
    expect(events).toHaveLength(0);
  });

  it("reports a desktop save that returns ok:false", async () => {
    installWindow({ desktop: makeDesktopStorage("fail"), local: makeLocalStorage() });
    const res = await storeSave("babin_queue", []);
    expect(res.ok).toBe(false);
    expect(res.electronOk).toBe(false);
    expect(res.localOk).toBe(true);
    expect(res.error).toBe("Disk is full");
    expect(events).toHaveLength(1);
    expect(events[0].key).toBe("babin_queue");
    expect(events[0].error).toBe("Disk is full");
  });

  it("reports a desktop save that throws, and does not throw itself", async () => {
    installWindow({ desktop: makeDesktopStorage("throw"), local: makeLocalStorage() });
    const res = await storeSave("babin_items", []);
    expect(res.ok).toBe(false);
    expect(res.error).toBe("IPC channel closed");
    expect(events).toHaveLength(1);
  });

  it("reports when both stores fail", async () => {
    installWindow({ desktop: makeDesktopStorage("fail"), local: makeLocalStorage({ full: true }) });
    const res = await storeSave("babin_items", []);
    expect(res).toMatchObject({ ok: false, electronOk: false, localOk: false });
    expect(events).toHaveLength(1);
    expect(events[0].localOk).toBe(false);
  });

  it("in a browser, reports when localStorage fails", async () => {
    installWindow({ local: makeLocalStorage({ full: true }) });
    const res = await storeSave("babin_items", []);
    expect(res.ok).toBe(false);
    expect(res.electronOk).toBeNull();
    expect(res.localOk).toBe(false);
    expect(events).toHaveLength(1);
  });

  it("in a browser, saves to localStorage", async () => {
    const local = makeLocalStorage();
    installWindow({ local });
    const res = await storeSave("babin_page", "print");
    expect(res).toEqual({ ok: true, electronOk: null, localOk: true, error: null });
    expect(local.data.get("babin_page")).toBe('"print"');
  });

  it("reports data that cannot be turned into JSON without throwing", async () => {
    installWindow({ local: makeLocalStorage() });
    const loop = {};
    loop.self = loop;
    const res = await storeSave("babin_items", loop);
    expect(res.ok).toBe(false);
    expect(events).toHaveLength(1);
  });
});

describe("storeLoad", () => {
  it("prefers the desktop copy and falls back to localStorage", async () => {
    const desktop = makeDesktopStorage("ok");
    const local = makeLocalStorage();
    installWindow({ desktop, local });
    local.setItem("a", JSON.stringify("from-local"));
    expect(await storeLoad("a")).toBe("from-local");
    await desktop.set("a", JSON.stringify("from-desktop"));
    expect(await storeLoad("a")).toBe("from-desktop");
    expect(await storeLoad("missing")).toBeNull();
  });
});

describe("storeLoadChecked", () => {
  it("returns a saved value, read from the desktop copy", async () => {
    installWindow({ desktop: makeDesktopStorage("ok") });
    await window.storage.set("babin_job_history", JSON.stringify({ version: 1, events: [] }));
    expect(await storeLoadChecked("babin_job_history")).toEqual({
      ok: true,
      value: { version: 1, events: [] },
      error: null,
    });
  });

  it("reports nothing saved as ok with no value, so the first save may begin", async () => {
    installWindow({ desktop: makeDesktopStorage("ok"), local: makeLocalStorage() });
    expect(await storeLoadChecked("babin_job_history")).toEqual({
      ok: true,
      value: null,
      error: null,
    });
  });

  it("falls back to localStorage when the desktop has nothing", async () => {
    const local = makeLocalStorage();
    local.setItem("babin_job_history", JSON.stringify({ version: 1, events: [] }));
    installWindow({ desktop: makeDesktopStorage("ok"), local });
    const r = await storeLoadChecked("babin_job_history");
    expect(r.ok).toBe(true);
    expect(r.value).toEqual({ version: 1, events: [] });
  });

  it("reports a desktop read that failed, instead of an empty store", async () => {
    installWindow({
      desktop: {
        async get() {
          return { error: "disk offline" };
        },
      },
      local: makeLocalStorage(),
    });
    const r = await storeLoadChecked("babin_job_history");
    expect(r.ok).toBe(false);
    expect(r.value).toBeNull();
    expect(r.error).toMatch(/disk offline/);
  });

  it("reports a desktop read that throws", async () => {
    installWindow({
      desktop: {
        async get() {
          throw new Error("IPC channel closed");
        },
      },
    });
    const r = await storeLoadChecked("babin_job_history");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/IPC channel closed/);
  });

  it("reports a saved value that cannot be read as JSON", async () => {
    const desktop = makeDesktopStorage("ok");
    installWindow({ desktop });
    await desktop.set("babin_job_history", "{not json");
    const r = await storeLoadChecked("babin_job_history");
    expect(r.ok).toBe(false);
    expect(r.value).toBeNull();
  });
});

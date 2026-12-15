import { describe, it, expect } from "vitest";
import {
  collectJobHistoryBackup,
  collectProfileBackup,
  collectProfileBackupWithNotes,
  leftOutNote,
  applyProfileBackup,
  pickProfileBackup,
  profileBackupErrors,
  profileBackupSummary,
} from "../src/utils/profileBackup.js";
import { validateBackupPayload } from "../src/utils/backupUtils.js";
import {
  activeMediaFor,
  normalizeMediaStore,
  presetMediaProfiles,
  setActiveMedia,
  upsertMediaProfile,
} from "../src/utils/mediaProfiles.js";
import {
  defaultPrinterProfile,
  emptyPrinterStore,
  normalizePrinterStore,
  upsertPrinterProfile,
} from "../src/utils/calibration.js";
import { STORE_KEYS } from "../src/config/tokens.js";

function memoryStore(initial = {}) {
  const data = {};
  for (const [key, value] of Object.entries(initial)) data[key] = JSON.stringify(value);
  const read = (key) => (key in data ? JSON.parse(data[key]) : null);
  return {
    data,
    load: async (key) => read(key),
    loadChecked: async (key) => ({ ok: true, value: read(key), error: null }),
    save: async (key, value) => {
      data[key] = JSON.stringify(value);
      return { ok: true };
    },
  };
}

const presetById = (id) => presetMediaProfiles().find((p) => p.id === id);

describe("collecting profiles for a backup", () => {
  it("collects the saved stock and calibration, with the defaults where nothing is saved", async () => {
    const backup = await collectProfileBackup(memoryStore().load);
    expect(backup.mediaProfiles.profiles).toHaveLength(presetMediaProfiles().length);
    expect(backup.printerCalibration.profiles).toEqual([]);
    expect(backup.cutterCalibration.profile).toBe(null);
  });

  it("rejects an unreadable saved calibration instead of backing up empty defaults", async () => {
    const load = async () => null;
    const checked = async (key) =>
      key === STORE_KEYS.printerCalibration ? { ok: false, error: "Storage read failed" } : { ok: true, value: null };
    await expect(collectProfileBackup(load, checked)).rejects.toThrow("Storage read failed");
  });

  it("rejects an invalid calibration instead of silently dropping it from a safety backup", async () => {
    const store = memoryStore({
      [STORE_KEYS.printerCalibration]: { profiles: [{ id: "bad", kind: "nope" }] },
    });
    await expect(collectProfileBackup(store.load, store.loadChecked)).rejects.toThrow("complete safety backup");
  });

  it("keeps only the profile keys when it builds a snapshot", () => {
    expect(
      pickProfileBackup({
        mediaProfiles: { profiles: [] },
        items: [1],
        cutterCalibration: null,
        printerCalibration: "x",
      })
    ).toEqual({
      mediaProfiles: { profiles: [] },
    });
  });
});

describe("validating profiles in a backup file", () => {
  it("accepts the profile sections and counts them", () => {
    const printer = upsertPrinterProfile(emptyPrinterStore(), defaultPrinterProfile("a4", { id: "p-a4" }));
    const result = validateBackupPayload({
      version: "1.0",
      settings: {},
      items: [],
      queue: [],
      mediaProfiles: normalizeMediaStore(null),
      printerCalibration: printer,
      cutterCalibration: { schema: 1, profile: null },
    });
    expect(result.isValid).toBe(true);
    expect(result.summary).toMatchObject({
      stockProfilesCount: 8,
      printerProfilesCount: 1,
      hasCutterProfile: false,
    });
  });

  it("rejects a malformed stock or cutter section with a clear message", () => {
    const result = validateBackupPayload({
      version: "1.0",
      items: [],
      queue: [],
      mediaProfiles: { profiles: "six" },
      cutterCalibration: "none",
    });
    expect(result.isValid).toBe(false);
    expect(result.errors.join(" ")).toContain("'mediaProfiles'");
    expect(result.errors.join(" ")).toContain("'cutterCalibration'");
    expect(profileBackupErrors({})).toEqual([]);
  });

  it("treats a backup from before profiles existed exactly as before", () => {
    const result = validateBackupPayload({ version: "1.0", items: [], queue: [], settings: {} });
    expect(result.isValid).toBe(true);
    expect(result.summary).toMatchObject({
      stockProfilesCount: 0,
      printerProfilesCount: 0,
      hasCutterProfile: false,
    });
  });
});

describe("restoring profiles from a backup", () => {
  it("replace writes the backup's stock over what is saved", async () => {
    const mem = memoryStore({ [STORE_KEYS.mediaProfiles]: normalizeMediaStore(null) });
    const incoming = setActiveMedia(normalizeMediaStore(null), "thermal:Roll", "media-thermal-62x29-die-cut");
    const { written } = await applyProfileBackup({ mediaProfiles: incoming }, "replace", mem);
    expect(written).toEqual(["stock profiles"]);
    const saved = normalizeMediaStore(JSON.parse(mem.data[STORE_KEYS.mediaProfiles]));
    expect(activeMediaFor(saved, "thermal:Roll").id).toBe("media-thermal-62x29-die-cut");
  });

  it("merge keeps the stock chosen on this computer and adds stock only the backup has", async () => {
    const local = setActiveMedia(normalizeMediaStore(null), "thermal:Roll", "media-thermal-continuous");
    const fromBackup = upsertMediaProfile(
      normalizeMediaStore(null),
      { ...presetById("media-inkjet-a4"), id: "media-from-backup", name: "From the backup sheet" },
      true
    );
    const backupStore = setActiveMedia(fromBackup, "thermal:Roll", "media-thermal-62x29-die-cut");
    const mem = memoryStore({ [STORE_KEYS.mediaProfiles]: local });
    await applyProfileBackup({ mediaProfiles: backupStore }, "merge", mem);
    const merged = normalizeMediaStore(JSON.parse(mem.data[STORE_KEYS.mediaProfiles]));
    expect(activeMediaFor(merged, "thermal:Roll").id).toBe("media-thermal-continuous");
    expect(merged.profiles.some((p) => p.id === "media-from-backup")).toBe(true);
  });

  it("merge takes the newer version of a profile that is in both", async () => {
    const local = normalizeMediaStore({
      profiles: [{ ...presetById("media-inkjet-a4"), name: "Local name", version: 3 }],
    });
    const backup = normalizeMediaStore({
      profiles: [{ ...presetById("media-inkjet-a4"), name: "Backup newer", version: 5 }],
    });
    const mem = memoryStore({ [STORE_KEYS.mediaProfiles]: local });
    await applyProfileBackup({ mediaProfiles: backup }, "merge", mem);
    const merged = normalizeMediaStore(JSON.parse(mem.data[STORE_KEYS.mediaProfiles]));
    expect(merged.profiles.find((p) => p.id === "media-inkjet-a4").name).toBe("Backup newer");
  });

  it("merge keeps the printer profile saved on this computer for the same paper", async () => {
    const localPrinter = upsertPrinterProfile(
      emptyPrinterStore(),
      defaultPrinterProfile("a4", { id: "p-local", name: "Local printer", version: 4 })
    );
    const backupPrinter = upsertPrinterProfile(
      emptyPrinterStore(),
      defaultPrinterProfile("a4", { id: "p-local", name: "Backup printer", version: 2 })
    );
    const mem = memoryStore({ [STORE_KEYS.printerCalibration]: localPrinter });
    await applyProfileBackup({ printerCalibration: backupPrinter }, "merge", mem);
    const merged = normalizePrinterStore(JSON.parse(mem.data[STORE_KEYS.printerCalibration]));
    expect(merged.profiles.find((p) => p.id === "p-local").name).toBe("Local printer");
  });

  it("does nothing for a backup with no profile sections", async () => {
    const mem = memoryStore();
    const { written } = await applyProfileBackup({ items: [], queue: [] }, "replace", mem);
    expect(written).toEqual([]);
    expect(mem.data).toEqual({});
  });
});

describe("job history in backups", () => {
  const event = (id, extra = {}) => ({
    id,
    type: "note",
    jobId: "J-20261209-abc123",
    at: "2026-12-09T10:00:00.000Z",
    note: "x",
    ...extra,
  });

  it("a backup carries the saved job events, with their version", async () => {
    const mem = memoryStore({
      [STORE_KEYS.jobHistory]: { version: 1, events: [event("ev-1"), event("ev-2")] },
    });
    const out = await collectJobHistoryBackup(mem.loadChecked);
    expect(out.jobHistory.version).toBe(1);
    expect(out.jobHistory.events.map((e) => e.id)).toEqual(["ev-1", "ev-2"]);
  });

  it("a backup is not made when the saved job history cannot be read", async () => {
    let refused = null;
    try {
      await collectJobHistoryBackup(async () => ({
        ok: false,
        value: null,
        error: "disk offline",
      }));
    } catch (e) {
      refused = e;
    }
    expect(refused).toBeTruthy();
    expect(refused.message).toMatch(/disk offline/);
  });

  it("a backup from a newer version of the app is refused rather than read", async () => {
    let refused = null;
    try {
      await collectJobHistoryBackup(async () => ({
        ok: true,
        value: { version: 2, events: [] },
        error: null,
      }));
    } catch (e) {
      refused = e;
    }
    expect(refused).toBeTruthy();
    expect(refused.message).toMatch(/newer version/);
  });

  it("a restore adds the events a backup has and keeps the events on this computer, in either mode", async () => {
    for (const mode of ["replace", "merge"]) {
      const mem = memoryStore({
        [STORE_KEYS.jobHistory]: { version: 1, events: [event("ev-a"), event("ev-b")] },
      });
      const { written } = await applyProfileBackup(
        { jobHistory: { version: 1, events: [event("ev-b"), event("ev-c")] } },
        mode,
        mem
      );
      expect(written).toEqual(["job history"]);
      const saved = JSON.parse(mem.data[STORE_KEYS.jobHistory]);
      expect(saved.events.map((e) => e.id).sort()).toEqual(["ev-a", "ev-b", "ev-c"]);
    }
  });

  it("a restore leaves the job history alone when this computer cannot read it", async () => {
    const mem = memoryStore();
    mem.loadChecked = async () => ({ ok: false, value: null, error: "disk offline" });
    const { written, skipped } = await applyProfileBackup(
      { jobHistory: { version: 1, events: [event("ev-c")] } },
      "replace",
      mem
    );
    expect(written).toEqual([]);
    expect(skipped).toEqual(["job history"]);
    expect(mem.data[STORE_KEYS.jobHistory]).toBeUndefined();
  });

  it("a restore does not take a history from a newer version of the app", async () => {
    const mem = memoryStore();
    const { skipped } = await applyProfileBackup(
      { jobHistory: { version: 2, events: [event("ev-z")] } },
      "replace",
      mem
    );
    expect(skipped).toEqual(["job history"]);
    expect(mem.data[STORE_KEYS.jobHistory]).toBeUndefined();
  });

  it("validation rejects a malformed job history section and counts its events", () => {
    expect(profileBackupErrors({ jobHistory: "nope" }).join(" ")).toContain("'jobHistory'");
    expect(profileBackupErrors({ jobHistory: { version: 1, events: [event("ev-1")] } })).toEqual([]);
    expect(profileBackupSummary({ jobHistory: { version: 1, events: [event("ev-1"), event("ev-2")] } })).toMatchObject({
      jobEventsCount: 2,
    });
  });

  it("the pre-restore snapshot leaves the job history out", () => {
    expect(pickProfileBackup({ jobHistory: { version: 1, events: [event("ev-1")] } })).toEqual({});
  });
});

describe("collectProfileBackup reads", () => {
  it("throws when a saved store cannot be read, rather than making a backup with empty calibration", async () => {
    const hadWindow = "window" in global;
    const savedWindow = global.window;
    global.window = {
      localStorage: {
        getItem() {
          throw new Error("storage denied");
        },
        setItem() {},
        removeItem() {},
      },
    };
    try {
      await expect(collectProfileBackup()).rejects.toThrow(/could not be read/);
    } finally {
      if (hadWindow) global.window = savedWindow;
      else delete global.window;
    }
  });
});

describe("what a backup leaves out", () => {
  const loadFrom = (values) => async (key) => values[key] ?? null;

  // The newest decision on this branch refuses a backup that would leave out an invalid saved profile.
  // It used to report the profile as left out; that wording now belongs to a backup that was made, which never happens.
  it("refuses a backup when a printer profile is not valid, rather than leaving it out", async () => {
    const load = loadFrom({ [STORE_KEYS.printerCalibration]: { profiles: [{ id: "bad", kind: "nope" }], active: {} } });
    await expect(collectProfileBackupWithNotes(load)).rejects.toThrow("A saved calibration profile is invalid");
  });

  it("refuses a backup when the cutter profile is not valid, rather than leaving it out", async () => {
    const load = loadFrom({ [STORE_KEYS.cutterCalibration]: { schema: 1, profile: "garbage" } });
    await expect(collectProfileBackupWithNotes(load)).rejects.toThrow("A saved calibration profile is invalid");
  });

  it("reports nothing left out when nothing is saved", async () => {
    const { dropped } = await collectProfileBackupWithNotes(loadFrom({}));
    expect(dropped).toEqual({ printer: 0, cutter: 0 });
  });

  it("keeps collectProfileBackup's result to the backup itself", async () => {
    const backup = await collectProfileBackup(loadFrom({}));
    expect(backup).not.toHaveProperty("dropped");
    expect(backup).toHaveProperty("printerCalibration");
  });

  it("words the note for one profile, several, and both kinds", () => {
    expect(leftOutNote({ printer: 0, cutter: 0 })).toBeNull();
    expect(leftOutNote({ printer: 1, cutter: 0 })).toBe("1 saved printer profile is not valid, so it was left out.");
    expect(leftOutNote({ printer: 2, cutter: 0 })).toBe(
      "2 saved printer profiles are not valid, so they were left out."
    );
    expect(leftOutNote({ printer: 0, cutter: 1 })).toBe("the saved cutter profile is not valid, so it was left out.");
    expect(leftOutNote({ printer: 1, cutter: 1 })).toBe(
      "1 saved printer profile and the saved cutter profile are not valid, so they were left out."
    );
  });
});

describe("what a backup does not leave out", () => {
  const loadFrom = (values) => async (key) => values[key] ?? null;

  it("does not count repeated valid printer profiles as left out", async () => {
    const p = defaultPrinterProfile("a4");
    const load = loadFrom({ [STORE_KEYS.printerCalibration]: { profiles: [p, { ...p }], active: { a4: p.id } } });
    const { dropped } = await collectProfileBackupWithNotes(load);
    expect(dropped).toEqual({ printer: 0, cutter: 0 });
  });

  it("does not count a valid but empty cutter profile as left out", async () => {
    const load = loadFrom({ [STORE_KEYS.cutterCalibration]: { schema: 1, profile: {} } });
    const { dropped } = await collectProfileBackupWithNotes(load);
    expect(dropped).toEqual({ printer: 0, cutter: 0 });
  });
});

describe("saved product design backup", () => {
  const designs = {
    version: 1,
    rows: [
      {
        key: "a",
        sku: "CAM-A-01",
        draft: { sizes: ["t3"], quantity: 1, options: { theme: "light", codeType: "qr" } },
      },
    ],
  };

  it("includes product designs in backup collection and the pre-restore snapshot", async () => {
    const mem = memoryStore({ [STORE_KEYS.productDesigns]: designs });
    const backup = await collectProfileBackup(mem.load, mem.loadChecked);
    expect(backup.productDesigns.rows).toHaveLength(1);
    expect(pickProfileBackup(backup).productDesigns).toEqual(backup.productDesigns);
    expect(profileBackupErrors(backup)).toEqual([]);
  });

  it("rejects unsupported product design backup versions", () => {
    expect(profileBackupErrors({ productDesigns: { version: 999, rows: [] } })).toContain(
      "Invalid saved product designs."
    );
  });

  it("includes versioned layout drafts in backup, merge, and corrupt-storage preservation", async () => {
    const validDrafts = {
      schema: "babin.layout-drafts.v1",
      designs: [
        {
          id: "draft-win-06",
          name: "Win 06 Layout",
          versions: [
            {
              version: 1,
              savedAt: "2026-12-15T12:00:00.000Z",
              elements: [
                { id: "logo", x: 4, y: 4, w: 15, h: 10, locked: false },
                { id: "name", x: 21, y: 4, w: 24, h: 7, locked: false },
                { id: "sku", x: 21, y: 12, w: 24, h: 6, locked: false },
                { id: "caption", x: 4, y: 21, w: 41, h: 5, locked: false },
                { id: "code", x: 48, y: 5, w: 19, h: 19, locked: true },
              ],
            },
          ],
        },
      ],
    };
    const mem = memoryStore({ [STORE_KEYS.layoutDrafts]: validDrafts });
    const backup = await collectProfileBackup(mem.load, mem.loadChecked);
    expect(backup.layoutDrafts.designs).toHaveLength(1);
    expect(profileBackupErrors(backup)).toEqual([]);

    const target = memoryStore();
    const res = await applyProfileBackup({ layoutDrafts: validDrafts }, "replace", target);
    expect(res.written).toContain("layout drafts");
    expect(JSON.parse(target.data[STORE_KEYS.layoutDrafts]).designs).toHaveLength(1);

    const corruptTarget = memoryStore();
    corruptTarget.loadChecked = async () => ({ ok: false, value: null, error: "corrupt storage" });
    const skippedRes = await applyProfileBackup({ layoutDrafts: validDrafts }, "merge", corruptTarget);
    expect(skippedRes.skipped).toContain("layout drafts");
    expect(corruptTarget.data[STORE_KEYS.layoutDrafts]).toBeUndefined();
  });
});

import { describe, it, expect } from "vitest";
import {
  collectProfileBackup,
  applyProfileBackup,
  pickProfileBackup,
  profileBackupErrors,
} from "../src/utils/profileBackup.js";
import { validateBackupPayload } from "../src/utils/backupUtils.js";
import {
  activeMediaFor,
  normalizeMediaStore,
  presetMediaProfiles,
  setActiveMedia,
  upsertMediaProfile,
} from "../src/utils/mediaProfiles.js";
import { defaultPrinterProfile, emptyPrinterStore, normalizePrinterStore, upsertPrinterProfile } from "../src/utils/calibration.js";
import { STORE_KEYS } from "../src/config/tokens.js";

function memoryStore(initial = {}) {
  const data = {};
  for (const [key, value] of Object.entries(initial)) data[key] = JSON.stringify(value);
  return {
    data,
    load: async (key) => (key in data ? JSON.parse(data[key]) : null),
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

  it("keeps only the profile keys when it builds a snapshot", () => {
    expect(pickProfileBackup({ mediaProfiles: { profiles: [] }, items: [1], cutterCalibration: null, printerCalibration: "x" })).toEqual({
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
    expect(result.summary).toMatchObject({ stockProfilesCount: 6, printerProfilesCount: 1, hasCutterProfile: false });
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
    expect(result.summary).toMatchObject({ stockProfilesCount: 0, printerProfilesCount: 0, hasCutterProfile: false });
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
    const local = normalizeMediaStore({ profiles: [{ ...presetById("media-inkjet-a4"), name: "Local name", version: 3 }] });
    const backup = normalizeMediaStore({ profiles: [{ ...presetById("media-inkjet-a4"), name: "Backup newer", version: 5 }] });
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

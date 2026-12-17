// Stock profiles, printer/cutter calibration and the job history in backup files. Backups made before
// these existed have none of these keys, and restore exactly as they always did.
// Calibration is measured on one printer, so a restore on another computer brings it back as saved;
// a merge keeps the cutter profile already saved on this computer.
// The job history is never replaced: a restore adds the events a backup has and keeps every event this
// computer has. It is also kept out of the pre-restore snapshot, which is written to a small store.

import { STORE_KEYS } from "../config/tokens.js";
import { validateProductDesignStore } from "./productDesignStore.js";
import { readCategoryDesigns } from "./categoryDesigns.js";
import { mergeStyleLibraries, readStyleLibrary } from "./styleTemplates.js";
import { normalizeSku } from "./importUtils.js";
import { readSavedManualLabels, SAVED_MANUAL_LIMIT, SAVED_MANUAL_VERSION } from "./savedManualLabels.js";
import { readPlacementStore, mergePlacementStores } from "./placementRecords.js";
import { readLayoutLibrary, mergeLayoutLibraries } from "./layoutLibrary.js";
import { storeLoad, storeLoadChecked, storeSave } from "./storage.js";
import { normalizeMediaStore } from "./mediaProfiles.js";
import { normalizePrinterStore } from "./calibration.js";
import { normalizeCutterStore } from "./cutterUtils.js";
import { JOB_HISTORY_VERSION, historyVersionProblem, mergeHistories, storedEvents } from "./jobHistory.js";

export const PROFILE_BACKUP_KEYS = [
  "mediaProfiles",
  "printerCalibration",
  "cutterCalibration",
  "manualLabels",
  "productDesigns",
  "categoryDesigns",
  "layoutDrafts",
  "styleTemplates",
];

const isPlainObject = (v) => v != null && typeof v === "object" && !Array.isArray(v);

/** Only the profile keys of a backup or snapshot, and only those that are present. */
export function pickProfileBackup(source = {}) {
  const out = {};
  for (const key of PROFILE_BACKUP_KEYS) {
    if (isPlainObject(source[key])) out[key] = source[key];
  }
  return out;
}

/**
 * The saved stock profiles, calibration and manual labels, cleaned, ready to go into a backup file. An invalid
 * saved calibration profile refuses the backup, so nothing is left out silently; `dropped` is therefore always zero.
 */
export async function collectProfileBackupWithNotes(
  load = storeLoad,
  loadChecked = load === storeLoad ? storeLoadChecked : async (key) => ({ ok: true, value: await load(key) })
) {
  const read = async (key) => {
    const result = await loadChecked(key);
    if (!result.ok) throw Error(result.error || "Saved profiles could not be read.");
    return result.value;
  };
  const [media, printer, cutter] = await Promise.all([
    read(STORE_KEYS.mediaProfiles),
    read(STORE_KEYS.printerCalibration),
    read(STORE_KEYS.cutterCalibration),
  ]);
  const manual = await loadChecked(STORE_KEYS.manualLabels);
  if (!manual.ok) throw Error(manual.error || "Saved manual labels could not be read.");
  if (manual.value != null && manual.value.version !== SAVED_MANUAL_VERSION) {
    throw Error("Unsupported saved manual label version.");
  }
  const productDesigns = validateProductDesignStore(await read(STORE_KEYS.productDesigns));
  // Looks that cannot be read do not stop a backup. They are left out, and a restore on this computer does not touch
  // them either (the App keeps them off until they are cleared), so nothing is lost. The export says so.
  let categoryDesigns = null;
  try {
    categoryDesigns = readCategoryDesigns(await read(STORE_KEYS.categoryDesigns));
  } catch {
    // reported by looksLeftOut
  }
  const layoutDrafts = readLayoutLibrary(await read(STORE_KEYS.layoutDrafts));
  const styleTemplates = readStyleLibrary(await read(STORE_KEYS.styleTemplates));
  const printerCalibration = normalizePrinterStore(printer);
  const cutterCalibration = normalizeCutterStore(cutter);
  if (printerProfilesLeftOut(printer, printerCalibration) || cutterProfileLeftOut(cutter, cutterCalibration.profile)) {
    throw Error("A saved calibration profile is invalid. A complete safety backup cannot be made.");
  }
  return {
    backup: {
      manualLabels: readSavedManualLabels(manual.value),
      productDesigns,
      ...(categoryDesigns ? { categoryDesigns } : {}),
      layoutDrafts,
      ...(styleTemplates.styles.length ? { styleTemplates } : {}),
      mediaProfiles: normalizeMediaStore(media),
      printerCalibration,
      cutterCalibration,
    },
    dropped: { printer: 0, cutter: 0 },
    looksLeftOut: !categoryDesigns,
  };
}

/** The saved stock profiles and calibration, cleaned, ready to go into a backup file. */
export async function collectProfileBackup(load = storeLoad, loadChecked) {
  return (await collectProfileBackupWithNotes(load, loadChecked)).backup;
}

export function leftOutNote(dropped) {
  const printer = dropped?.printer || 0;
  const cutter = dropped?.cutter || 0;
  const total = printer + cutter;
  if (!total) return null;
  const parts = [];
  if (printer) parts.push(`${printer} saved printer profile${printer === 1 ? "" : "s"}`);
  if (cutter) parts.push("the saved cutter profile");
  return `${parts.join(" and ")} ${total === 1 ? "is" : "are"} not valid, so ${total === 1 ? "it was" : "they were"} left out.`;
}

/** Saved printer profiles that the cleaned store left out, because they are not valid. */
export function printerProfilesLeftOut(rawPrinter, printer) {
  const saved = Array.isArray(rawPrinter?.profiles) ? rawPrinter.profiles.length : 0;
  const kept = Array.isArray(printer?.profiles) ? printer.profiles.length : 0;
  return Math.max(0, saved - kept);
}

/** 1 when a saved cutter profile is present but the cleaned value has none, because it is not valid; otherwise 0. */
export function cutterProfileLeftOut(rawCutter, cutterProfile) {
  return rawCutter?.profile && !cutterProfile ? 1 : 0;
}

/**
 * The saved job history, ready to go into a backup file. Throws when it cannot be read or is from a
 * newer version, so a backup is never made without it by mistake.
 */
export async function collectJobHistoryBackup(loadChecked = storeLoadChecked) {
  const saved = await loadChecked(STORE_KEYS.jobHistory);
  if (!saved.ok) throw new Error(saved.error);
  const problem = historyVersionProblem(saved.value);
  if (problem) throw new Error(problem);
  return {
    jobHistory: { version: JOB_HISTORY_VERSION, events: storedEvents(saved.value?.events) },
  };
}

export async function collectPlacementBackup(loadChecked = storeLoadChecked) {
  const saved = await loadChecked(STORE_KEYS.placementGuides);
  if (!saved.ok) throw new Error(saved.error);
  return saved.value == null ? {} : { placementGuides: readPlacementStore(saved.value) };
}
/** Problems with the profile sections of a backup file. Empty when they are absent or sound. */
export function profileBackupErrors(data = {}) {
  const errors = [];
  if (data.productDesigns != null) {
    try {
      validateProductDesignStore(data.productDesigns);
    } catch {
      errors.push("Invalid saved product designs.");
    }
  }
  if (data.categoryDesigns != null) {
    try {
      readCategoryDesigns(data.categoryDesigns);
    } catch {
      errors.push("Invalid saved category looks.");
    }
  }
  if (data.layoutDrafts != null) {
    try {
      readLayoutLibrary(data.layoutDrafts);
    } catch {
      errors.push("Invalid saved layout drafts.");
    }
  }
  if (data.styleTemplates != null) {
    try {
      readStyleLibrary(data.styleTemplates);
    } catch {
      errors.push("Invalid saved label styles.");
    }
  }
  if (data.manualLabels != null) {
    const raw = data.manualLabels;
    if (
      !isPlainObject(raw) ||
      raw.version !== SAVED_MANUAL_VERSION ||
      !Array.isArray(raw.labels) ||
      readSavedManualLabels(raw).labels.length !== raw.labels.length
    ) {
      errors.push("Invalid saved manual labels.");
    }
  }
  if (data.placementGuides != null) {
    try {
      readPlacementStore(data.placementGuides);
    } catch (error) {
      errors.push("Invalid placementGuides: " + error.message);
    }
  }
  const listShape = (v) => v == null || (isPlainObject(v) && (v.profiles == null || Array.isArray(v.profiles)));
  if (!listShape(data.mediaProfiles)) errors.push("Invalid 'mediaProfiles' field: Expected the saved stock profiles.");
  if (!listShape(data.printerCalibration))
    errors.push("Invalid 'printerCalibration' field: Expected the saved printer profiles.");
  if (data.cutterCalibration != null && !isPlainObject(data.cutterCalibration)) {
    errors.push("Invalid 'cutterCalibration' field: Expected the saved cutter profile.");
  }
  if (data.jobHistory != null) {
    if (!isPlainObject(data.jobHistory) || !Array.isArray(data.jobHistory.events)) {
      errors.push("Invalid 'jobHistory' field: Expected the saved job history.");
    } else if (historyVersionProblem(data.jobHistory)) {
      errors.push(`Invalid 'jobHistory' field: ${historyVersionProblem(data.jobHistory)}`);
    }
  }
  return errors;
}

/** How many stock profiles, printer profiles, cutter profiles and job events a backup holds. */
export function profileBackupSummary(data = {}) {
  return {
    stockProfilesCount: Array.isArray(data.mediaProfiles?.profiles) ? data.mediaProfiles.profiles.length : 0,
    printerProfilesCount: Array.isArray(data.printerCalibration?.profiles)
      ? data.printerCalibration.profiles.length
      : 0,
    hasCutterProfile: Boolean(data.cutterCalibration?.profile),
    jobEventsCount: Array.isArray(data.jobHistory?.events) ? data.jobHistory.events.length : 0,
  };
}

// Profiles are kept by id. Where a profile is in both lists the newer version wins, and the chosen
// profile for each paper stays the one already chosen on this computer.
function mergeStores(local, incoming, normalize) {
  const byId = new Map();
  for (const p of local.profiles) byId.set(p.id, p);
  for (const p of incoming.profiles) {
    const current = byId.get(p.id);
    if (!current || (p.version || 0) > (current.version || 0)) byId.set(p.id, p);
  }
  return normalize({
    profiles: [...byId.values()],
    active: { ...incoming.active, ...local.active },
  });
}

/**
 * Writes the profile sections of a backup to storage. "replace" takes the backup's stock and calibration;
 * "merge" adds what is missing and keeps what is set on this computer. The job history is always merged,
 * whichever mode is used, so a restore never removes an event. Product designs and category looks are not written
 * here: the App holds them and restores them itself.
 * Returns { written, skipped }: the labels of what was saved, and of what was left alone because it could
 * not be read, or was from a newer version of the app.
 */
export async function applyProfileBackup(
  backup,
  mode = "replace",
  { load = storeLoad, save = storeSave, loadChecked = storeLoadChecked } = {}
) {
  const written = [];
  const skipped = [];
  if (!isPlainObject(backup)) return { written, skipped };
  const merging = mode === "merge";

  if (isPlainObject(backup.mediaProfiles)) {
    const incoming = normalizeMediaStore(backup.mediaProfiles);
    const next = merging
      ? mergeStores(normalizeMediaStore(await load(STORE_KEYS.mediaProfiles)), incoming, normalizeMediaStore)
      : incoming;
    await save(STORE_KEYS.mediaProfiles, next);
    written.push("stock profiles");
  }

  if (isPlainObject(backup.printerCalibration)) {
    const incoming = normalizePrinterStore(backup.printerCalibration);
    const next = merging
      ? mergeStores(normalizePrinterStore(await load(STORE_KEYS.printerCalibration)), incoming, normalizePrinterStore)
      : incoming;
    await save(STORE_KEYS.printerCalibration, next);
    written.push("printer profiles");
  }

  if (isPlainObject(backup.cutterCalibration)) {
    const incoming = normalizeCutterStore(backup.cutterCalibration);
    const local = merging ? normalizeCutterStore(await load(STORE_KEYS.cutterCalibration)) : null;
    await save(STORE_KEYS.cutterCalibration, local?.profile ? local : incoming);
    written.push("cutter profile");
  }

  if (isPlainObject(backup.jobHistory)) {
    const local = await loadChecked(STORE_KEYS.jobHistory);
    if (!local.ok || historyVersionProblem(local.value) || historyVersionProblem(backup.jobHistory)) {
      skipped.push("job history");
    } else {
      const merged = mergeHistories(local.value, backup.jobHistory);
      const saved = await save(STORE_KEYS.jobHistory, {
        version: JOB_HISTORY_VERSION,
        events: merged.events,
      });
      if (saved?.ok === false) skipped.push("job history");
      else written.push("job history");
    }
  }

  if (backup.manualLabels != null) {
    try {
      if (profileBackupErrors({ manualLabels: backup.manualLabels }).length) throw Error("Invalid manual labels.");
      const local = await loadChecked(STORE_KEYS.manualLabels);
      if (!local.ok || (local.value != null && local.value.version !== SAVED_MANUAL_VERSION)) {
        throw Error("Saved manual labels could not be read safely.");
      }
      const incoming = readSavedManualLabels(backup.manualLabels);
      const current = readSavedManualLabels(local.value);
      const byCode = new Map(current.labels.map((entry) => [normalizeSku(entry.code), entry]));
      for (const entry of incoming.labels) {
        const key = normalizeSku(entry.code);
        if (!byCode.has(key)) byCode.set(key, entry);
      }
      if (merging && byCode.size > SAVED_MANUAL_LIMIT) throw Error("Too many saved labels to merge without loss.");
      const next = merging ? { version: SAVED_MANUAL_VERSION, labels: [...byCode.values()] } : incoming;
      const result = await save(STORE_KEYS.manualLabels, next);
      if (result?.ok === false) throw Error(result.error);
      written.push("manual labels");
    } catch {
      skipped.push("manual labels");
    }
  }

  if (backup.styleTemplates != null) {
    // Styles are always joined with this computer's, as the job history is: a restore never removes a
    // saved version, because old jobs name the version they printed with.
    try {
      const local = await loadChecked(STORE_KEYS.styleTemplates);
      if (!local.ok) throw Error(local.error);
      const saved = await save(STORE_KEYS.styleTemplates, mergeStyleLibraries(local.value, backup.styleTemplates));
      if (saved?.ok === false) throw Error(saved.error);
      written.push("label styles");
    } catch {
      skipped.push("label styles");
    }
  }

  if (backup.placementGuides != null) {
    try {
      const local = await loadChecked(STORE_KEYS.placementGuides);
      if (!local.ok) throw Error(local.error);
      const saved = await save(STORE_KEYS.placementGuides, mergePlacementStores(local.value, backup.placementGuides));
      if (!saved?.ok) throw Error(saved?.error || "Placement guides could not be saved.");
      written.push("placement guides");
    } catch {
      skipped.push("placement guides");
    }
  }

  if (backup.layoutDrafts != null) {
    try {
      const incoming = readLayoutLibrary(backup.layoutDrafts);
      const local = await loadChecked(STORE_KEYS.layoutDrafts);
      if (!local.ok) throw Error(local.error || "Saved layout drafts could not be read.");
      const current = readLayoutLibrary(local.value);
      const next = merging ? mergeLayoutLibraries(current, incoming) : incoming;
      const saved = await save(STORE_KEYS.layoutDrafts, next);
      if (saved?.ok === false) throw Error(saved.error || "Layout drafts could not be saved.");
      written.push("layout drafts");
    } catch {
      skipped.push("layout drafts");
    }
  }
  return { written, skipped };
}

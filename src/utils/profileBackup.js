// Stock profiles and printer/cutter calibration in backup files and in the pre-restore snapshot.
// Backups made before these existed have none of these keys, and restore exactly as they always did.
// Calibration is measured on one printer, so a restore on another computer brings it back as saved;
// a merge keeps the cutter profile already saved on this computer.

import { STORE_KEYS } from "../config/tokens.js";
import { storeLoad, storeSave } from "./storage.js";
import { normalizeMediaStore } from "./mediaProfiles.js";
import { normalizePrinterStore } from "./calibration.js";
import { normalizeCutterStore } from "./cutterUtils.js";

export const PROFILE_BACKUP_KEYS = ["mediaProfiles", "printerCalibration", "cutterCalibration"];

const isPlainObject = (v) => v != null && typeof v === "object" && !Array.isArray(v);

/** Only the profile keys of a backup or snapshot, and only those that are present. */
export function pickProfileBackup(source = {}) {
  const out = {};
  for (const key of PROFILE_BACKUP_KEYS) {
    if (isPlainObject(source[key])) out[key] = source[key];
  }
  return out;
}

/** The saved stock profiles and calibration, cleaned, ready to go into a backup file. */
export async function collectProfileBackup(load = storeLoad) {
  const [media, printer, cutter] = await Promise.all([
    load(STORE_KEYS.mediaProfiles),
    load(STORE_KEYS.printerCalibration),
    load(STORE_KEYS.cutterCalibration),
  ]);
  return {
    mediaProfiles: normalizeMediaStore(media),
    printerCalibration: normalizePrinterStore(printer),
    cutterCalibration: normalizeCutterStore(cutter),
  };
}

/** Problems with the profile sections of a backup file. Empty when they are absent or sound. */
export function profileBackupErrors(data = {}) {
  const errors = [];
  const listShape = (v) => v == null || (isPlainObject(v) && (v.profiles == null || Array.isArray(v.profiles)));
  if (!listShape(data.mediaProfiles)) errors.push("Invalid 'mediaProfiles' field: Expected the saved stock profiles.");
  if (!listShape(data.printerCalibration)) errors.push("Invalid 'printerCalibration' field: Expected the saved printer profiles.");
  if (data.cutterCalibration != null && !isPlainObject(data.cutterCalibration)) {
    errors.push("Invalid 'cutterCalibration' field: Expected the saved cutter profile.");
  }
  return errors;
}

/** How many stock profiles, printer profiles and cutter profiles a backup holds. */
export function profileBackupSummary(data = {}) {
  return {
    stockProfilesCount: Array.isArray(data.mediaProfiles?.profiles) ? data.mediaProfiles.profiles.length : 0,
    printerProfilesCount: Array.isArray(data.printerCalibration?.profiles) ? data.printerCalibration.profiles.length : 0,
    hasCutterProfile: Boolean(data.cutterCalibration?.profile),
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
  return normalize({ profiles: [...byId.values()], active: { ...incoming.active, ...local.active } });
}

/**
 * Writes the profile sections of a backup to storage. "replace" takes the backup's stock and
 * calibration; "merge" adds what is missing and keeps what is set on this computer.
 * Returns { written: [labels of what was saved] }.
 */
export async function applyProfileBackup(backup, mode = "replace", { load = storeLoad, save = storeSave } = {}) {
  const written = [];
  if (!isPlainObject(backup)) return { written };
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

  return { written };
}

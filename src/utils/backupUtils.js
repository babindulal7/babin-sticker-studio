import { normalizeSku } from "./importUtils.js";
import { pickProfileBackup, profileBackupErrors, profileBackupSummary } from "./profileBackup.js";

const PRE_RESTORE_SNAPSHOT_KEY = "babin_pre_restore_snapshot";
// The live data that Roll Back replaces. It has its own key, so the restore point above is not overwritten.
const PRE_ROLLBACK_SNAPSHOT_KEY = "babin_pre_rollback_snapshot";
const MAX_BACKUP_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB max limit

/**
 * Validates the schema, types, and integrity of a backup payload.
 * Returns { isValid: boolean, errors: string[], summary: object }
 */
export function validateBackupPayload(data, fileSizeBytes = 0) {
  const errors = [];

  if (fileSizeBytes > MAX_BACKUP_SIZE_BYTES) {
    errors.push(
      `Backup file exceeds maximum allowed size of 25 MB (was ${(fileSizeBytes / (1024 * 1024)).toFixed(1)} MB).`
    );
    return { isValid: false, errors, summary: null };
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    errors.push("Invalid backup format: Expected a JSON object containing settings, items, and queue.");
    return { isValid: false, errors, summary: null };
  }

  // Version check
  const version = String(data.version || "1.0");

  // Validate items
  let itemsCount = 0;
  const duplicateSkus = new Set();
  const seenSkus = new Set();

  if (data.items != null) {
    if (!Array.isArray(data.items)) {
      errors.push("Invalid 'items' field: Expected an array of inventory items.");
    } else {
      itemsCount = data.items.length;
      data.items.forEach((item, idx) => {
        if (!item || typeof item !== "object") {
          errors.push(`Item at index ${idx} is not a valid object.`);
          return;
        }
        if (!item.name || typeof item.name !== "string" || !item.name.trim()) {
          errors.push(`Item at index ${idx} is missing a valid 'name'.`);
        }
        if (!item.sku || typeof item.sku !== "string" || !item.sku.trim()) {
          errors.push(`Item at index ${idx} ("${item.name || "Unnamed"}") is missing a valid 'sku'.`);
        } else {
          const norm = normalizeSku(item.sku);
          if (seenSkus.has(norm)) {
            duplicateSkus.add(item.sku);
          }
          seenSkus.add(norm);
        }
      });
    }
  }

  // Validate queue
  let queueCount = 0;
  if (data.queue != null) {
    if (!Array.isArray(data.queue)) {
      errors.push("Invalid 'queue' field: Expected an array of print queue items.");
    } else {
      queueCount = data.queue.length;
      data.queue.forEach((q, idx) => {
        if (!q || typeof q !== "object") {
          errors.push(`Queue entry at index ${idx} is not a valid object.`);
        } else if (!q.item || typeof q.item !== "object") {
          errors.push(`Queue entry at index ${idx} is missing an 'item' object.`);
        }
      });
    }
  }

  // Validate settings
  if (data.settings != null && (typeof data.settings !== "object" || Array.isArray(data.settings))) {
    errors.push("Invalid 'settings' field: Expected a configuration object.");
  }

  // Stock profiles and calibration (ST-09). Backups made before these existed have none of them.
  errors.push(...profileBackupErrors(data));

  const isValid = errors.length === 0;

  return {
    isValid,
    errors,
    summary: {
      version,
      timestamp: data.timestamp || null,
      itemsCount,
      queueCount,
      brand: data.settings?.brand || "Babin Rentals",
      hasSettings: Boolean(data.settings),
      duplicateSkusCount: duplicateSkus.size,
      duplicateSkus: Array.from(duplicateSkus),
      ...profileBackupSummary(data),
    },
  };
}

/** Text for an error that may be an Error, a string, or anything else a failed write throws. */
function errorText(err) {
  if (!err) return "unknown error";
  if (typeof err === "string") return err;
  return err.message || String(err);
}

/**
 * Saves an emergency snapshot of the live data under `storageKey`, so any accidental overwrite can be recovered.
 * It goes to the browser's localStorage and, in the desktop app, to the desktop save file. Each copy is tried on
 * its own: a full browser store does not stop the desktop copy, and a refused or failed desktop copy is reported
 * instead of being ignored.
 *
 * Resolves to:
 * - ok: true when at least one copy was saved, so a replace restore may go ahead
 * - timestamp: when the snapshot was taken (when ok)
 * - browserOk, desktopOk: true or false, or null when that store is not available here
 * - warning: why the desktop copy did not save, when ok and the browser copy is then the only one (otherwise null)
 * - error: why no copy could be saved (when not ok)
 */
async function saveSafetySnapshot(storageKey, { items = [], queue = [], settings = {}, profiles = null } = {}) {
  const timestamp = new Date().toISOString();
  let serialized;
  try {
    serialized = JSON.stringify({
      snapshotTimestamp: timestamp,
      items,
      queue,
      settings,
      // Stock profiles and calibration, when the caller passes them (ST-09).
      ...pickProfileBackup(profiles || {}),
    });
  } catch (err) {
    console.warn("Failed to prepare the pre-restore snapshot:", err);
    return {
      ok: false,
      browserOk: null,
      desktopOk: null,
      error: `Could not prepare the safety snapshot: ${errorText(err)}`,
    };
  }

  const hasWindow = typeof window !== "undefined";
  const failures = [];
  let browserOk = null;
  let desktopOk = null;
  let desktopError = null;

  if (hasWindow && window.localStorage) {
    try {
      window.localStorage.setItem(storageKey, serialized);
      browserOk = true;
    } catch (err) {
      browserOk = false;
      failures.push(`browser storage: ${errorText(err)}`);
    }
  }

  if (hasWindow && window.storage?.set) {
    try {
      const res = await window.storage.set(storageKey, serialized);
      desktopOk = !(res && res.ok === false);
      if (!desktopOk) desktopError = res.error || "the save was refused";
    } catch (err) {
      desktopOk = false;
      desktopError = errorText(err);
    }
    if (!desktopOk) failures.push(`desktop save: ${desktopError}`);
  }

  if (browserOk !== true && desktopOk !== true) {
    const reason = failures.length ? failures.join("; ") : "no storage is available";
    return {
      ok: false,
      browserOk,
      desktopOk,
      error: `Safety snapshot could not be saved (${reason}).`,
    };
  }

  // In the desktop app the desktop file is the real copy, so a full browser store is not a warning (see
  // storeSave). A refused desktop copy is one: the snapshot then exists only in the browser.
  const warning =
    desktopOk === false ? `Safety snapshot kept in the browser only: the desktop save failed (${desktopError}).` : null;
  if (warning) console.warn(warning);
  return { ok: true, timestamp, browserOk, desktopOk, warning };
}

/** Saves the emergency pre-restore snapshot, the restore point that Roll Back returns to. See saveSafetySnapshot. */
export async function createPreRestoreSnapshot(live = {}) {
  return saveSafetySnapshot(PRE_RESTORE_SNAPSHOT_KEY, live);
}

/**
 * Saves the live data that Roll Back is about to replace (the restored backup plus the edits made since), under its own
 * key. The restore point is left as it is, so Roll Back can still use it. See saveSafetySnapshot.
 */
export async function createPreRollbackSnapshot(live = {}) {
  return saveSafetySnapshot(PRE_ROLLBACK_SNAPSHOT_KEY, live);
}

/**
 * Validates whether a restore operation can safely proceed.
 * Replace requires a saved safety snapshot; requesting a download is not proof of recovery.
 */
export function canSafelyRestore({ mode, snapshotResult }) {
  if (mode === "merge") {
    return { allowed: true };
  }
  if (snapshotResult?.ok) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason:
      snapshotResult?.error ||
      "Safety snapshot could not be saved to local storage. 'Replace All' has been blocked to prevent unrecoverable data loss.",
  };
}

/** A stored snapshot parsed back into an object, or null when there is none or it cannot be read. */
function parseStoredSnapshot(raw) {
  if (typeof raw !== "string" || !raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Retrieves the emergency pre-restore snapshot. When both the browser copy and the desktop copy exist,
 * the newer one wins. Resolves to null when there is none.
 */
export async function getPreRestoreSnapshot() {
  const found = [];

  if (typeof window !== "undefined" && window.storage?.get) {
    try {
      const res = await window.storage.get(PRE_RESTORE_SNAPSHOT_KEY);
      const snapshot = res && !res.error ? parseStoredSnapshot(res.value) : null;
      if (snapshot) found.push(snapshot);
    } catch (err) {
      console.warn("Could not read the desktop safety snapshot:", err);
    }
  }

  if (typeof window !== "undefined" && window.localStorage) {
    try {
      const snapshot = parseStoredSnapshot(window.localStorage.getItem(PRE_RESTORE_SNAPSHOT_KEY));
      if (snapshot) found.push(snapshot);
    } catch (err) {
      console.warn("Could not read the browser safety snapshot:", err);
    }
  }

  const takenAt = (s) => Date.parse(s.snapshotTimestamp) || 0;
  found.sort((a, b) => takenAt(b) - takenAt(a));
  return found[0] || null;
}

/**
 * Merges backup data into existing inventory and queue safely without
 * erasing non-colliding items or local fields.
 */
export function mergeBackupData({ currentItems = [], currentQueue = [], currentSettings = {}, backupData = {} }) {
  const incomingItems = Array.isArray(backupData.items) ? backupData.items : [];
  const incomingQueue = Array.isArray(backupData.queue) ? backupData.queue : [];
  const incomingSettings = backupData.settings && typeof backupData.settings === "object" ? backupData.settings : {};

  // Safe item merge by normalized SKU
  const existingMap = new Map();
  currentItems.forEach((item) => {
    const key = normalizeSku(item.sku);
    if (key) existingMap.set(key, item);
  });

  const mergedItems = [...currentItems];
  incomingItems.forEach((incoming) => {
    const key = normalizeSku(incoming.sku);
    if (!key) return;

    if (existingMap.has(key)) {
      const idx = mergedItems.findIndex((i) => normalizeSku(i.sku) === key);
      if (idx >= 0) {
        // Merge attributes, keeping existing identity and isPrinted
        mergedItems[idx] = {
          ...mergedItems[idx],
          ...incoming,
          id: mergedItems[idx].id || incoming.id,
          isPrinted: mergedItems[idx].isPrinted ?? incoming.isPrinted,
        };
      }
    } else {
      mergedItems.push(incoming);
      existingMap.set(key, incoming);
    }
  });

  // Combine queues. An entry is a duplicate when its SKU (case and spacing ignored, as for items) and its
  // template both match an entry already there.
  const queueKeyOf = (q) => JSON.stringify([normalizeSku(q.item?.sku), q.templateId || ""]);
  const queueKeys = new Set(currentQueue.map(queueKeyOf));
  const mergedQueue = [...currentQueue];
  incomingQueue.forEach((q) => {
    const key = queueKeyOf(q);
    if (!queueKeys.has(key)) {
      mergedQueue.push(q);
      queueKeys.add(key);
    }
  });

  // Settings: preserve custom keys from both
  const mergedSettings = {
    ...currentSettings,
    ...incomingSettings,
  };

  return {
    items: mergedItems,
    queue: mergedQueue,
    settings: mergedSettings,
  };
}

/** Keeps at most `max` rolling local snapshots, newest first. */
export function pushRollingSnapshot(snapshots = [], snapshot, max = 5) {
  if (!snapshot || typeof snapshot !== "object") return Array.isArray(snapshots) ? [...snapshots] : [];
  const list = Array.isArray(snapshots) ? snapshots.filter((s) => s && typeof s === "object") : [];
  const limit = Number.isInteger(max) && max > 0 ? max : 5;
  return [{ ...snapshot, savedAt: snapshot.savedAt || new Date().toISOString() }, ...list].slice(0, limit);
}

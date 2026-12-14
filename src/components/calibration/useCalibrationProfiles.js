// Small hooks that read the saved printer and cutter calibration, and stay up to date when the
// calibration wizards save a change (they announce it with a window event).
import { useEffect, useState } from "react";
import { STORE_KEYS } from "../../config/tokens.js";
import {
  PRINTER_KINDS,
  activePrinterProfile,
  kindForPaperSize,
  loadPrinterProfiles,
  loadCutterProfile,
} from "../../utils/calibration.js";
import { cutterProfileLeftOut, printerProfilesLeftOut } from "../../utils/profileBackup.js";
import { storeLoadChecked } from "../../utils/storage.js";

export const CALIBRATION_EVENT = "babin-calibration-changed";
const UNREADABLE = "The saved calibration could not be read.";

/**
 * What the loader dropped from a saved value. The loaders trim a stored store quietly: a profile that fails
 * validation is removed. Comparing the raw value with what the loader kept shows which profiles were dropped, and
 * which kinds have an active profile that is not valid.
 */
function droppedFrom(key, raw, value) {
  if (key === STORE_KEYS.printerCalibration) {
    const kept = Array.isArray(value?.profiles) ? value.profiles : [];
    const invalidKinds = PRINTER_KINDS.filter((kind) => {
      const id = raw?.active?.[kind];
      return Boolean(id) && !kept.some((p) => p.id === id && p.kind === kind);
    });
    return { dropped: printerProfilesLeftOut(raw, value), invalidKinds };
  }
  if (key === STORE_KEYS.cutterCalibration) {
    const dropped = cutterProfileLeftOut(raw, value);
    return { dropped, invalidKinds: dropped ? ["cutter"] : [] };
  }
  return { dropped: 0, invalidKinds: [] };
}

/**
 * Reads a saved calibration with the checked read, then parses it with the existing loader (parse), so the
 * shape handling is unchanged. Returns { ok: true, value, dropped, invalidKinds } when the read worked (value is the
 * empty store when nothing is saved). A profile that is not valid is dropped and reported in dropped and
 * invalidKinds: a warning, not a block. Returns { ok: false, error } when the saved value could not be read. A failed
 * read must never look like "nothing saved", because a save would then overwrite the stored profiles.
 */
export async function readSavedCalibration(key, parse, read = storeLoadChecked) {
  try {
    const r = await read(key);
    if (!r.ok) return { ok: false, error: r.error || UNREADABLE };
    const value = await parse(async () => r.value);
    return { ok: true, value, ...droppedFrom(key, r.value, value) };
  } catch (err) {
    return { ok: false, error: err?.message || UNREADABLE };
  }
}
/** Tells open screens that a printer or cutter profile was saved. */
export function announceCalibrationChange() {
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    try {
      window.dispatchEvent(new Event(CALIBRATION_EVENT));
    } catch {
      /* old browsers: the next screen load picks the change up */
    }
  }
}

/**
 * What the print page applies, from the two saved reads. A read that failed gives no profile and a message. A
 * profile that is not valid gives no profile either, but only the job's own correction counts: a printer profile for
 * another paper size does not affect this job. In both cases the job still prints, without that correction: print
 * with a warning, not a block. failed names each side that has no correction for this job.
 */
export function printCalibrationFrom(printerRead, cutterRead, paperSize) {
  const kind = kindForPaperSize(paperSize);
  const readFailed = [];
  if (!printerRead.ok) readFailed.push("printer");
  if (!cutterRead.ok) readFailed.push("cutter");
  const invalid = [];
  if (printerRead.ok && (printerRead.invalidKinds || []).includes(kind)) invalid.push("printer");
  if (cutterRead.ok && (cutterRead.invalidKinds || []).includes("cutter")) invalid.push("cutter");
  const notes = [];
  if (readFailed.length) notes.push(`The saved ${readFailed.join(" and ")} calibration could not be read.`);
  if (invalid.length) notes.push(`The saved ${invalid.join(" and ")} calibration has a profile that is not valid.`);
  return {
    printerProfile: printerRead.ok ? activePrinterProfile(printerRead.value, paperSize) : null,
    cutterProfile: cutterRead.ok ? cutterRead.value : null,
    calibrationError: notes.length ? notes.join(" ") : null,
    failed: [...readFailed, ...invalid],
  };
}
/**
 * The printer and cutter calibration the print page applies. It uses the checked read, and it stays up to date
 * when a wizard saves. Until the first read finishes, both are null and there is no error.
 */
export function usePrintCalibration(paperSize) {
  const [reads, setReads] = useState(null);
  useEffect(() => {
    let live = true;
    const run = async () => {
      const [printerRead, cutterRead] = await Promise.all([
        readSavedCalibration(STORE_KEYS.printerCalibration, loadPrinterProfiles),
        readSavedCalibration(STORE_KEYS.cutterCalibration, loadCutterProfile),
      ]);
      if (live) setReads({ printerRead, cutterRead });
    };
    run();
    window.addEventListener(CALIBRATION_EVENT, run);
    return () => {
      live = false;
      window.removeEventListener(CALIBRATION_EVENT, run);
    };
  }, []);
  if (!reads) return { printerProfile: null, cutterProfile: null, calibrationError: null, failed: [] };
  return printCalibrationFrom(reads.printerRead, reads.cutterRead, paperSize);
}

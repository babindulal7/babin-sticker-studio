// Small hooks that read the saved printer and cutter calibration, and stay up to date when the
// calibration wizards save a change (they announce it with a window event).
import { useEffect, useState } from "react";
import { STORE_KEYS } from "../../config/tokens.js";
import { activePrinterProfile, loadPrinterProfiles, loadCutterProfile } from "../../utils/calibration.js";
import { storeLoadChecked } from "../../utils/storage.js";

export const CALIBRATION_EVENT = "babin-calibration-changed";
const UNREADABLE = "The saved calibration could not be read.";

/**
 * Reads a saved calibration with the checked read, then parses it with the existing loader (parse), so the
 * shape handling is unchanged. Returns { ok: true, value } when the read worked (value is the empty store
 * when nothing is saved), or { ok: false, error } when the saved value could not be read or parsed. A failed
 * read must never look like "nothing saved", because a save would then overwrite the stored profiles.
 */
export async function readSavedCalibration(key, parse, read = storeLoadChecked) {
  try {
    const r = await read(key);
    if (!r.ok) return { ok: false, error: r.error || UNREADABLE };
    return { ok: true, value: await parse(async () => r.value) };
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
 * What the print page applies, from the two saved reads. A read that failed gives no profile and a message. The
 * job still prints, without a correction: print with a warning, not a block.
 */
export function printCalibrationFrom(printerRead, cutterRead, paperSize) {
  const failed = [];
  if (!printerRead.ok) failed.push("printer");
  if (!cutterRead.ok) failed.push("cutter");
  return {
    printerProfile: printerRead.ok ? activePrinterProfile(printerRead.value, paperSize) : null,
    cutterProfile: cutterRead.ok ? cutterRead.value : null,
    calibrationError: failed.length ? `The saved ${failed.join(" and ")} calibration could not be read.` : null,
    failed,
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

// Small hooks that read the saved printer and cutter calibration, and stay up to date when the
// calibration wizards save a change (they announce it with a window event).
import { useEffect, useState } from "react";
import { activePrinterProfile, loadPrinterProfiles, loadCutterProfile } from "../../utils/calibration.js";

export const CALIBRATION_EVENT = "babin-calibration-changed";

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

function useReload(loader) {
  const [value, setValue] = useState(null);
  useEffect(() => {
    let live = true;
    const run = () =>
      loader()
        .then((v) => live && setValue(v))
        .catch(() => live && setValue(null));
    run();
    window.addEventListener(CALIBRATION_EVENT, run);
    return () => {
      live = false;
      window.removeEventListener(CALIBRATION_EVENT, run);
    };
  }, [loader]);
  return value;
}

/** All saved printer profiles ({ schema, active, profiles }), or null while loading. */
export function usePrinterProfiles() {
  return useReload(loadPrinterProfiles);
}

/** The active printer profile for a paper size ("A4", "Letter", "Roll"), or null for none. */
export function usePrinterProfile(paperSize) {
  const store = usePrinterProfiles();
  return store ? activePrinterProfile(store, paperSize) : null;
}

/** The saved cutter profile, or null when none is saved. */
export function useCutterProfile() {
  return useReload(loadCutterProfile);
}

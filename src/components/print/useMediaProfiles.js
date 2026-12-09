// Reads the saved stock profiles and saves changes to them. Every screen that shows stock stays up to
// date, because a save announces itself with a window event, the same way calibration does.
import { useCallback, useEffect, useState } from "react";
import { loadMediaProfiles, normalizeMediaStore, saveMediaProfiles } from "../../utils/mediaProfiles.js";

export const MEDIA_EVENT = "babin-media-changed";

/** Tells open screens that the stock profiles were saved. */
export function announceMediaChange() {
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    try {
      window.dispatchEvent(new Event(MEDIA_EVENT));
    } catch {
      /* old browsers: the next screen load picks the change up */
    }
  }
}

/** The saved stock profiles (null while loading), and a way to save a changed set of them. */
export function useMediaStore() {
  const [store, setStore] = useState(null);

  useEffect(() => {
    let live = true;
    const run = () =>
      loadMediaProfiles()
        .then((s) => live && setStore(s))
        .catch(() => live && setStore(normalizeMediaStore(null)));
    run();
    window.addEventListener(MEDIA_EVENT, run);
    return () => {
      live = false;
      window.removeEventListener(MEDIA_EVENT, run);
    };
  }, []);

  const commit = useCallback(async (next) => {
    const saved = await saveMediaProfiles(next);
    setStore(saved);
    announceMediaChange();
    return saved;
  }, []);

  return { store, commit };
}

// Reads the saved stock profiles and saves changes to them. Every screen that shows stock stays up to
// date, because a save announces itself with a window event, the same way calibration does.
import { useCallback, useEffect, useState } from "react";
import { STORE_KEYS } from "../../config/tokens.js";
import { storeLoadChecked } from "../../utils/storage.js";
import { normalizeMediaStore, saveMediaProfiles } from "../../utils/mediaProfiles.js";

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

/** The saved stock profiles (null while loading or unreadable), and a way to save a changed set of them. */
export function useMediaStore() {
  const [store, setStore] = useState(null);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    let live = true;
    const run = () =>
      storeLoadChecked(STORE_KEYS.mediaProfiles)
        .then((res) => {
          if (!live) return;
          if (!res.ok) {
            setLoadError(res.error || "Saved stock profiles could not be read.");
            setStore(null);
            return;
          }
          setLoadError(null);
          setStore(normalizeMediaStore(res.value));
        })
        .catch((err) => {
          if (!live) return;
          setLoadError(err?.message || "Saved stock profiles could not be read.");
          setStore(null);
        });
    run();
    window.addEventListener(MEDIA_EVENT, run);
    return () => {
      live = false;
      window.removeEventListener(MEDIA_EVENT, run);
    };
  }, []);

  const commit = useCallback(
    async (next) => {
      if (loadError) throw new Error(loadError);
      const saved = await saveMediaProfiles(next);
      setStore(saved);
      announceMediaChange();
      return saved;
    },
    [loadError]
  );

  return { store, loadError, commit };
}

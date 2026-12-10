// Storage utilities supporting both Electron IPC and Browser localStorage

// Fired on window when data could not be saved, so the app can warn the user.
// detail: { key, error, electronOk, localOk }
export const STORAGE_ERROR_EVENT = "babin-storage-error";

function errorText(e) {
  if (!e) return "Unknown error";
  if (typeof e === "string") return e;
  return e.message || String(e);
}

function reportStorageError(detail) {
  try {
    if (
      typeof window !== "undefined" &&
      typeof window.dispatchEvent === "function" &&
      typeof CustomEvent === "function"
    ) {
      window.dispatchEvent(new CustomEvent(STORAGE_ERROR_EVENT, { detail }));
    }
  } catch (e) {
    console.warn("Could not report storage error:", e);
  }
}

/**
 * Saves data under a key in the desktop save file (when running in the desktop app) and in the
 * browser's localStorage. Never throws.
 *
 * Returns { ok, electronOk, localOk, error }:
 * - electronOk: true/false in the desktop app, null in a plain browser
 * - localOk: true/false, null when localStorage is not available
 * - ok: in the desktop app, whether the desktop save worked (the desktop file is the real copy);
 *   in a browser, whether localStorage worked
 * When ok is false, a "babin-storage-error" event is sent on window.
 * localStorage alone failing in the desktop app is not an error: it is small and the big logo
 * picture often does not fit, while the desktop file still holds everything.
 */
export async function storeSave(key, data) {
  const win = typeof window !== "undefined" ? window : undefined;
  let payload;
  try {
    payload = JSON.stringify(data);
  } catch (e) {
    const error = "Could not prepare data for saving: " + errorText(e);
    console.warn(error);
    reportStorageError({ key, error, electronOk: false, localOk: false });
    return { ok: false, electronOk: false, localOk: false, error };
  }

  let electronOk = null;
  let electronError = null;
  if (win?.storage?.set) {
    try {
      const res = await win.storage.set(key, payload);
      if (res && typeof res === "object" && res.ok === false) {
        electronOk = false;
        electronError = res.error || "Desktop save failed";
      } else {
        electronOk = true;
      }
    } catch (e) {
      electronOk = false;
      electronError = errorText(e);
    }
    if (!electronOk) console.warn("Electron storage save error:", electronError);
  }

  let localOk = null;
  let localError = null;
  try {
    if (win?.localStorage) {
      win.localStorage.setItem(key, payload);
      localOk = true;
    }
  } catch (e) {
    localOk = false;
    localError = errorText(e);
    console.warn("LocalStorage save error:", e);
  }

  let ok;
  let error = null;
  if (electronOk !== null) {
    ok = electronOk;
    if (!ok) error = electronError;
  } else if (localOk !== null) {
    ok = localOk;
    if (!ok) error = localError;
  } else {
    ok = false;
    error = "No storage available";
  }

  if (!ok) reportStorageError({ key, error, electronOk, localOk });
  return { ok, electronOk, localOk, error };
}

export async function storeLoad(key) {
  try {
    if (window?.storage?.get) {
      const r = await window.storage.get(key);
      if (r?.value != null) return JSON.parse(r.value);
    }
  } catch (e) {
    console.warn("Electron storage load error:", e);
  }
  try {
    if (typeof window !== "undefined" && window?.localStorage) {
      const raw = window.localStorage.getItem(key);
      if (raw != null) return JSON.parse(raw);
    }
  } catch (e) {
    console.warn("LocalStorage load error:", e);
  }
  return null;
}

/**
 * Like storeLoad, but says when a saved value could not be read, instead of returning null for it:
 * { ok: true, value, error: null } (value is null when nothing is saved) or { ok: false, value: null, error }.
 * Use it wherever writing back over a value that failed to read would lose the value.
 */
export async function storeLoadChecked(key) {
  const failed = (e) => ({
    ok: false,
    value: null,
    error: `The saved data could not be read (${errorText(e)}).`,
  });
  let raw = null;
  if (typeof window !== "undefined" && window?.storage?.get) {
    try {
      const r = await window.storage.get(key);
      if (r?.error) return failed(r.error);
      raw = r?.value ?? null;
    } catch (e) {
      return failed(e);
    }
  }
  if (raw == null && typeof window !== "undefined" && window?.localStorage) {
    try {
      raw = window.localStorage.getItem(key);
    } catch (e) {
      return failed(e);
    }
  }
  if (raw == null) return { ok: true, value: null, error: null };
  try {
    return { ok: true, value: JSON.parse(raw), error: null };
  } catch (e) {
    return failed(e);
  }
}

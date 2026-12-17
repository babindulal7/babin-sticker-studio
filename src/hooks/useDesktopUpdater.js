import { useCallback, useEffect, useState } from "react";
import { version as packageVersion } from "../../package.json";

const DEFAULT_UPDATER_STATE = {
  supported: false,
  platform: typeof navigator !== "undefined" ? navigator.platform : "unknown",
  arch: "unknown",
  currentVersion: packageVersion,
  status: "idle",
  availableVersion: null,
  releaseDate: null,
  releaseNotes: "",
  progress: null,
  error: null,
  errorCode: null,
  retryable: true,
  lastCheckedAt: null,
  lastBackupPath: null,
  recoveredFromBackup: null,
  feedMode: "disabled",
  preferences: {
    checkOnStartup: true,
    autoDownload: false,
    channel: "stable",
  },
};

export function getInstallBlockers({
  isPrinting = false,
  isBackupBusy = false,
  hasUnsavedChanges = false,
  saveStatus = "idle",
} = {}) {
  const blockers = [];
  if (isPrinting) blockers.push("A print job or PDF export is currently active.");
  if (isBackupBusy) blockers.push("A backup or restore operation is currently active.");
  if (hasUnsavedChanges) blockers.push("Unsaved changes are waiting to be saved.");
  if (saveStatus === "saving") blockers.push("Changes are currently being saved to disk.");
  if (saveStatus === "error") blockers.push("Resolve the storage save error before updating.");
  return blockers;
}

// What the install guard needs to know, built from live state. A print or PDF export, a backup or restore, and a save
// that has not finished each hold the install. savesPending counts saves still in flight.
export function buildUpdateSafetyContext({
  printActive = false,
  backupBusy = false,
  savesPending = 0,
  saveStatus = "idle",
} = {}) {
  const saving = savesPending > 0;
  return {
    isPrinting: Boolean(printActive),
    isBackupBusy: Boolean(backupBusy),
    hasUnsavedChanges: saving,
    saveStatus: saveStatus === "error" ? "error" : saving ? "saving" : saveStatus,
  };
}

export function useDesktopUpdater(safetyContext = {}) {
  const api = typeof window !== "undefined" ? window.desktopUpdate : null;
  const isDesktop = Boolean(api?.isSupported);

  const [state, setState] = useState(() => ({
    ...DEFAULT_UPDATER_STATE,
    supported: isDesktop,
    status: isDesktop ? "idle" : "browser",
  }));
  const [busyAction, setBusyAction] = useState(null);
  const [localError, setLocalError] = useState(null);

  useEffect(() => {
    if (!isDesktop) return undefined;
    let active = true;
    api
      .getState()
      .then((res) => {
        if (active && res?.ok && res.state) {
          setState(res.state);
        }
      })
      .catch(() => {});

    const unsubscribe = typeof api.subscribe === "function" ? api.subscribe((next) => setState(next)) : () => {};
    return () => {
      active = false;
      unsubscribe();
    };
  }, [api, isDesktop]);

  const checkForUpdates = useCallback(async () => {
    if (!api?.check) return { ok: false, error: "Desktop updater is unavailable in browser mode." };
    setLocalError(null);
    setBusyAction("check");
    try {
      const res = await api.check();
      if (res?.state) setState(res.state);
      if (res?.ok === false && res.error) setLocalError(res.error);
      return res;
    } catch (err) {
      const msg = err?.message || "Failed to check for updates.";
      setLocalError(msg);
      return { ok: false, error: msg };
    } finally {
      setBusyAction(null);
    }
  }, [api]);

  const downloadUpdate = useCallback(async () => {
    if (!api?.download) return { ok: false, error: "Desktop updater is unavailable in browser mode." };
    setLocalError(null);
    setBusyAction("download");
    try {
      const res = await api.download();
      if (res?.state) setState(res.state);
      if (res?.ok === false && res.error) setLocalError(res.error);
      return res;
    } catch (err) {
      const msg = err?.message || "Failed to download update.";
      setLocalError(msg);
      return { ok: false, error: msg };
    } finally {
      setBusyAction(null);
    }
  }, [api]);

  const installBlockers = getInstallBlockers(safetyContext);

  const installUpdate = useCallback(async () => {
    if (!api?.install) return { ok: false, error: "Desktop updater is unavailable in browser mode." };
    const blockers = getInstallBlockers(safetyContext);
    if (blockers.length > 0) {
      const msg = `Cannot install update right now: ${blockers.join(" ")}`;
      setLocalError(msg);
      return { ok: false, error: msg, blockers };
    }
    setLocalError(null);
    setBusyAction("install");
    try {
      const res = await api.install({
        isPrinting: Boolean(safetyContext.isPrinting),
        isBackupBusy: Boolean(safetyContext.isBackupBusy),
        hasUnsavedChanges: Boolean(safetyContext.hasUnsavedChanges),
        saveStatus: safetyContext.saveStatus || "idle",
      });
      if (res?.ok === false && res.error) setLocalError(res.error);
      return res;
    } catch (err) {
      const msg = err?.message || "Failed to start update installation.";
      setLocalError(msg);
      return { ok: false, error: msg };
    } finally {
      setBusyAction(null);
    }
  }, [api, safetyContext]);

  const setPreferences = useCallback(
    async (prefs) => {
      if (!api?.setPreferences) return { ok: false, error: "Desktop updater is unavailable in browser mode." };
      setLocalError(null);
      try {
        const res = await api.setPreferences(prefs);
        if (res?.state) setState(res.state);
        if (res?.ok === false && res.error) setLocalError(res.error);
        return res;
      } catch (err) {
        const msg = err?.message || "Could not update preferences.";
        setLocalError(msg);
        return { ok: false, error: msg };
      }
    },
    [api]
  );

  return {
    isDesktop,
    state,
    busyAction,
    localError,
    installBlockers,
    checkForUpdates,
    downloadUpdate,
    installUpdate,
    setPreferences,
  };
}

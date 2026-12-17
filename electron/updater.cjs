const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const {
  evaluateCandidateVersion,
  sanitizeReleaseNotes,
  validateUpdatePreferences,
  validateInstallRequest,
  resolveUpdateFeedConfig,
  isSupportedDesktopTarget,
  classifyUpdateError,
} = require("./updateGuards.cjs");
const { writeFileSynced } = require("./fileStore.cjs");

const PREFERENCES_FILE = "update-preferences.json";
const BACKUP_DIR_NAME = "pre-update-backups";
const MAX_PRE_UPDATE_BACKUPS = 5;

const DEFAULT_PREFERENCES = Object.freeze({
  checkOnStartup: false,
  autoDownload: false,
  channel: "stable",
});

function sha256(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

async function readJsonFileIfExists(filePath) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return { exists: true, raw, data: JSON.parse(raw) };
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return { exists: false, raw: null, data: null };
    }
    throw err;
  }
}

async function writeFileAtomic(targetPath, content) {
  const dir = path.dirname(targetPath);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = `${targetPath}.tmp-${process.pid}-${crypto.randomUUID()}`;
  await writeFileSynced(tmpPath, content);
  await fs.rename(tmpPath, targetPath);
}

function createUpdateManager({
  app,
  net,
  BrowserWindow,
  autoUpdater: injectedAutoUpdater,
  storeFileName = "app-storage.json",
  flushSaves = async () => {},
  env = process.env,
  platform = process.platform,
  arch = process.arch,
} = {}) {
  let autoUpdater = injectedAutoUpdater || null;
  if (!autoUpdater) {
    try {
      ({ autoUpdater } = require("electron-updater"));
    } catch (err) {
      autoUpdater = null;
      console.warn("electron-updater could not be loaded:", err?.message || err);
    }
  }

  let preferences = { ...DEFAULT_PREFERENCES };
  let isChecking = false;
  let isDownloading = false;
  let listenersBound = false;

  const currentVersion = typeof app?.getVersion === "function" ? app.getVersion() : "0.0.0";
  const isPackaged = Boolean(app?.isPackaged);
  const supportedTarget = isSupportedDesktopTarget(platform, arch);

  let state = {
    supported: Boolean(autoUpdater) && supportedTarget,
    platform,
    arch,
    currentVersion,
    status: "idle", // idle | disabled | checking | available | up-to-date | downloading | downloaded | error
    availableVersion: null,
    releaseDate: null,
    releaseNotes: "",
    progress: null, // { percent, bytesPerSecond, transferred, total }
    error: null,
    errorCode: null,
    retryable: true,
    lastCheckedAt: null,
    lastBackupPath: null,
    recoveredFromBackup: null,
    feedMode: "disabled",
    preferences: { ...preferences },
  };

  function getUserDataDir() {
    return app.getPath("userData");
  }

  function getSnapshot() {
    return {
      ...state,
      progress: state.progress ? { ...state.progress } : null,
      preferences: { ...preferences },
    };
  }

  function emitState() {
    const snapshot = getSnapshot();
    if (!BrowserWindow || typeof BrowserWindow.getAllWindows !== "function") return;
    for (const win of BrowserWindow.getAllWindows()) {
      if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
        win.webContents.send("update:state", snapshot);
      }
    }
  }

  function setState(patch) {
    state = {
      ...state,
      ...patch,
      preferences: { ...preferences },
    };
    emitState();
  }

  async function loadPreferences() {
    try {
      const prefPath = path.join(getUserDataDir(), PREFERENCES_FILE);
      const res = await readJsonFileIfExists(prefPath);
      if (res.exists && res.data) {
        const checked = validateUpdatePreferences(res.data);
        if (checked.ok) {
          preferences = { ...DEFAULT_PREFERENCES, ...checked.value };
        }
      }
    } catch (err) {
      console.warn("Could not load update preferences:", err?.message || err);
    }
  }

  async function savePreferences(nextPrefs) {
    const prefPath = path.join(getUserDataDir(), PREFERENCES_FILE);
    await writeFileAtomic(prefPath, JSON.stringify(nextPrefs, null, 2));
  }

  function applyFeedAndPolicy() {
    const resolvedFeed = resolveUpdateFeedConfig({
      isPackaged,
      env,
      channel: preferences.channel,
    });
    // Do not allow native staging before signed transport and platform-specific
    // install behavior have been independently verified. Injected mocks remain
    // available for isolated development tests only.
    const feed =
      !injectedAutoUpdater || isPackaged
        ? { mode: "disabled", reason: "Native update delivery is not yet security-approved." }
        : resolvedFeed;
    if (!autoUpdater || !supportedTarget) {
      setState({
        supported: false,
        feedMode: "disabled",
        status: "disabled",
        error: !supportedTarget
          ? `Automatic updates are configured for Windows x64 and macOS ARM64 (current: ${platform}/${arch}).`
          : "Updater runtime is unavailable.",
        errorCode: "unsupported",
        retryable: false,
      });
      return feed;
    }

    if (autoUpdater) {
      autoUpdater.autoDownload = feed.mode !== "disabled" && Boolean(preferences.autoDownload);
      autoUpdater.autoInstallOnAppQuit = false;
      autoUpdater.allowPrerelease = preferences.channel === "test";
      autoUpdater.allowDowngrade = false;
      if (feed.mode === "github") {
        autoUpdater.setFeedURL({
          provider: "github",
          owner: feed.owner,
          repo: feed.repo,
          private: false,
          releaseType: "release",
        });
      } else if (feed.mode === "generic") {
        autoUpdater.setFeedURL({
          provider: "generic",
          url: feed.url,
          channel: feed.channel,
        });
      }
    }
    if (feed.mode === "disabled") {
      setState({
        feedMode: "disabled",
        status: "disabled",
        availableVersion: null,
        progress: null,
        error: feed.reason,
        errorCode: "feed-disabled",
        retryable: false,
      });
    } else {
      setState({ feedMode: feed.mode });
      bindAutoUpdaterEvents();
    }
    return feed;
  }

  function bindAutoUpdaterEvents() {
    if (!autoUpdater || listenersBound) return;
    listenersBound = true;

    autoUpdater.on("checking-for-update", () => {
      if (state.feedMode === "disabled") return;
      isChecking = true;
      setState({
        status: "checking",
        error: null,
        errorCode: null,
        progress: null,
      });
    });

    autoUpdater.on("update-available", (info) => {
      if (state.feedMode === "disabled") return;
      isChecking = false;
      const version = info?.version ? String(info.version) : "";
      const verdict = evaluateCandidateVersion(version, currentVersion, {
        allowPrerelease: preferences.channel === "test",
        allowDowngrade: false,
      });
      if (!verdict.ok) {
        if (verdict.reason === "up-to-date") {
          setState({
            status: "up-to-date",
            availableVersion: null,
            releaseNotes: "",
            releaseDate: null,
            lastCheckedAt: new Date().toISOString(),
            error: null,
            errorCode: null,
          });
        } else {
          setState({
            status: "error",
            availableVersion: null,
            error: verdict.message,
            errorCode: verdict.reason,
            retryable: false,
            lastCheckedAt: new Date().toISOString(),
          });
        }
        return;
      }

      setState({
        status: "available",
        availableVersion: verdict.version,
        releaseDate: info?.releaseDate ? String(info.releaseDate) : null,
        releaseNotes: sanitizeReleaseNotes(info?.releaseNotes),
        progress: null,
        error: null,
        errorCode: null,
        lastCheckedAt: new Date().toISOString(),
      });
    });

    autoUpdater.on("update-not-available", () => {
      if (state.feedMode === "disabled") return;
      isChecking = false;
      setState({
        status: "up-to-date",
        availableVersion: null,
        releaseDate: null,
        releaseNotes: "",
        progress: null,
        error: null,
        errorCode: null,
        lastCheckedAt: new Date().toISOString(),
      });
    });

    autoUpdater.on("download-progress", (prog) => {
      if (state.feedMode === "disabled") return;
      isDownloading = true;
      setState({
        status: "downloading",
        progress: {
          percent: Math.max(0, Math.min(100, Number(prog?.percent || 0))),
          bytesPerSecond: Number(prog?.bytesPerSecond || 0),
          transferred: Number(prog?.transferred || 0),
          total: Number(prog?.total || 0),
        },
      });
    });

    autoUpdater.on("update-downloaded", (info) => {
      if (state.feedMode === "disabled") return;
      isDownloading = false;
      const version = info?.version ? String(info.version) : state.availableVersion;
      const verdict = evaluateCandidateVersion(version, currentVersion, {
        allowPrerelease: preferences.channel === "test",
        allowDowngrade: false,
      });
      if (!verdict.ok) {
        setState({
          status: "error",
          error: verdict.message,
          errorCode: verdict.reason,
          retryable: false,
          progress: null,
        });
        return;
      }
      setState({
        status: "downloaded",
        availableVersion: verdict.version,
        releaseDate: info?.releaseDate ? String(info.releaseDate) : state.releaseDate,
        releaseNotes: info?.releaseNotes ? sanitizeReleaseNotes(info.releaseNotes) : state.releaseNotes,
        progress: {
          percent: 100,
          bytesPerSecond: 0,
          transferred: state.progress?.total || 0,
          total: state.progress?.total || 0,
        },
        error: null,
        errorCode: null,
      });
    });

    autoUpdater.on("error", (err) => {
      if (state.feedMode === "disabled") return;
      isChecking = false;
      isDownloading = false;
      const isOnline = typeof net?.isOnline === "function" ? net.isOnline() : true;
      const classified = classifyUpdateError(err, { isOnline });
      setState({
        status: "error",
        error: classified.message,
        errorCode: classified.code,
        retryable: classified.retryable,
        progress: null,
      });
    });
  }

  async function createVerifiedPreUpdateBackup() {
    await flushSaves();
    const userDataDir = getUserDataDir();
    const storagePath = path.join(userDataDir, storeFileName);
    const readRes = await readJsonFileIfExists(storagePath);
    if (!readRes.exists) {
      return { ok: true, backupPath: null, empty: true };
    }
    if (!readRes.data || typeof readRes.data !== "object" || Array.isArray(readRes.data)) {
      throw new Error("Local storage file is invalid and cannot be safely backed up before updating.");
    }

    const expectedHash = sha256(readRes.raw);
    const backupDir = path.join(userDataDir, BACKUP_DIR_NAME);
    await fs.mkdir(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const safeVersion = String(currentVersion).replace(/[^0-9A-Za-z._-]/g, "_");
    const backupPath = path.join(backupDir, `app-storage-pre-update-${safeVersion}-${stamp}.json`);

    await writeFileAtomic(backupPath, readRes.raw);

    // Re-read and verify integrity of the written backup before allowing restart.
    const verifiedRaw = await fs.readFile(backupPath, "utf8");
    if (sha256(verifiedRaw) !== expectedHash) {
      throw new Error("Pre-update backup verification failed (checksum mismatch).");
    }
    JSON.parse(verifiedRaw);

    // Prune older pre-update backups beyond retention limit.
    const entries = await fs.readdir(backupDir);
    const backups = entries
      .filter((name) => name.startsWith("app-storage-pre-update-") && name.endsWith(".json"))
      .sort();
    if (backups.length > MAX_PRE_UPDATE_BACKUPS) {
      const toDelete = backups.slice(0, backups.length - MAX_PRE_UPDATE_BACKUPS);
      await Promise.all(toDelete.map((name) => fs.unlink(path.join(backupDir, name)).catch(() => {})));
    }

    return { ok: true, backupPath, empty: false };
  }

  async function verifyOrRecoverStorageOnStartup() {
    const userDataDir = getUserDataDir();
    const storagePath = path.join(userDataDir, storeFileName);
    try {
      const res = await readJsonFileIfExists(storagePath);
      if (res.exists && res.data && typeof res.data === "object" && !Array.isArray(res.data)) {
        return { ok: true, recovered: false };
      }
      if (!res.exists) {
        // Fresh install or missing store: only recover if a pre-update backup exists.
        const backupDir = path.join(userDataDir, BACKUP_DIR_NAME);
        let entries = [];
        try {
          entries = await fs.readdir(backupDir);
        } catch {
          return { ok: true, recovered: false };
        }
        const backups = entries
          .filter((name) => name.startsWith("app-storage-pre-update-") && name.endsWith(".json"))
          .sort()
          .reverse();
        for (const name of backups) {
          const candidatePath = path.join(backupDir, name);
          try {
            const candidate = await readJsonFileIfExists(candidatePath);
            if (
              candidate.exists &&
              candidate.data &&
              typeof candidate.data === "object" &&
              !Array.isArray(candidate.data)
            ) {
              await writeFileAtomic(storagePath, candidate.raw);
              setState({ recoveredFromBackup: name });
              return { ok: true, recovered: true, backupName: name };
            }
          } catch (_) {}
        }
      }
      return { ok: true, recovered: false };
    } catch (err) {
      // Existing store is corrupted JSON: attempt recovery from latest valid pre-update backup.
      const backupDir = path.join(userDataDir, BACKUP_DIR_NAME);
      try {
        const entries = await fs.readdir(backupDir);
        const backups = entries
          .filter((name) => name.startsWith("app-storage-pre-update-") && name.endsWith(".json"))
          .sort()
          .reverse();
        for (const name of backups) {
          const candidatePath = path.join(backupDir, name);
          try {
            const candidate = await readJsonFileIfExists(candidatePath);
            if (
              candidate.exists &&
              candidate.data &&
              typeof candidate.data === "object" &&
              !Array.isArray(candidate.data)
            ) {
              await writeFileAtomic(storagePath, candidate.raw);
              setState({ recoveredFromBackup: name });
              return { ok: true, recovered: true, backupName: name };
            }
          } catch (_) {}
        }
      } catch (_) {}
      return { ok: false, recovered: false, error: err?.message || String(err) };
    }
  }

  async function init() {
    await loadPreferences();
    // The ordinary file store owns startup recovery while native updates are disabled.
    // Never restore a potentially stale pre-update snapshot over its data in an unapproved build.
    if (injectedAutoUpdater && !isPackaged) await verifyOrRecoverStorageOnStartup();
    const feed = applyFeedAndPolicy();
    if (preferences.checkOnStartup && feed.mode !== "disabled" && autoUpdater && supportedTarget) {
      checkForUpdates().catch(() => {});
    }
    return getSnapshot();
  }

  async function checkForUpdates() {
    if (!supportedTarget || !autoUpdater) {
      return { ok: false, error: state.error || "Updates are not supported on this platform.", state: getSnapshot() };
    }
    const feed = applyFeedAndPolicy();
    if (feed.mode === "disabled") {
      setState({
        status: "disabled",
        error: feed.reason,
        errorCode: "feed-disabled",
        retryable: false,
      });
      return { ok: false, error: feed.reason, state: getSnapshot() };
    }
    if (typeof net?.isOnline === "function" && !net.isOnline()) {
      const classified = classifyUpdateError("offline", { isOnline: false });
      setState({
        status: "error",
        error: classified.message,
        errorCode: classified.code,
        retryable: true,
      });
      return { ok: false, error: classified.message, state: getSnapshot() };
    }
    if (isChecking || isDownloading) {
      return { ok: true, state: getSnapshot() };
    }
    try {
      isChecking = true;
      setState({ status: "checking", error: null, errorCode: null });
      await autoUpdater.checkForUpdates();
      isChecking = false;
      return { ok: true, state: getSnapshot() };
    } catch (err) {
      isChecking = false;
      const isOnline = typeof net?.isOnline === "function" ? net.isOnline() : true;
      const classified = classifyUpdateError(err, { isOnline });
      setState({
        status: "error",
        error: classified.message,
        errorCode: classified.code,
        retryable: classified.retryable,
      });
      return { ok: false, error: classified.message, state: getSnapshot() };
    }
  }

  async function downloadUpdate() {
    if (state.feedMode === "disabled") {
      return { ok: false, error: "Update distribution is disabled for this build." };
    }
    if (!supportedTarget || !autoUpdater) {
      return { ok: false, error: "Updates are not supported on this platform." };
    }
    if (state.status !== "available" && state.status !== "error") {
      return { ok: false, error: "No downloadable update is currently available." };
    }
    if (isDownloading) {
      return { ok: true, state: getSnapshot() };
    }
    try {
      isDownloading = true;
      setState({
        status: "downloading",
        progress: { percent: 0, bytesPerSecond: 0, transferred: 0, total: 0 },
        error: null,
        errorCode: null,
      });
      await autoUpdater.downloadUpdate();
      return { ok: true, state: getSnapshot() };
    } catch (err) {
      isDownloading = false;
      const isOnline = typeof net?.isOnline === "function" ? net.isOnline() : true;
      const classified = classifyUpdateError(err, { isOnline });
      setState({
        status: "error",
        error: classified.message,
        errorCode: classified.code,
        retryable: classified.retryable,
        progress: null,
      });
      return { ok: false, error: classified.message, state: getSnapshot() };
    }
  }

  async function installUpdate(safetyContext) {
    if (state.feedMode === "disabled") {
      return { ok: false, error: "Update distribution is disabled for this build." };
    }
    if (!supportedTarget || !autoUpdater) {
      return { ok: false, error: "Updates are not supported on this platform." };
    }
    if (state.status !== "downloaded") {
      return { ok: false, error: "Download the update before installing." };
    }
    const safety = validateInstallRequest(safetyContext);
    if (!safety.ok) {
      return { ok: false, error: safety.error, blockers: safety.blockers };
    }
    try {
      const backup = await createVerifiedPreUpdateBackup();
      setState({ lastBackupPath: backup.backupPath });
      autoUpdater.quitAndInstall(false, true);
      return { ok: true, backupPath: backup.backupPath };
    } catch (err) {
      const msg = (err && err.message) || "Pre-update backup failed; installation was cancelled for safety.";
      setState({
        status: "error",
        error: msg,
        errorCode: "backup-failed",
        retryable: true,
      });
      return { ok: false, error: msg };
    }
  }

  async function setPreferences(nextPrefs) {
    const checked = validateUpdatePreferences(nextPrefs);
    if (!checked.ok) {
      return { ok: false, error: checked.error };
    }
    const merged = { ...preferences, ...checked.value };
    try {
      await savePreferences(merged);
      preferences = merged;
      applyFeedAndPolicy();
      emitState();
      return { ok: true, state: getSnapshot() };
    } catch (err) {
      return { ok: false, error: (err && err.message) || "Could not save update preferences." };
    }
  }

  return {
    init,
    getSnapshot,
    checkForUpdates,
    downloadUpdate,
    installUpdate,
    setPreferences,
    createVerifiedPreUpdateBackup,
    verifyOrRecoverStorageOnStartup,
  };
}

module.exports = {
  createUpdateManager,
  DEFAULT_PREFERENCES,
  PREFERENCES_FILE,
  BACKUP_DIR_NAME,
};

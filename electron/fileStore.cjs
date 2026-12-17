// The desktop app's save file (app-storage.json in the app's data folder).
// Plain Node only, no require("electron"), so the tests can run it against a temporary folder.
//
// How a save works:
// 1. write the new data to a temporary file next to the real one
// 2. copy the current file to app-storage.bak.json (the last good copy)
// 3. rename the temporary file over app-storage.json (a rename is all-or-nothing)
// If any step fails, app-storage.json is left as it was and the error is reported.
//
// How a load works:
// - no file yet: start empty (or from the .bak copy if one exists)
// - file cannot be read as JSON: rename it to app-storage.corrupt-<time>.json, so nothing is lost,
//   and start from app-storage.bak.json if that one is readable

const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const DEFAULT_FILE_NAME = "app-storage.json";

function backupNameFor(fileName) {
  return fileName.replace(/\.json$/i, "") + ".bak.json";
}

function corruptNameFor(fileName, now = new Date()) {
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  return fileName.replace(/\.json$/i, "") + `.corrupt-${stamp}.json`;
}

function parseStoreText(raw) {
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Save file does not hold a JSON object");
  }
  return parsed;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// On Windows a virus scanner or the search indexer can hold the file for a moment,
// which makes a rename fail with EPERM or EBUSY. Try a few times before giving up.
async function renameWithRetry(from, to, attempts = 5) {
  for (let i = 1; ; i++) {
    try {
      await fs.rename(from, to);
      return;
    } catch (err) {
      const retryable = err && (err.code === "EPERM" || err.code === "EBUSY" || err.code === "EACCES");
      if (!retryable || i >= attempts) throw err;
      await sleep(40 * i);
    }
  }
}

// Writes the file and flushes it to disk before returning. A rename of the file after this cannot leave an empty or
// partly written file behind a power cut, because the new bytes are already on disk when it happens.
async function writeFileSynced(filePath, content) {
  const handle = await fs.open(filePath, "w");
  try {
    await handle.writeFile(content, "utf8");
    await handle.sync();
  } finally {
    await handle.close();
  }
}

/**
 * getDir: function returning (or resolving to) the folder that holds the save file.
 * log: optional function for warnings (defaults to console.warn).
 */
function createFileStore({ getDir, fileName = DEFAULT_FILE_NAME, log = console.warn } = {}) {
  if (typeof getDir !== "function") throw new Error("createFileStore needs getDir");
  let cache = null;
  let loading = null;

  async function paths() {
    const dir = await getDir();
    await fs.mkdir(dir, { recursive: true });
    return {
      dir,
      main: path.join(dir, fileName),
      bak: path.join(dir, backupNameFor(fileName)),
    };
  }

  async function readBackup(bakPath) {
    try {
      return parseStoreText(await fs.readFile(bakPath, "utf8"));
    } catch {
      return null;
    }
  }

  /**
   * Loads the store once and keeps it in memory.
   * Throws when the file exists but cannot be read (for example no permission), so a later save
   * does not replace the user's data with an empty store.
   */
  async function load() {
    if (cache) return cache;
    // The app asks for several keys at once. They share one read, so a damaged file is moved aside only once.
    if (!loading) {
      loading = readStore().finally(() => {
        loading = null;
      });
    }
    return loading;
  }

  async function readStore() {
    const p = await paths();
    let raw;
    try {
      raw = await fs.readFile(p.main, "utf8");
    } catch (err) {
      if (err && err.code === "ENOENT") {
        const fromBackup = await readBackup(p.bak);
        if (fromBackup) {
          log(`Save file missing; using backup copy ${p.bak}`);
          // Put the good copy back in place so the next start also finds it.
          await fs.copyFile(p.bak, p.main).catch(() => {});
        }
        cache = fromBackup || {};
        return cache;
      }
      throw err;
    }

    try {
      cache = parseStoreText(raw);
      return cache;
    } catch (parseErr) {
      const corruptPath = path.join(p.dir, corruptNameFor(fileName));
      try {
        await fs.rename(p.main, corruptPath);
        log(`Save file could not be read (${parseErr.message}); kept it as ${corruptPath}`);
      } catch (renameErr) {
        // Could not move it aside: do not carry on, or the next save would overwrite it.
        throw new Error(`Save file is damaged and could not be moved aside: ${renameErr.message}`, {
          cause: renameErr,
        });
      }
      const fromBackup = await readBackup(p.bak);
      if (fromBackup) {
        log(`Started from backup copy ${p.bak}`);
        // Put the good copy back in place so the next start also finds it.
        await fs.copyFile(p.bak, p.main).catch(() => {});
      }
      cache = fromBackup || {};
      return cache;
    }
  }

  /** Writes the whole store. On failure the old file stays and the error is thrown. */
  async function write(nextStore) {
    const p = await paths();
    const tmpPath = `${p.main}.tmp-${process.pid}-${crypto.randomUUID()}`;
    try {
      await writeFileSynced(tmpPath, JSON.stringify(nextStore, null, 2));
      // Keep the current file as the last good copy before replacing it.
      try {
        await fs.copyFile(p.main, p.bak);
      } catch (err) {
        if (!err || err.code !== "ENOENT") throw err;
      }
      await renameWithRetry(tmpPath, p.main);
      cache = nextStore;
    } catch (err) {
      await fs.unlink(tmpPath).catch(() => {});
      throw err;
    }
  }

  return {
    load,
    write,
    paths,
    /** For tests: forget the in-memory copy so the next load reads the disk. */
    resetCache() {
      cache = null;
    },
  };
}

module.exports = {
  DEFAULT_FILE_NAME,
  backupNameFor,
  corruptNameFor,
  parseStoreText,
  createFileStore,
  writeFileSynced,
};

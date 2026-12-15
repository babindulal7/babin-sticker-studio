// Offline internal-update inventory snapshot. Never restores, deletes or changes live data.
// Call only after the operator has saved/exported work and fully quit Sticker Studio.
import { createHash } from "node:crypto";
import { lstat, mkdtemp, readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";

const STORE_FILES = ["app-storage.json", "app-storage.bak.json"];
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function readStore(file, optional) {
  let stat;
  try {
    stat = await lstat(file);
  } catch (error) {
    if (optional && error.code === "ENOENT") return null;
    throw error;
  }
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("Snapshot requires ordinary store files.");
  const bytes = await readFile(file);
  const parsed = JSON.parse(bytes.toString("utf8"));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid store JSON.");
  return bytes;
}

export async function createOfflineStoreSnapshot({ sourceDir, destinationParent, offlineConfirmed } = {}) {
  if (offlineConfirmed !== true) throw new Error("Save all work and fully quit Sticker Studio first.");
  const source = await realpath(sourceDir);
  const parent = await realpath(destinationParent);
  const relative = path.relative(source, parent);
  if (relative === "" || (!relative.startsWith(".." + path.sep) && relative !== ".." && !path.isAbsolute(relative))) {
    throw new Error("Backup destination must be outside the app data directory.");
  }
  const originals = [];
  for (const name of STORE_FILES) {
    const bytes = await readStore(path.join(source, name), name !== STORE_FILES[0]);
    if (bytes) originals.push({ name, bytes });
  }
  const folder = await mkdtemp(path.join(parent, "babin-store-snapshot-"));
  const files = [];
  for (const { name, bytes } of originals) {
    const destination = path.join(folder, name);
    await writeFile(destination, bytes, { flag: "wx", mode: 0o600 });
    const copied = await readFile(destination);
    const current = await readStore(path.join(source, name), false);
    if (hash(copied) !== hash(bytes) || hash(current) !== hash(bytes)) {
      throw new Error("Snapshot verification failed or source changed; do not activate the update.");
    }
    files.push({ name, size: bytes.length, sha256: hash(bytes) });
  }
  // A second read detects a changed or newly created store during the snapshot.
  for (const name of STORE_FILES) {
    const current = await readStore(path.join(source, name), name !== STORE_FILES[0]);
    const original = originals.find((file) => file.name === name);
    if (Boolean(current) !== Boolean(original) || (current && hash(current) !== hash(original.bytes))) {
      throw new Error("Store changed during snapshot; do not activate the update.");
    }
  }
  const manifest = { schema: 1, files, createdAt: new Date().toISOString() };
  await writeFile(path.join(folder, "snapshot-evidence.json"), JSON.stringify(manifest, null, 2) + "\n", {
    flag: "wx",
    mode: 0o600,
  });
  return { folder, manifest };
}

// Offline profile backup. A private copy only; never launches, restores or mutates the source.
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { createReadStream } from "node:fs";
import { copyFile, lstat, mkdir, mkdtemp, readdir, realpath, writeFile } from "node:fs/promises";
import path from "node:path";

async function digest(file) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

async function inventory(root, relative = "") {
  const entries = [];
  for (const name of (await readdir(path.join(root, relative))).sort()) {
    const key = path.join(relative, name);
    const file = path.join(root, key);
    const stat = await lstat(file);
    if (stat.isSymbolicLink()) throw new Error("Refusing linked profile entry: " + key);
    if (stat.isDirectory()) {
      entries.push({ key, kind: "directory" });
      entries.push(...(await inventory(root, key)));
    } else if (stat.isFile()) {
      if (stat.nlink !== 1) throw new Error("Refusing hard-linked profile entry: " + key);
      entries.push({ key, kind: "file", size: stat.size, sha256: await digest(file) });
    } else {
      throw new Error("Refusing special profile entry: " + key);
    }
  }
  return entries;
}

function sameEntries(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function inside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === "" || (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(".." + path.sep));
}

export async function createOfflineProfileBackup({ sourceDir, destinationParent, offlineConfirmed } = {}) {
  if (offlineConfirmed !== true) throw new Error("Fully quit the application before backup.");
  const source = await realpath(sourceDir);
  const parent = await realpath(destinationParent);
  if (inside(source, parent)) throw new Error("Backup destination must be outside the profile.");
  const before = await inventory(source);
  if (!before.some((entry) => entry.key === "app-storage.json" && entry.kind === "file")) {
    throw new Error("Expected the existing Sticker Studio store.");
  }
  const folder = await mkdtemp(path.join(parent, "babin-profile-backup-"));
  const profile = path.join(folder, "profile");
  await mkdir(profile, { mode: 0o700 });
  for (const entry of before) {
    const target = path.join(profile, entry.key);
    if (entry.kind === "directory") {
      await mkdir(target, { mode: 0o700 });
    } else {
      const original = path.join(source, entry.key);
      const stat = await lstat(original);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) {
        throw new Error("Profile changed during backup.");
      }
      await copyFile(original, target, constants.COPYFILE_EXCL);
    }
  }
  const [after, copied] = await Promise.all([inventory(source), inventory(profile)]);
  if (!sameEntries(before, after) || !sameEntries(before, copied)) {
    throw new Error("Backup mismatch or profile changed; do not activate.");
  }
  const manifest = { schema: 1, files: before, createdAt: new Date().toISOString() };
  await writeFile(path.join(folder, "profile-evidence.json"), JSON.stringify(manifest, null, 2) + "\n", {
    flag: "wx",
    mode: 0o600,
  });
  return { folder, manifest };
}

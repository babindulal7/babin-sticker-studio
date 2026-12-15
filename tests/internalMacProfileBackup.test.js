import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createOfflineProfileBackup } from "../scripts/internal-mac-profile-backup.mjs";

describe("offline internal profile backup (synthetic only)", () => {
  let root;
  let source;
  let destination;

  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), "babin-profile-test-"));
    source = path.join(root, "source");
    destination = path.join(root, "backups");
    await Promise.all([mkdir(source), mkdir(destination)]);
    await writeFile(path.join(source, "app-storage.json"), '{"sku":"CAM-01"}');
    await mkdir(path.join(source, "Local Storage"));
    await writeFile(path.join(source, "Local Storage", "synthetic.db"), Buffer.from([0, 1, 2, 255]));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("copies nested profile bytes and records verification without changing the source", async () => {
    const result = await createOfflineProfileBackup({
      sourceDir: source,
      destinationParent: destination,
      offlineConfirmed: true,
    });
    expect(result.manifest.files).toHaveLength(3);
    expect(await readFile(path.join(result.folder, "profile", "Local Storage", "synthetic.db"))).toEqual(
      Buffer.from([0, 1, 2, 255])
    );
    expect(await readFile(path.join(source, "app-storage.json"), "utf8")).toBe('{"sku":"CAM-01"}');
  });

  it("fails closed without an offline confirmation or with a nested destination", async () => {
    await expect(
      createOfflineProfileBackup({ sourceDir: source, destinationParent: destination })
    ).rejects.toThrow();
    await expect(
      createOfflineProfileBackup({ sourceDir: source, destinationParent: source, offlineConfirmed: true })
    ).rejects.toThrow();
  });

  it("rejects unexpected links rather than copying external private files", async () => {
    if (process.platform === "win32") return;
    await symlink(destination, path.join(source, "external"));
    await expect(
      createOfflineProfileBackup({ sourceDir: source, destinationParent: destination, offlineConfirmed: true })
    ).rejects.toThrow();
  });
});

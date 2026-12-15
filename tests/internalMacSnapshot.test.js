import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createOfflineStoreSnapshot } from "../scripts/internal-mac-snapshot.mjs";

describe("offline internal update snapshot", () => {
  let root;
  let source;
  let destination;
  const raw = JSON.stringify({ babin_items: [{ sku: "CAM-01", serial: "SYNTHETIC" }] });

  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), "babin-snapshot-test-"));
    source = path.join(root, "source");
    destination = path.join(root, "backups");
    await Promise.all([mkdir(source), mkdir(destination)]);
    await writeFile(path.join(source, "app-storage.json"), raw);
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("creates verified copies without changing the original inventory", async () => {
    await writeFile(path.join(source, "app-storage.bak.json"), raw);
    const result = await createOfflineStoreSnapshot({
      sourceDir: source,
      destinationParent: destination,
      offlineConfirmed: true,
    });
    expect(result.manifest.files).toHaveLength(2);
    expect(await readFile(path.join(result.folder, "app-storage.json"), "utf8")).toBe(raw);
    expect(await readFile(path.join(source, "app-storage.json"), "utf8")).toBe(raw);
    expect(result.manifest.files[0].sha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it("refuses a snapshot without offline confirmation", async () => {
    await expect(
      createOfflineStoreSnapshot({ sourceDir: source, destinationParent: destination })
    ).rejects.toThrow();
  });

  it("rejects damaged stores and destinations inside the app data folder", async () => {
    await expect(
      createOfflineStoreSnapshot({ sourceDir: source, destinationParent: source, offlineConfirmed: true })
    ).rejects.toThrow();
    await writeFile(path.join(source, "app-storage.json"), "{damaged");
    await expect(
      createOfflineStoreSnapshot({ sourceDir: source, destinationParent: destination, offlineConfirmed: true })
    ).rejects.toThrow();
  });

  it("rejects symbolic-link store files", async () => {
    if (process.platform === "win32") return;
    const target = path.join(root, "target.json");
    await writeFile(target, raw);
    await rm(path.join(source, "app-storage.json"));
    await symlink(target, path.join(source, "app-storage.json"));
    await expect(
      createOfflineStoreSnapshot({ sourceDir: source, destinationParent: destination, offlineConfirmed: true })
    ).rejects.toThrow();
  });
});

// Tests for the desktop app's save file (electron/fileStore.cjs) in a temporary folder.
// The module uses plain Node only, so no Electron is needed.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import "./helpers/nodeRequire.js";
import fileStoreModule from "../electron/fileStore.cjs";

const { createFileStore, backupNameFor, corruptNameFor } = fileStoreModule;

let dir;
let warnings;

function newStore() {
  return createFileStore({ getDir: () => dir, log: (m) => warnings.push(m) });
}

const mainFile = () => path.join(dir, "app-storage.json");
const bakFile = () => path.join(dir, "app-storage.bak.json");
const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "babin-store-test-"));
  warnings = [];
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("file names", () => {
  it("names the backup and damaged copies next to the save file", () => {
    expect(backupNameFor("app-storage.json")).toBe("app-storage.bak.json");
    const name = corruptNameFor("app-storage.json", new Date("2026-12-09T09:30:12.345Z"));
    expect(name).toBe("app-storage.corrupt-2026-12-09T09-30-12-345Z.json");
  });
});

describe("createFileStore", () => {
  it("starts empty when there is no save file", async () => {
    const store = newStore();
    expect(await store.load()).toEqual({});
  });

  it("writes, then keeps the previous file as the backup copy", async () => {
    const store = newStore();
    await store.write({ a: "1" });
    expect(readJson(mainFile())).toEqual({ a: "1" });
    expect(fs.existsSync(bakFile())).toBe(false);

    await store.write({ a: "2" });
    expect(readJson(mainFile())).toEqual({ a: "2" });
    expect(readJson(bakFile())).toEqual({ a: "1" });

    // No temporary files left behind.
    const leftovers = fs.readdirSync(dir).filter((n) => n.includes(".tmp-"));
    expect(leftovers).toHaveLength(0);
  });

  it("reads back what was written after a restart", async () => {
    await newStore().write({ babin_items: "[1,2]" });
    const again = newStore();
    expect(await again.load()).toEqual({ babin_items: "[1,2]" });
  });

  it("moves a damaged save file aside and starts from the backup copy", async () => {
    fs.writeFileSync(bakFile(), JSON.stringify({ babin_items: '["good"]' }));
    fs.writeFileSync(mainFile(), "{ this is not json");
    const store = newStore();
    expect(await store.load()).toEqual({ babin_items: '["good"]' });

    const corrupt = fs.readdirSync(dir).filter((n) => n.startsWith("app-storage.corrupt-"));
    expect(corrupt).toHaveLength(1);
    expect(fs.readFileSync(path.join(dir, corrupt[0]), "utf8")).toBe("{ this is not json");
    // The good copy is put back as the save file.
    expect(readJson(mainFile())).toEqual({ babin_items: '["good"]' });
    expect(warnings.length).toBeGreaterThan(0);
  });

  it("moves a damaged save file aside and starts empty when there is no backup", async () => {
    fs.writeFileSync(mainFile(), "[1,2,3]"); // valid JSON but not an object
    const store = newStore();
    expect(await store.load()).toEqual({});
    const corrupt = fs.readdirSync(dir).filter((n) => n.startsWith("app-storage.corrupt-"));
    expect(corrupt).toHaveLength(1);
  });

  it("uses the backup copy when the save file is missing (cut off between steps)", async () => {
    fs.writeFileSync(bakFile(), JSON.stringify({ k: "v" }));
    expect(await newStore().load()).toEqual({ k: "v" });
  });

  it("keeps the old file and reports the error when a write fails", async () => {
    const store = newStore();
    await store.write({ a: "old" });
    const bad = {};
    bad.self = bad; // cannot be written as JSON
    let error = null;
    try {
      await store.write(bad);
    } catch (e) {
      error = e;
    }
    expect(error).toBeTruthy();
    expect(readJson(mainFile())).toEqual({ a: "old" });
    expect(await store.load()).toEqual({ a: "old" });
    const leftovers = fs.readdirSync(dir).filter((n) => n.includes(".tmp-"));
    expect(leftovers).toHaveLength(0);
  });
});

describe("loading a damaged save file", () => {
  it("serves the backup to every request made at once", async () => {
    fs.writeFileSync(mainFile(), "{broken");
    fs.writeFileSync(bakFile(), JSON.stringify({ items: "kept" }));
    const store = newStore();
    const loads = await Promise.all(Array.from({ length: 7 }, () => store.load()));
    expect(loads).toEqual(Array(7).fill({ items: "kept" }));
  });
});

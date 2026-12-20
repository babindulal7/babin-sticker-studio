import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const repo = path.resolve(import.meta.dirname, "..");

describe("macOS verification script regressions", () => {
  it("preserves native darwin window-all-closed behavior while quitting cleanly in check-electron-close-save", () => {
    const main = fs.readFileSync(path.join(repo, "electron", "main.cjs"), "utf8");
    const closeSave = fs.readFileSync(path.join(repo, "scripts", "check-electron-close-save.mjs"), "utf8");
    expect(main).toContain('if (process.platform !== "darwin") app.quit();');
    expect(closeSave).toContain('if (process.platform === "darwin") app.quit();');
  });

  it("asserts non-empty queue before upgrade and exact queue preservation across upgrade and rollback", () => {
    const rehearsal = fs.readFileSync(path.join(repo, "scripts", "internal-mac-native-rehearsal.mjs"), "utf8");
    expect(rehearsal).toContain("assert.equal(JSON.parse(queue).length, 1");
    expect(rehearsal).toContain("assert.deepEqual(JSON.parse(await readQueue(upgraded)), JSON.parse(queue))");
    expect(rehearsal).toContain("assert.deepEqual(JSON.parse(await readQueue(rolledBack)), JSON.parse(queue))");
  });
});

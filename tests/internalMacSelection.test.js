import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { selectCandidate, rollbackSelection, changeSelection } from "../scripts/internal-mac-selection.mjs";

const a = "a".repeat(40);
const b = "b".repeat(40);

describe("internal Mac candidate selection (synthetic only)", () => {
  let root;

  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), "babin-selection-test-"));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("selects only accepted commits and preserves the previous version", () => {
    const first = selectCandidate(null, a, a);
    const next = selectCandidate(first, b, b);
    expect(next).toEqual({ schema: 1, current: b, previous: a });
    expect(selectCandidate(next, b, b)).toEqual(next);
    expect(() => selectCandidate(next, a, b)).toThrow();
    expect(() => rollbackSelection(next, b)).toThrow();
    expect(rollbackSelection(next, a)).toEqual({ schema: 1, current: a, previous: b });
  });

  it("atomically changes the selection and rolls back without changing inventory", async () => {
    const inventory = path.join(root, "synthetic-inventory.json");
    await writeFile(inventory, '{"sku":"CAM-01"}');
    await changeSelection({ directory: root, expectedCurrent: null, candidate: a, acceptedSha: a });
    await changeSelection({ directory: root, expectedCurrent: a, candidate: b, acceptedSha: b });
    await writeFile(inventory, '{"sku":"CAM-02"}');
    const rolledBack = await changeSelection({
      directory: root,
      expectedCurrent: b,
      acceptedSha: a,
      rollback: true,
    });
    expect(rolledBack.current).toBe(a);
    expect(JSON.parse(await readFile(path.join(root, "selection.json"), "utf8"))).toEqual(rolledBack);
    expect(await readFile(inventory, "utf8")).toBe('{"sku":"CAM-02"}');
  });

  it("rejects stale requests and invalid records without replacing state", async () => {
    await changeSelection({ directory: root, expectedCurrent: null, candidate: a, acceptedSha: a });
    await expect(
      changeSelection({ directory: root, expectedCurrent: b, candidate: b, acceptedSha: b })
    ).rejects.toThrow();
    const statePath = path.join(root, "selection.json");
    expect(JSON.parse(await readFile(statePath, "utf8")).current).toBe(a);
    await writeFile(statePath, "{damaged");
    await expect(
      changeSelection({ directory: root, expectedCurrent: a, candidate: b, acceptedSha: b })
    ).rejects.toThrow();
    expect(await readFile(statePath, "utf8")).toBe("{damaged");
  });

  it("fails closed if another selection operation holds the lock", async () => {
    await mkdir(path.join(root, ".selection-lock"));
    await expect(
      changeSelection({ directory: root, expectedCurrent: null, candidate: a, acceptedSha: a })
    ).rejects.toThrow();
  });
});

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { rehearseInternalUpdate } from "../scripts/internal-mac-rehearsal.mjs";
import { changeSelection } from "../scripts/internal-mac-selection.mjs";

const previous = "a".repeat(40);
const candidate = "b".repeat(40);

describe("internal Mac launcher rehearsal (synthetic only)", () => {
  let root;
  let options;

  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), "babin-launcher-test-"));
    const directory = path.join(root, "launcher");
    const sourceDir = path.join(root, "profile");
    const destinationParent = path.join(root, "backups");
    await Promise.all([mkdir(directory), mkdir(sourceDir), mkdir(destinationParent)]);
    await writeFile(path.join(sourceDir, "app-storage.json"), '{"sku":"CAM-01"}');
    await changeSelection({ directory, expectedCurrent: null, candidate: previous, acceptedSha: previous });
    options = {
      directory,
      sourceDir,
      destinationParent,
      expectedCurrent: previous,
      candidate,
      verifyCandidate: vi.fn(async () => true),
      verifyOffline: vi.fn(async () => true),
      launchSynthetic: vi.fn(async () => true),
    };
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("backs up data before selecting and launching an accepted synthetic candidate", async () => {
    const result = await rehearseInternalUpdate(options);
    expect(result.ok).toBe(true);
    expect(result.selection.current).toBe(candidate);
    expect(result.selection.previous).toBe(previous);
    expect(options.launchSynthetic).toHaveBeenCalledWith(candidate);
    expect(await readFile(path.join(result.backup.folder, "profile", "app-storage.json"), "utf8")).toBe(
      '{"sku":"CAM-01"}'
    );
  });

  it("refuses to select or launch an unapproved candidate", async () => {
    options.verifyCandidate.mockResolvedValue(false);
    await expect(rehearseInternalUpdate(options)).rejects.toThrow();
    expect(options.launchSynthetic).not.toHaveBeenCalled();
    const record = JSON.parse(await readFile(path.join(options.directory, "selection.json"), "utf8"));
    expect(record.current).toBe(previous);
  });

  it("refuses launch if the app restarts during backup", async () => {
    options.verifyOffline.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await expect(rehearseInternalUpdate(options)).rejects.toThrow();
    expect(options.launchSynthetic).not.toHaveBeenCalled();
  });

  it("preserves new inventory after an unconfirmed launch and retains the previous bundle selection", async () => {
    options.launchSynthetic.mockImplementationOnce(async () => {
      await writeFile(path.join(options.sourceDir, "app-storage.json"), '{"sku":"CAM-02"}');
      return false;
    });
    const result = await rehearseInternalUpdate(options);
    expect(result.ok).toBe(false);
    expect(result.selection.previous).toBe(previous);
    expect(await readFile(path.join(options.sourceDir, "app-storage.json"), "utf8")).toBe('{"sku":"CAM-02"}');
  });
});

// The install guard's safety context (DK-10). The renderer must report the work that is really running: a print or
// PDF export, a backup or restore, and saves that have not finished. Before this, isBackupBusy was always false and
// hasUnsavedChanges was never true, because nothing set the save status to "saving".
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import "./helpers/nodeRequire.js";
import guards from "../electron/updateGuards.cjs";
import { buildUpdateSafetyContext, getInstallBlockers } from "../src/hooks/useDesktopUpdater.js";

const source = (relative) => readFileSync(new URL(relative, import.meta.url), "utf8");

describe("buildUpdateSafetyContext", () => {
  it("allows the install when nothing is running", () => {
    const context = buildUpdateSafetyContext({});
    expect(context).toEqual({ isPrinting: false, isBackupBusy: false, hasUnsavedChanges: false, saveStatus: "idle" });
    expect(guards.validateInstallRequest(context).ok).toBe(true);
    expect(getInstallBlockers(context)).toEqual([]);
  });

  it("holds the install while a print or PDF export is running", () => {
    const context = buildUpdateSafetyContext({ printActive: true });
    expect(guards.validateInstallRequest(context).blockers).toEqual([
      "A print job or PDF export is currently in progress.",
    ]);
    expect(getInstallBlockers(context)).toEqual(["A print job or PDF export is currently active."]);
  });

  it("holds the install while a backup, restore or safety snapshot is running", () => {
    const context = buildUpdateSafetyContext({ backupBusy: true });
    expect(context.isBackupBusy).toBe(true);
    expect(guards.validateInstallRequest(context).ok).toBe(false);
    expect(getInstallBlockers(context)).toEqual(["A backup or restore operation is currently active."]);
  });

  it("treats saves still in flight as unsaved changes that are being saved", () => {
    const context = buildUpdateSafetyContext({ savesPending: 2 });
    expect(context.hasUnsavedChanges).toBe(true);
    expect(context.saveStatus).toBe("saving");
    const decision = guards.validateInstallRequest(context);
    expect(decision.ok).toBe(false);
    expect(decision.blockers).toEqual([
      "There are unsaved changes waiting to be saved.",
      "Data is currently being saved to disk.",
    ]);
  });

  it("keeps a failed save blocking, and reports a finished save as saved", () => {
    expect(buildUpdateSafetyContext({ saveStatus: "error" }).saveStatus).toBe("error");
    expect(guards.validateInstallRequest(buildUpdateSafetyContext({ saveStatus: "error" })).ok).toBe(false);
    const saved = buildUpdateSafetyContext({ saveStatus: "saved", savesPending: 0 });
    expect(saved).toMatchObject({ hasUnsavedChanges: false, saveStatus: "saved" });
    expect(guards.validateInstallRequest(saved).ok).toBe(true);
  });
});

describe("the renderer reports live busy state, not constants", () => {
  it("builds the context in the root from print, backup and save state", () => {
    const root = source("../BabinRentals-StickerApp.jsx");
    expect(root).toContain("buildUpdateSafetyContext(");
    expect(root).not.toMatch(/isBackupBusy:\s*false/);
    expect(root).toContain("savesPending");
    expect(root).toContain("onBusyChange={setPrintBusy}");
    expect(root).toContain("onBackupBusyChange={reportBackupBusy}");
  });

  it("counts a restore in the root from the moment it starts until its apply finishes", () => {
    const root = source("../BabinRentals-StickerApp.jsx");
    expect(root).toContain("reportBackupBusy(true);");
    expect(root).toContain(".finally(() => reportBackupBusy(false))");
  });

  it("reports print and export busy around each run, not from an effect that unmounting can skip", () => {
    const printView = source("../src/components/print/PrintView.jsx");
    const count = (pattern) => (printView.match(pattern) || []).length;
    expect(count(/onBusyChange\?\.\(true\)/g)).toBe(2);
    expect(count(/onBusyChange\?\.\(false\)/g)).toBe(2);
  });

  it("reports backup and restore busy from the settings modal around each run", () => {
    const settings = source("../src/components/common/SettingsModal.jsx");
    const count = (pattern) => (settings.match(pattern) || []).length;
    expect(count(/onBackupBusyChange\?\.\(true\)/g)).toBe(2);
    expect(count(/onBackupBusyChange\?\.\(false\)/g)).toBe(2);
  });
});

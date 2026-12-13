import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import { CalibrationPanel } from "../src/components/calibration/CalibrationPanel.jsx";
import { CutterCalibration } from "../src/components/calibration/CutterCalibration.jsx";
import { readSavedCalibration } from "../src/components/calibration/useCalibrationProfiles.js";
import { loadPrinterProfiles, loadCutterProfile, emptyPrinterStore } from "../src/utils/calibration.js";
import { STORE_KEYS } from "../src/config/tokens.js";

// Smoke tests: the two calibration wizards render their steps and fields. The saving and
// measuring maths is covered in calibration.test.js and cutterCalibration.test.js.

describe("calibration wizards", () => {
  it("printer wizard shows its five steps and the measurement fields", () => {
    const html = renderToStaticMarkup(<CalibrationPanel settings={{}} paperSize="A4" />);
    expect(html).toContain("Printer calibration");
    expect(html).toContain("Printer profile");
    expect(html).toContain("Print test sheet");
    expect(html).toContain("Measurements");
    expect(html).toContain("Save or reset");
  });

  it("cutter wizard renders without a saved profile", () => {
    const html = renderToStaticMarkup(<CutterCalibration />);
    expect(html).toContain("Cutter");
    expect(html).toContain("HP-GL units per mm");
  });
});

// A saved value that cannot be read must never look like "nothing saved": Save would overwrite the profiles.
describe("saved calibration read failures", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const failedRead = async () => ({
    ok: false,
    value: null,
    error: "The saved data could not be read (boom).",
  });

  it("reports a failed checked read as an error, not as an empty store", async () => {
    const r = await readSavedCalibration(STORE_KEYS.printerCalibration, loadPrinterProfiles, failedRead);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/could not be read/);
  });

  it("reports an unparseable saved printer profile as an error", async () => {
    vi.stubGlobal("window", { localStorage: { getItem: () => "{not json" } });
    const r = await readSavedCalibration(STORE_KEYS.printerCalibration, loadPrinterProfiles);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/could not be read/);
  });

  it("reports an unparseable saved cutter profile as an error", async () => {
    vi.stubGlobal("window", { localStorage: { getItem: () => "{not json" } });
    const r = await readSavedCalibration(STORE_KEYS.cutterCalibration, loadCutterProfile);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/could not be read/);
  });

  it("treats nothing saved yet as a normal empty state, not an error", async () => {
    vi.stubGlobal("window", { localStorage: { getItem: () => null } });
    const printer = await readSavedCalibration(STORE_KEYS.printerCalibration, loadPrinterProfiles);
    expect(printer).toMatchObject({ ok: true, value: emptyPrinterStore() });
    const cutter = await readSavedCalibration(STORE_KEYS.cutterCalibration, loadCutterProfile);
    expect(cutter).toMatchObject({ ok: true, value: null });
  });

  it("parses a readable saved printer store with the existing loader", async () => {
    const stored = { schema: 1, active: {}, profiles: [] };
    vi.stubGlobal("window", { localStorage: { getItem: () => JSON.stringify(stored) } });
    const r = await readSavedCalibration(STORE_KEYS.printerCalibration, loadPrinterProfiles);
    expect(r).toMatchObject({ ok: true, value: stored });
  });

  it("both wizards read through the checked helper and keep the write controls behind a successful load", () => {
    const read = (f) => fs.readFileSync(new URL(`../src/components/calibration/${f}`, import.meta.url), "utf8");
    const printer = read("CalibrationPanel.jsx");
    const cutter = read("CutterCalibration.jsx");
    expect(printer).toContain("readSavedCalibration(STORE_KEYS.printerCalibration, loadPrinterProfiles)");
    expect(printer).not.toMatch(/loadPrinterProfiles\(\)/);
    expect(printer).toContain('<InlineAlert tone="error" role="alert">');
    expect(printer).toMatch(/leftIcon=\{<RotateCcw size=\{16\} \/>\} disabled=\{!loaded\}/);
    expect(cutter).toContain("readSavedCalibration(STORE_KEYS.cutterCalibration, loadCutterProfile)");
    expect(cutter).not.toMatch(/loadCutterProfile\(\)/);
    expect(cutter).toContain('<InlineAlert tone="error" role="alert">');
    expect(cutter).toMatch(/if \(!loaded\) return;/);
    expect(cutter).toMatch(/disabled=\{!loaded\}\s+onClick=\{\(\) => setConfirmReset\(true\)\}/);
  });
});

describe("saved profiles that are not valid", () => {
  it("reads a printer store with an invalid active profile as usable, and says what was dropped", async () => {
    const raw = { profiles: [{ id: "bad", kind: "nope" }], active: { a4: "bad" } };
    const r = await readSavedCalibration(STORE_KEYS.printerCalibration, loadPrinterProfiles, async () => ({
      ok: true,
      value: raw,
    }));
    expect(r.ok).toBe(true);
    expect(r.dropped).toBe(1);
    expect(r.invalidKinds).toEqual(["a4"]);
  });

  it("reads an empty printer store as nothing dropped", async () => {
    const r = await readSavedCalibration(STORE_KEYS.printerCalibration, loadPrinterProfiles, async () => ({
      ok: true,
      value: { profiles: [], active: {} },
    }));
    expect(r.dropped).toBe(0);
    expect(r.invalidKinds).toEqual([]);
  });

  it("reads a cutter profile that is not valid as a note, not as nothing saved", async () => {
    const r = await readSavedCalibration(STORE_KEYS.cutterCalibration, loadCutterProfile, async () => ({
      ok: true,
      value: { schema: 1, profile: "garbage" },
    }));
    expect(r.ok).toBe(true);
    expect(r.value).toBeNull();
    expect(r.dropped).toBe(1);
    expect(r.invalidKinds).toEqual(["cutter"]);
  });
});

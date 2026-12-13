import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { printCalibrationFrom } from "../src/components/calibration/useCalibrationProfiles.js";

// The print page applies the saved calibration, or nothing when a read fails. A failed read never looks like
// "nothing saved": the job still prints, and the page says a correction was not applied.
describe("print calibration", () => {
  it("reports no error when nothing is saved", () => {
    const r = printCalibrationFrom({ ok: true, value: {} }, { ok: true, value: null }, "A4");
    expect(r.printerProfile).toBeNull();
    expect(r.cutterProfile).toBeNull();
    expect(r.calibrationError).toBeNull();
  });

  it("names a failed printer read and still applies the cutter read", () => {
    const r = printCalibrationFrom({ ok: false, error: "bad" }, { ok: true, value: null }, "A4");
    expect(r.printerProfile).toBeNull();
    expect(r.calibrationError).toBe("The saved printer calibration could not be read.");
  });

  it("names a failed cutter read", () => {
    const r = printCalibrationFrom({ ok: true, value: {} }, { ok: false, error: "bad" }, "A4");
    expect(r.cutterProfile).toBeNull();
    expect(r.calibrationError).toBe("The saved cutter calibration could not be read.");
  });

  it("names both when both reads fail", () => {
    const r = printCalibrationFrom({ ok: false, error: "x" }, { ok: false, error: "y" }, "Letter");
    expect(r.calibrationError).toBe("The saved printer and cutter calibration could not be read.");
  });

  it("the module never uses the unchecked read for the print side", () => {
    const src = readFileSync(
      new URL("../src/components/calibration/useCalibrationProfiles.js", import.meta.url),
      "utf8"
    );
    expect(src).not.toMatch(/storeLoad\(/);
    expect(src).toMatch(/readSavedCalibration\(STORE_KEYS\.printerCalibration/);
  });
});

describe("printCalibrationFrom names what is missing", () => {
  it("lists only the side that failed", () => {
    expect(printCalibrationFrom({ ok: false, error: "bad" }, { ok: true, value: null }, "A4").failed).toEqual([
      "printer",
    ]);
    expect(printCalibrationFrom({ ok: true, value: {} }, { ok: false, error: "bad" }, "A4").failed).toEqual(["cutter"]);
    expect(printCalibrationFrom({ ok: true, value: {} }, { ok: true, value: null }, "A4").failed).toEqual([]);
  });

  it("passes a successful cutter read through as its profile", () => {
    const profile = { id: "cutter-1" };
    expect(printCalibrationFrom({ ok: true, value: {} }, { ok: true, value: profile }, "A4").cutterProfile).toBe(
      profile
    );
  });
});

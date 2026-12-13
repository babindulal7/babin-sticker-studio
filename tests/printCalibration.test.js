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

describe("printCalibrationFrom with a profile that is not valid", () => {
  it("says the job's own printer calibration is not valid, and names the side", () => {
    const r = printCalibrationFrom(
      { ok: true, value: { profiles: [], active: {} }, invalidKinds: ["a4"] },
      { ok: true, value: null },
      "A4"
    );
    expect(r.calibrationError).toBe("The saved printer calibration has a profile that is not valid.");
    expect(r.failed).toEqual(["printer"]);
  });

  it("does not warn about a profile that is not valid for another paper size", () => {
    const r = printCalibrationFrom(
      { ok: true, value: { profiles: [], active: {} }, invalidKinds: ["letter"] },
      { ok: true, value: null },
      "A4"
    );
    expect(r.calibrationError).toBeNull();
    expect(r.failed).toEqual([]);
  });

  it("reports a failed read and an invalid cutter profile together", () => {
    const r = printCalibrationFrom(
      { ok: false, error: "bad" },
      { ok: true, value: null, invalidKinds: ["cutter"] },
      "A4"
    );
    expect(r.calibrationError).toBe(
      "The saved printer calibration could not be read. The saved cutter calibration has a profile that is not valid."
    );
    expect(r.failed).toEqual(["printer", "cutter"]);
  });
});

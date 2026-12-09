import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CalibrationPanel } from "../src/components/calibration/CalibrationPanel.jsx";
import { CutterCalibration } from "../src/components/calibration/CutterCalibration.jsx";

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

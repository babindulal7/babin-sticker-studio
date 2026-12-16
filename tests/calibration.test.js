import { describe, it, expect } from "vitest";
import {
  defaultPrinterProfile,
  validatePrinterProfile,
  normalizePrinterProfile,
  computePrinterCorrection,
  readPrintableBounds,
  applyCorrection,
  resetPrinterProfile,
  applyProfileToPoint,
  applyProfileToRect,
  printerCssTransform,
  printerCalibrationCss,
  isIdentityProfile,
  kindForPaperSize,
  upsertPrinterProfile,
  activePrinterProfile,
  normalizePrinterStore,
  loadPrinterProfiles,
  savePrinterProfiles,
  loadCutterProfile,
  saveCutterProfile,
  readNumber,
} from "../src/utils/calibration.js";
import { buildCalibrationSheetHtml, calibrationSheetLayout } from "../src/utils/calibrationSheet.js";
import { buildPrintDocumentHtml, getPaperDimensions } from "../src/utils/printUtils.js";
import { STORE_KEYS } from "../src/config/tokens.js";

const NOW = new Date("2026-12-09T10:00:00Z");
const memoryStore = () => {
  const data = {};
  return {
    data,
    load: async (k) => (k in data ? JSON.parse(data[k]) : null),
    save: async (k, v) => {
      data[k] = JSON.stringify(v);
    },
  };
};

describe("printer profiles", () => {
  it("starts with no correction for every printer kind", () => {
    for (const kind of ["a4", "letter", "thermal"]) {
      const p = defaultPrinterProfile(kind);
      expect(p).toMatchObject({ kind, scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0, version: 1 });
      expect(validatePrinterProfile(p)).toEqual([]);
      expect(isIdentityProfile(p)).toBe(true);
    }
    expect(defaultPrinterProfile("thermal").dpi).toBe(203);
    expect(defaultPrinterProfile("a4")).toMatchObject({ pageW: 210, pageH: 297 });
  });

  it("maps paper sizes to profile kinds", () => {
    expect(kindForPaperSize("A4")).toBe("a4");
    expect(kindForPaperSize("Letter")).toBe("letter");
    expect(kindForPaperSize("Roll")).toBe("thermal");
  });

  it("rejects scales, shifts and margins out of range or not numbers", () => {
    const base = defaultPrinterProfile("a4");
    expect(validatePrinterProfile({ ...base, scaleX: 1.2 }).length).toBe(1);
    expect(validatePrinterProfile({ ...base, scaleY: 0.85 }).length).toBe(1);
    expect(validatePrinterProfile({ ...base, offsetX: 10.5 }).length).toBe(1);
    expect(validatePrinterProfile({ ...base, offsetY: "2" }).length).toBe(1);
    expect(validatePrinterProfile({ ...base, scaleX: NaN }).length).toBe(1);
    expect(
      validatePrinterProfile({
        ...base,
        printableBounds: { top: -1, right: 0, bottom: 0, left: 0 },
      }).length
    ).toBe(1);
    expect(validatePrinterProfile(null)).toEqual(["The printer profile is missing."]);
    expect(validatePrinterProfile({ ...base, version: "1</style><script>alert(1)</script>" }).length).toBe(1);
    expect(validatePrinterProfile({ ...base, version: 0 }).length).toBe(1);
    expect(validatePrinterProfile({ ...base, version: 1.5 }).length).toBe(1);
    expect(normalizePrinterProfile({ kind: "a4", scaleX: 5 })).toBe(null);
    expect(normalizePrinterProfile({ kind: "a4", version: "</style><img src=x onerror=alert(1)>" })).toBe(null);
    expect(normalizePrinterProfile({ kind: "a4", offsetX: 1.5 }).offsetX).toBe(1.5);
  });

  it("neutralizes style/HTML breakout characters in printerCalibrationCss comments", () => {
    const evilName = {
      ...defaultPrinterProfile("a4"),
      scaleX: 1.01,
      name: "</style><script>window.__xss=1</script>*/",
      version: 2,
    };
    const css = printerCalibrationCss(evilName);
    const commentLine = css.split("\n").find((l) => l.includes("printer calibration:")) || "";
    expect(css).not.toContain("<");
    expect(css).not.toContain(">");
    expect(css).not.toContain("</style>");
    expect(commentLine.match(/\*\//g)).toHaveLength(1);
    expect(commentLine).toContain("v2 */");
    expect(css).toContain("transform:");
    expect(() =>
      printerCalibrationCss({
        ...evilName,
        version: "</style><img src=x onerror=alert(1)>",
      })
    ).toThrow(/whole number/);
  });

  it("reads typed numbers, with a comma decimal too", () => {
    expect(readNumber("100.4")).toBe(100.4);
    expect(readNumber(" 99,5 ")).toBe(99.5);
    expect(Number.isNaN(readNumber("abc"))).toBe(true);
    expect(Number.isNaN(readNumber(""))).toBe(true);
  });
});

describe("correction from measurements", () => {
  it("gives scale = nominal / measured and shift = expected - measured from no correction", () => {
    const r = computePrinterCorrection({ rulerX: "101", rulerY: "99", edgeX: "11.5", edgeY: "9" });
    expect(r.ok).toBe(true);
    expect(r.correction.scaleX).toBeCloseTo(100 / 101, 5);
    expect(r.correction.scaleY).toBeCloseTo(100 / 99, 5);
    // shift scaled so the mark lands back on 10 mm: 10 - 11.5 * (100/101)
    expect(r.correction.offsetX).toBeCloseTo(10 - 11.5 * (100 / 101), 2);
    expect(r.correction.offsetY).toBeCloseTo(10 - 9 * (100 / 99), 2);
  });

  it("gives exactly expected - measured when the ruler is already true", () => {
    const r = computePrinterCorrection({ rulerX: 100, rulerY: 100, edgeX: 12, edgeY: 8.5 });
    expect(r.correction).toEqual({ scaleX: 1, scaleY: 1, offsetX: -2, offsetY: 1.5 });
  });

  it("lands the corrected print on the true positions (printer model check)", () => {
    // A printer that prints 1.5% big across, 0.8% small down, shifted 2.2 mm right and 1.1 mm up.
    const printer = (pt) => ({ x: 1.015 * pt.x + 2.2, y: 0.992 * pt.y - 1.1 });
    const printed = (profile, pt) => printer(applyProfileToPoint(profile, pt));
    const first = defaultPrinterProfile("a4");
    const measure = (profile) => ({
      rulerX: printed(profile, { x: 110, y: 0 }).x - printed(profile, { x: 10, y: 0 }).x,
      rulerY: printed(profile, { x: 0, y: 110 }).y - printed(profile, { x: 0, y: 10 }).y,
      edgeX: printed(profile, { x: 10, y: 10 }).x,
      edgeY: printed(profile, { x: 10, y: 10 }).y,
    });
    const r1 = computePrinterCorrection(measure(first), first);
    const p1 = applyCorrection(first, r1.correction, {}, NOW);
    const check = printed(p1, { x: 110, y: 110 });
    expect(Math.abs(check.x - 110)).toBeLessThan(0.05);
    expect(Math.abs(check.y - 110)).toBeLessThan(0.05);
    // measuring again through the saved profile changes nothing
    const r2 = computePrinterCorrection(measure(p1), p1);
    expect(r2.correction.scaleX).toBeCloseTo(p1.scaleX, 4);
    expect(r2.correction.offsetX).toBeCloseTo(p1.offsetX, 1);
    expect(p1.version).toBe(2);
    expect(p1.updatedAt).toBe(NOW.toISOString());
  });

  it("corrects from a profile that already has a scale and shift (second calibration)", () => {
    // The printer is 2% small across and 3% big down, and shifted. The saved profile already
    // corrects part of that, so the new measurements are taken through it.
    const printer = (pt) => ({ x: 0.98 * pt.x - 1.4, y: 1.03 * pt.y + 0.6 });
    const printed = (profile, pt) => printer(applyProfileToPoint(profile, pt));
    const current = {
      ...defaultPrinterProfile("a4"),
      scaleX: 1.012,
      scaleY: 0.995,
      offsetX: 0.8,
      offsetY: -0.3,
      version: 3,
    };
    const measure = (profile) => ({
      rulerX: printed(profile, { x: 110, y: 0 }).x - printed(profile, { x: 10, y: 0 }).x,
      rulerY: printed(profile, { x: 0, y: 110 }).y - printed(profile, { x: 0, y: 10 }).y,
      edgeX: printed(profile, { x: 10, y: 10 }).x,
      edgeY: printed(profile, { x: 10, y: 10 }).y,
    });
    const r = computePrinterCorrection(measure(current), current);
    expect(r.ok).toBe(true);
    const next = applyCorrection(current, r.correction, {}, NOW);
    const mark = printed(next, { x: 10, y: 10 });
    expect(Math.abs(mark.x - 10)).toBeLessThan(0.02);
    expect(Math.abs(mark.y - 10)).toBeLessThan(0.02);
    const ruler = printed(next, { x: 110, y: 0 }).x - printed(next, { x: 10, y: 0 }).x;
    expect(Math.abs(ruler - 100)).toBeLessThan(0.05);
    expect(next.version).toBe(4);
  });

  it("keeps the current shift when the edge measurements are blank", () => {
    const cur = { ...defaultPrinterProfile("a4"), offsetX: 1.2, offsetY: -0.4 };
    const r = computePrinterCorrection({ rulerX: 100, rulerY: 100, edgeX: "", edgeY: undefined }, cur);
    expect(r.correction.offsetX).toBe(1.2);
    expect(r.correction.offsetY).toBe(-0.4);
  });

  it("refuses driver scaling, wild shifts and words, in plain language", () => {
    const fit = computePrinterCorrection({ rulerX: 94, rulerY: 94 }); // "Fit to page" shrinks about 6%
    expect(fit.ok).toBe(true);
    const shrunk = computePrinterCorrection({ rulerX: 80, rulerY: 100 });
    expect(shrunk.ok).toBe(false);
    expect(shrunk.errors[0]).toContain("Fit to page");
    const far = computePrinterCorrection({ rulerX: 100, rulerY: 100, edgeX: 25 });
    expect(far.ok).toBe(false);
    expect(far.errors[0]).toContain("±10 mm");
    const words = computePrinterCorrection({ rulerX: "about a hundred", rulerY: 100 });
    expect(words.ok).toBe(false);
    expect(words.errors[0]).toContain("Type the measured length");
    expect(computePrinterCorrection({ rulerX: 0, rulerY: 100 }).ok).toBe(false);
    expect(computePrinterCorrection({ rulerX: 100, rulerY: 100, edgeX: "-3" }).ok).toBe(false);
  });

  it("warns on a large but allowed correction", () => {
    const r = computePrinterCorrection({ rulerX: 95, rulerY: 100 });
    expect(r.ok).toBe(true);
    expect(r.warnings.length).toBe(1);
  });

  it("uses the short roll rulers as the nominal length", () => {
    const r = computePrinterCorrection({
      rulerX: 40.4,
      rulerY: 10,
      nominalX: 40,
      nominalY: 10,
      edgeX: 4,
      edgeY: 4,
      expectedEdge: 4,
    });
    expect(r.correction.scaleX).toBeCloseTo(40 / 40.4, 5);
    expect(r.correction.offsetX).toBeCloseTo(4 - 4 * (40 / 40.4), 2);
  });

  it("reads the printable margins", () => {
    expect(readPrintableBounds({ top: "3", right: "", bottom: 5, left: "3.5" }).bounds).toEqual({
      top: 3,
      right: 0,
      bottom: 5,
      left: 3.5,
    });
    expect(readPrintableBounds({ top: "x" }).ok).toBe(false);
    expect(readPrintableBounds({ top: 30 }).ok).toBe(false);
  });

  it("refuses to save a correction that breaks the profile", () => {
    expect(() =>
      applyCorrection(defaultPrinterProfile("a4"), { scaleX: 2, scaleY: 1, offsetX: 0, offsetY: 0 })
    ).toThrow();
  });
});

describe("applying a profile", () => {
  const p = {
    ...defaultPrinterProfile("a4"),
    scaleX: 0.99,
    scaleY: 1.01,
    offsetX: -1.5,
    offsetY: 0.5,
  };

  it("transforms points and rectangles: scale about the top-left, then shift", () => {
    expect(applyProfileToPoint(p, { x: 100, y: 200 })).toEqual({
      x: 0.99 * 100 - 1.5,
      y: 1.01 * 200 + 0.5,
    });
    const r = applyProfileToRect(p, { x: 10, y: 20, w: 50, h: 25 });
    expect(r.x).toBeCloseTo(8.4, 9);
    expect(r.y).toBeCloseTo(20.7, 9);
    expect(r.w).toBeCloseTo(49.5, 9);
    expect(r.h).toBeCloseTo(25.25, 9);
    expect(applyProfileToPoint(null, { x: 3, y: 4 })).toEqual({ x: 3, y: 4 });
  });

  it("writes a CSS transform, empty for no correction", () => {
    expect(printerCssTransform(p)).toBe("translate(-1.5mm, 0.5mm) scale(0.99, 1.01)");
    expect(printerCssTransform(null)).toBe("");
    expect(printerCssTransform(defaultPrinterProfile("a4"))).toBe("");
    expect(() => printerCssTransform({ ...p, scaleX: 3 })).toThrow();
    expect(printerCalibrationCss(p)).toContain("transform-origin: 0 0");
  });

  it("resets to no correction as a new version, keeping the name and paper", () => {
    const r = resetPrinterProfile({ ...p, name: "Epson", version: 4 }, NOW);
    expect(r).toMatchObject({
      name: "Epson",
      kind: "a4",
      scaleX: 1,
      scaleY: 1,
      offsetX: 0,
      offsetY: 0,
      version: 5,
    });
    expect(isIdentityProfile(r)).toBe(true);
  });
});

describe("print document with calibration", () => {
  const args = {
    contentHtml: '<div class="page-sheet">x</div>',
    paperSize: "A4",
    paperDims: { w: 210, h: 297 },
    sheetMargin: 5,
    title: "T",
    suppressWindowPrint: true,
  };

  it("is byte-identical when no calibration is given (or none to apply)", () => {
    const plain = buildPrintDocumentHtml(args);
    expect(buildPrintDocumentHtml({ ...args, calibration: null })).toBe(plain);
    expect(buildPrintDocumentHtml({ ...args, calibration: undefined })).toBe(plain);
    expect(buildPrintDocumentHtml({ ...args, calibration: defaultPrinterProfile("a4") })).toBe(plain);
    expect(plain).not.toContain("printer calibration");
    const roll = {
      ...args,
      paperSize: "Roll",
      paperDims: { w: 51, h: 25 },
      rollTemplateIds: ["t2x"],
    };
    expect(buildPrintDocumentHtml({ ...roll, calibration: null })).toBe(buildPrintDocumentHtml(roll));
  });

  it("wraps sheets and roll labels in the transform when calibrated, for print only", () => {
    const p = { ...defaultPrinterProfile("a4"), scaleX: 0.995, offsetY: 1 };
    const html = buildPrintDocumentHtml({ ...args, calibration: p });
    expect(html).toContain("@media print");
    expect(html).toContain(
      ".page-sheet, .roll-label { transform-origin: 0 0; transform: translate(0mm, 1mm) scale(0.995, 1); }"
    );
    // the rest of the document is unchanged
    expect(html.replace(printerCalibrationCss(p), "")).toBe(buildPrintDocumentHtml(args));
  });
});

describe("calibration test sheet", () => {
  it("draws 100 mm rulers, edge marks, centre square and actual-size text in black only", () => {
    const html = buildCalibrationSheetHtml(null, { w: 210, h: 297 });
    expect(html).toContain("Print at 100% / Actual size, no scaling");
    expect(html).toContain('width="210mm" height="297mm" viewBox="0 0 210 297"');
    expect(html).toContain("@page { size: 210mm 297mm; margin: 0mm; }");
    expect(html).toContain('width="50" height="50"');
    // X ruler from 55 to 155 mm at y 45, Y ruler from 98.5 to 198.5 at x 30
    expect(html).toContain('<line x1="55" y1="45" x2="155" y2="45"');
    expect(html).toContain('<line x1="30" y1="98.5" x2="30" y2="198.5"');
    // corner cross 10 mm in from the top-left edges
    expect(html).toContain('<line x1="5" y1="10" x2="15" y2="10"');
    const colours = (html.match(/(stroke|fill)="(#[0-9A-Fa-f]{6})"/g) || []).map((s) => s.split('"')[1].toUpperCase());
    expect(colours.length).toBeGreaterThan(10);
    expect(colours.every((c) => c === "#000000")).toBe(true);
    expect(html).not.toContain("printer calibration:");
  });

  it("prints through the profile when one is given", () => {
    const p = { ...defaultPrinterProfile("a4"), name: "Epson L3210", version: 3, scaleX: 1.004 };
    const html = buildCalibrationSheetHtml(p, { w: 210, h: 297 });
    expect(html).toContain("scale(1.004, 1)");
    expect(html).toContain("Epson L3210 (version 3)");
  });

  it("makes a roll version sized to the chosen label", () => {
    const dims = getPaperDimensions("Roll", "t2x");
    const html = buildCalibrationSheetHtml(null, dims, { kind: "thermal" });
    expect(html).toContain("@page { size: 51mm 25mm; margin: 0mm; }");
    expect(calibrationSheetLayout(dims, "thermal")).toMatchObject({
      rulerX: 40,
      rulerY: 10,
      expectedEdge: 4,
    });
    expect(calibrationSheetLayout({ w: 32, h: 10 }, "thermal")).toMatchObject({
      rulerX: 20,
      rulerY: 0,
    });
    expect(calibrationSheetLayout({ w: 210, h: 297 }, "a4")).toMatchObject({
      rulerX: 100,
      rulerY: 100,
      expectedEdge: 10,
    });
  });
});

describe("saved profiles", () => {
  it("saves, loads and picks the active profile for each paper", async () => {
    const mem = memoryStore();
    const a4 = { ...defaultPrinterProfile("a4"), id: "p-a4", scaleX: 0.998 };
    const th = { ...defaultPrinterProfile("thermal"), id: "p-th" };
    let store = upsertPrinterProfile(null, a4);
    store = upsertPrinterProfile(store, th);
    await savePrinterProfiles(store, mem.save);
    expect(Object.keys(mem.data)).toEqual([STORE_KEYS.printerCalibration]);
    const loaded = await loadPrinterProfiles(mem.load);
    expect(activePrinterProfile(loaded, "A4").scaleX).toBe(0.998);
    expect(activePrinterProfile(loaded, "Roll").id).toBe("p-th");
    expect(activePrinterProfile(loaded, "Letter")).toBe(null);
  });

  it("drops broken saved profiles and empty stores safely", async () => {
    const mem = memoryStore();
    expect(await loadPrinterProfiles(mem.load)).toEqual({ schema: 1, active: {}, profiles: [] });
    const s = normalizePrinterStore({
      active: { a4: "bad" },
      profiles: [{ id: "bad", kind: "a4", scaleX: 9 }],
    });
    expect(s.profiles).toEqual([]);
    expect(s.active).toEqual({});
  });

  it("saves and loads the cutter profile under its own key", async () => {
    const mem = memoryStore();
    expect(await loadCutterProfile(mem.load)).toBe(null);
    await saveCutterProfile({ name: "Red 14 inch", scaleX: 1.002 }, mem.save);
    expect(Object.keys(mem.data)).toEqual([STORE_KEYS.cutterCalibration]);
    const p = await loadCutterProfile(mem.load);
    expect(p).toMatchObject({
      name: "Red 14 inch",
      scaleX: 1.002,
      unitsPerMm: 40,
      corner: "bottom-right",
      overcutMm: 1,
    });
    let refused = false;
    try {
      await saveCutterProfile({ scaleX: 2 }, mem.save);
    } catch (err) {
      refused = /scale/.test(err.message);
    }
    expect(refused).toBe(true);
  });
});

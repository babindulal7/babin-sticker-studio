import { describe, it, expect } from "vitest";
import {
  markCentres,
  toCutterUnits,
  labelCutPath,
  buildSheetHpgl,
  buildSheetCutSvg,
  buildAlignmentTestHpgl,
  originArms,
  labelRadiusMm,
  CUT_MARGIN_MM,
  cutterSpacing,
  cutterKeepClear,
} from "../src/utils/cutterUtils.js";

describe("cutterUtils", () => {
  it("measures from the origin mark, 40 units per mm, into the sheet", () => {
    const marks = markCentres(210, 297);
    const o = marks["bottom-right"];
    // 10 mm up the page is +X, 20 mm left is +Y
    expect(toCutterUnits({ x: o.x - 20, y: o.y - 10 }, o, "bottom-right")).toEqual({
      X: 400,
      Y: 800,
    });
    const tl = marks["top-left"];
    expect(toCutterUnits({ x: tl.x + 20, y: tl.y + 10 }, tl, "top-left")).toEqual({
      X: 400,
      Y: 800,
    });
  });

  it("puts every label corner at or past the origin for each corner setting", () => {
    const page = {
      items: [
        { x: CUT_MARGIN_MM, y: CUT_MARGIN_MM, w: 51, h: 25, templateId: "t2x", labelH: 25 },
        { x: 210 - CUT_MARGIN_MM - 51, y: 297 - 30, w: 51, h: 12, templateId: "t2x", labelH: 25 },
      ],
    };
    for (const corner of ["bottom-right", "bottom-left", "top-left", "top-right"]) {
      const hpgl = buildSheetHpgl(page, { pageW: 210, pageH: 297, corner });
      const nums = hpgl.match(/-?\d+/g).map(Number);
      expect(nums.every((n) => n >= 0)).toBe(true);
    }
  });

  it("matches the alignment test cuts to the printed X and Y arms", () => {
    for (const corner of ["bottom-right", "bottom-left", "top-left", "top-right"]) {
      const arms = originArms(210, 297, corner, 5);
      expect(toCutterUnits(arms.xEnd, arms.origin, corner)).toEqual({ X: 200, Y: 0 });
      expect(toCutterUnits(arms.yEnd, arms.origin, corner)).toEqual({ X: 0, Y: 200 });
    }
    expect(buildAlignmentTestHpgl()).toContain("PD200,0;");
    expect(buildAlignmentTestHpgl()).toContain("PD0,200;");
  });

  it("closes each label cut with a short overcut and keeps it on the label", () => {
    const p = { x: 20, y: 30, w: 51, h: 25 };
    const pts = labelCutPath(p, labelRadiusMm("t2x", 25), 1);
    const xs = pts.map((q) => q.x);
    const ys = pts.map((q) => q.y);
    expect(Math.min(...xs) >= 20 - 1e-9 && Math.max(...xs) <= 71 + 1e-9).toBe(true);
    expect(Math.min(...ys) >= 30 - 1e-9 && Math.max(...ys) <= 55 + 1e-9).toBe(true);
    expect(pts[0]).toEqual({ x: 45.5, y: 30 });
    expect(pts[pts.length - 1]).toEqual({ x: 46.5, y: 30 });
  });

  it("writes a valid HP-GL file and an SVG at true page size", () => {
    const page = { items: [{ x: 20, y: 30, w: 98, h: 15, templateId: "tc", labelH: 15 }] };
    const hpgl = buildSheetHpgl(page, { pageW: 210, pageH: 297, corner: "bottom-right" });
    expect(hpgl.startsWith("IN;")).toBe(true);
    expect(hpgl.trim().endsWith("PU0,0;")).toBe(true);
    const svg = buildSheetCutSvg(page, { pageW: 210, pageH: 297 });
    expect(svg).toContain('width="210mm" height="297mm"');
    expect(svg).toContain('id="cut-lines"');
  });
});

describe("cutter spacing from Settings", () => {
  it("uses 1 mm bleed and 2 mm gap by default", () => {
    expect(cutterSpacing({})).toEqual({ bleed: 1, gap: 2, margin: CUT_MARGIN_MM });
  });

  it("keeps the gap at least two bleeds and moves labels in for a wider bleed", () => {
    expect(cutterSpacing({ cutterBleedMm: 1.5, cutterGapMm: 1 })).toEqual({
      bleed: 1.5,
      gap: 3,
      margin: CUT_MARGIN_MM + 0.5,
    });
  });

  it("clamps values out of range and ignores blanks", () => {
    expect(cutterSpacing({ cutterBleedMm: "9", cutterGapMm: "" })).toEqual({
      bleed: 2,
      gap: 4,
      margin: CUT_MARGIN_MM + 1,
    });
    expect(cutterSpacing({ cutterBleedMm: "-1", cutterGapMm: "50" }).gap).toBe(10);
  });

  it("grows the corner zones by the extra bleed", () => {
    const [corner] = cutterKeepClear(210, 297, 2);
    const [base] = cutterKeepClear(210, 297);
    expect(corner.w).toBe(base.w + 1);
  });
});

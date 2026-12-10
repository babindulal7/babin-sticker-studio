import { describe, it, expect } from "vitest";
import {
  DEFAULT_CUTTER_PROFILE,
  resolveCutterProfile,
  resetCutterProfile,
  validateCutterProfile,
  computeCutterCorrection,
  checkSquareness,
  checkCutBounds,
  buildSheetHpgl,
  buildMeasureTestHpgl,
  makeCutJobId,
  cutFileName,
} from "../src/utils/cutterUtils.js";

// The cutter wizard's maths, checked against a simulated cutter: the cutter's real scale and origin
// shift are made up here, and each measurement is what that cutter would physically produce.

describe("cutter profile", () => {
  it("is the fixed behaviour the app always had: 40 units per mm, no correction", () => {
    expect(DEFAULT_CUTTER_PROFILE.unitsPerMm).toBe(40);
    expect(DEFAULT_CUTTER_PROFILE.scaleX).toBe(1);
    expect(DEFAULT_CUTTER_PROFILE.offsetY).toBe(0);
    expect(validateCutterProfile(DEFAULT_CUTTER_PROFILE)).toEqual([]);
  });

  it("refuses units, scales and shifts out of range, in plain words", () => {
    expect(validateCutterProfile({ ...DEFAULT_CUTTER_PROFILE, unitsPerMm: 10 }).length).toBe(1);
    expect(validateCutterProfile({ ...DEFAULT_CUTTER_PROFILE, scaleX: 1.2 })[0]).toMatch(/scale/);
    expect(validateCutterProfile({ ...DEFAULT_CUTTER_PROFILE, offsetY: 12 })[0]).toMatch(/shift/);
    expect(() => resolveCutterProfile({ scaleY: 0.5 })).toThrow();
  });

  it("resetting keeps the name, units and corner, and clears the correction", () => {
    const p = {
      ...DEFAULT_CUTTER_PROFILE,
      name: "Red 14 inch",
      scaleX: 1.01,
      offsetX: 0.4,
      corner: "top-left",
      version: 2,
    };
    const r = resetCutterProfile(p, new Date("2026-12-09T00:00:00Z"));
    expect(r).toMatchObject({
      name: "Red 14 inch",
      scaleX: 1,
      offsetX: 0,
      corner: "top-left",
      version: 3,
    });
  });
});

describe("cutter correction from measurements", () => {
  it("gives scale = nominal / measured from no correction", () => {
    const r = computeCutterCorrection({ lineX: 101, lineY: 99 });
    expect(r.ok).toBe(true);
    expect(r.profile.scaleX).toBeCloseTo(100 / 101, 4);
    expect(r.profile.scaleY).toBeCloseTo(100 / 99, 4);
  });

  it("converges on a simulated cutter that cuts 1.5% short, in two rounds", () => {
    const cutterScale = 0.985; // physical length = scale x 100 x cutterScale
    const measured = (p) => 100 * p.scaleX * cutterScale;
    const first = computeCutterCorrection({ lineX: measured(resolveCutterProfile(null)), lineY: 100 }, null);
    expect(first.ok).toBe(true);
    expect(Math.abs(measured(first.profile) - 100)).toBeLessThan(0.01);
    // a second round, starting from the saved scale, changes nothing further
    const second = computeCutterCorrection({ lineX: measured(first.profile), lineY: 100 }, first.profile);
    expect(second.profile.scaleX).toBeCloseTo(first.profile.scaleX, 4);
    expect(second.profile.version).toBe(first.profile.version + 1);
  });

  it("moves the origin by the measured error of the alignment corner", () => {
    // The cutter's own origin sits 0.7 mm right and 0.4 mm up of where the software assumes.
    const shift = { x: 0.7, y: -0.4 };
    const cur = resolveCutterProfile({ offsetX: 0.5, offsetY: -0.25 });
    const error = { x: cur.offsetX + shift.x, y: cur.offsetY + shift.y };
    const r = computeCutterCorrection({ originErrorX: error.x, originErrorY: error.y }, cur);
    expect(r.ok).toBe(true);
    expect(r.profile.offsetX).toBeCloseTo(-shift.x, 2);
    expect(r.profile.offsetY).toBeCloseTo(-shift.y, 2);
  });

  it("keeps the current values when the boxes are left blank", () => {
    const cur = resolveCutterProfile({ scaleX: 1.02, offsetX: 1.5 });
    const r = computeCutterCorrection({ lineX: "", lineY: "", originErrorX: "", originErrorY: "" }, cur);
    expect(r.profile).toMatchObject({ scaleX: 1.02, offsetX: 1.5 });
  });

  it("refuses a scale outside the allowed range, with what to check", () => {
    const r = computeCutterCorrection({ lineX: 80, lineY: 100 });
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toMatch(/outside/);
    expect(r.profile).toBe(null);
  });

  it("refuses words and zero lengths", () => {
    expect(computeCutterCorrection({ lineX: "long", lineY: 100 }).ok).toBe(false);
    expect(computeCutterCorrection({ lineX: 0, lineY: 100 }).ok).toBe(false);
  });
});

describe("squareness check", () => {
  it("passes two lines that meet square", () => {
    const r = checkSquareness(100, 100, 141.42);
    expect(r.warning).toBe(null);
    expect(Math.abs(r.deviationMmPer100)).toBeLessThan(0.5);
  });

  it("warns about a skewed pair of lines, without correcting it", () => {
    const r = checkSquareness(100, 100, 142.5);
    expect(r.deviationMmPer100).toBeLessThan(-1);
    expect(r.warning).toMatch(/does not correct skew/);
  });

  it("refuses lengths that cannot form a triangle", () => {
    expect(checkSquareness(100, 100, 300).error).toBeTruthy();
    expect(checkSquareness(0, 100, 100).error).toBeTruthy();
  });
});

describe("cut bounds", () => {
  const page = (...items) => ({ items: items.map((it) => ({ labelH: it.h, ...it })) });

  it("accepts labels well clear of the page edges and the registration marks", () => {
    const r = checkCutBounds(page({ x: 30, y: 30, w: 51, h: 25, templateId: "t2x" }), {
      pageW: 210,
      pageH: 297,
    });
    expect(r.ok).toBe(true);
  });

  it("refuses a cut that lands on a registration mark", () => {
    const r = checkCutBounds(page({ x: 12, y: 12, w: 51, h: 25, templateId: "t2x" }), {
      pageW: 210,
      pageH: 297,
    });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/registration mark/);
  });

  it("refuses a cut that runs off the page", () => {
    const r = checkCutBounds(page({ x: -3, y: 120, w: 51, h: 25, templateId: "t2x" }), {
      pageW: 210,
      pageH: 297,
    });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/off the page/);
  });

  it("refuses a label past the origin mark, since the cut would move behind the origin", () => {
    const r = checkCutBounds(page({ x: 180, y: 120, w: 51, h: 25, templateId: "t2x" }), {
      pageW: 210,
      pageH: 297,
    });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/behind the origin/);
  });
});

describe("cut file output", () => {
  const sheet = {
    items: [
      { x: 30, y: 30, w: 51, h: 25, templateId: "t2x", labelH: 25 },
      { x: 100, y: 150, w: 38, h: 19, templateId: "t2", labelH: 19 },
    ],
  };
  const opts = { pageW: 210, pageH: 297, corner: "bottom-right" };

  it("writes the same HP-GL for no profile and for the default profile", () => {
    expect(buildSheetHpgl(sheet, opts)).toBe(buildSheetHpgl(sheet, { ...opts, profile: DEFAULT_CUTTER_PROFILE }));
  });

  it("changes the HP-GL when a scale correction is saved", () => {
    const scaled = buildSheetHpgl(sheet, {
      ...opts,
      profile: { ...DEFAULT_CUTTER_PROFILE, scaleX: 1.02 },
    });
    expect(scaled).not.toBe(buildSheetHpgl(sheet, opts));
    expect(scaled.startsWith("IN;")).toBe(true);
  });

  it("measure test draws two plain lines of 100 mm in cutter units", () => {
    expect(buildMeasureTestHpgl(null)).toBe(
      ["IN;", "PA;", "PU0,0;", "PD4000,0;", "PU0,0;", "PD0,4000;", "PU0,0;"].join("\n") + "\n"
    );
  });

  it("names a job's cut files from the job and page id, the same for .plt and .svg", () => {
    expect(cutFileName("J-20261209-093012-ab12", "J-20261209-093012-ab12-p1", "plt")).toBe(
      "babin-cut-J-20261209-093012-ab12-p1.plt"
    );
    expect(cutFileName("J-20261209-093012-ab12", "p2", "SVG")).toBe("babin-cut-J-20261209-093012-ab12-p2.svg");
    expect(() => cutFileName("", "")).toThrow();
  });

  it("makes job ids in the planner's format", () => {
    expect(makeCutJobId(new Date(2026, 11, 9, 9, 30, 12), () => 0.5)).toMatch(/^J-20261209-093012-[0-9a-z]{4}$/);
  });
});

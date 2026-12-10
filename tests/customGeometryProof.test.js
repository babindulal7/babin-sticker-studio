import { describe, it, expect } from "vitest";
import { customTemplateId, parseCustomTemplate } from "../src/utils/customTemplate.js";
import { TEMPLATES, layoutTemplate } from "../src/config/tokens.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { cutterSpacing, labelRadiusMm } from "../src/utils/cutterUtils.js";
import { getPaperDimensions, rollPageRules } from "../src/utils/printUtils.js";
import { planSheets, expectedCutPath, cutFilesFor, bundleGeometryHash } from "../src/utils/jobBundle.js";
const custom = customTemplateId({ shape: "rounded", w: 55.5, h: 26, radius: 1.5 });
const line = (sku, templateId) => ({
  item: { id: sku, sku, name: "Synthetic", category: "Camera" },
  templateId,
  qty: 1,
  options: { theme: "light", codeType: "qr" },
});
const now = new Date("2026-12-09T10:00:00Z");
describe("custom geometry proof", () => {
  it("encodes exact dimensions without changing presets", () => {
    expect(parseCustomTemplate(custom)).toMatchObject({ w: 55.5, h: 26, radius: 1.5 });
    expect(TEMPLATES[custom]).toBeUndefined();
    expect(layoutTemplate(custom).id).toBe(custom);
  });
  it("refuses unsupported dimensions, cable flags, rounding and malformed identifiers", () => {
    for (const size of [
      { shape: "rect", w: 55.55, h: 26 },
      { shape: "cable", w: 98, h: 25 },
      { shape: "rounded", w: 55, h: 26, radius: 4 },
    ])
      expect(() => customTemplateId(size)).toThrow();
    expect(parseCustomTemplate("custom-rect-0555-260-0")).toBeNull();
  });
  it("blocks custom geometry on every ordinary production plan", () => {
    expect(planJob([line("A", custom)], { now }).ok).toBe(false);
    expect(planJob([line("A", "custom-rect-bad")], { now, customGeometryProof: true }).ok).toBe(false);
  });
  it("nests mixed exact sizes on A4 using shared planner and checks cut paths", () => {
    const plan = planJob([line("CUSTOM", custom), line("STANDARD", "t2x")], {
      now,
      customGeometryProof: true,
      cutter: cutterSpacing({}),
    });
    expect(plan.ok).toBe(true);
    expect(plan.previewOnly).toBe(true);
    expect(plan.counts.placed).toBe(2);
    const pl = plan.manifest.pages.flatMap((p) => p.placements).find((p) => p.templateId === custom);
    expect([pl.w, pl.h].sort((a, b) => a - b)).toEqual([26, 55.5]);
    expect(labelRadiusMm(custom, 26)).toBe(1.5);
    expect(expectedCutPath(pl, 0).length).toBeGreaterThan(5);
    expect(cutFilesFor(plan).every((p) => p.bounds.ok)).toBe(true);
  });
  it("uses exact named thermal page size and manifest geometry", () => {
    const plan = planJob([line("CUSTOM", custom)], {
      now,
      customGeometryProof: true,
      paperSize: "Roll",
    });
    expect(plan.ok).toBe(true);
    expect(planSheets(plan)[0]).toMatchObject({ widthMm: 55.5, heightMm: 26 });
    expect(getPaperDimensions("Roll", custom)).toMatchObject({ w: 55.5, h: 26 });
    expect(rollPageRules([custom])).toContain("size: 55.5mm 26mm");
    expect(bundleGeometryHash(plan)).toMatch(/^[0-9a-f]{64}$/);
  });
  it("blocks a QR too dense for custom geometry", () => {
    const plan = planJob([line("A".repeat(118), customTemplateId({ shape: "rect", w: 45, h: 25 }))], {
      now,
      customGeometryProof: true,
      paperSize: "Roll",
    });
    expect(plan.ok).toBe(false);
  });
});

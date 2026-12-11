import { describe, it, expect } from "vitest";
import { getPaperDimensions, buildPrintDocumentHtml } from "../src/utils/printUtils.js";
import { planJob } from "../src/utils/jobPlanner.js";
import {
  defaultPrinterProfile,
  activePrinterProfile,
  upsertPrinterProfile,
  normalizePrinterStore,
  kindForPaperSize,
} from "../src/utils/calibration.js";
import { buildCalibrationSheetHtml } from "../src/utils/calibrationSheet.js";
import { activeMediaFor, normalizeMediaStore, slotFor } from "../src/utils/mediaProfiles.js";
import { TEMPLATES } from "../src/config/tokens.js";
const item = { id: "a3-local", name: "Camera", sku: "A3-01", category: "Camera" };
const queue = [{ item, templateId: "t3", qty: 20, copies: true }];
describe("A3 sheet geometry", () => {
  it("uses exact sheet geometry and existing label dimensions", () => {
    expect(getPaperDimensions("A3")).toMatchObject({ w: 297, h: 420 });
    const media = activeMediaFor(normalizeMediaStore(null), slotFor("A3"));
    const plan = planJob(queue, { paperSize: "A3", media, sheetMargin: 8, sheetGap: 6 });
    expect(plan.ok).toBe(true);
    expect(plan.pageW).toBe(297);
    expect(plan.pageH).toBe(420);
    expect(plan.labels).toHaveLength(20);
    for (const page of plan.pages)
      for (const placed of page.items) {
        expect([placed.w, placed.h].sort((a, b) => a - b)).toEqual([TEMPLATES.t3.h, TEMPLATES.t3.w]);
        expect(placed.x + placed.w).toBeLessThanOrEqual(289.001);
        expect(placed.y + placed.h).toBeLessThanOrEqual(412.001);
      }
    expect(buildPrintDocumentHtml({ paperSize: "A3", paperDims: getPaperDimensions("A3") })).toContain(
      "size: 297mm 420mm"
    );
  });
  it("isolates stock and corrections and rejects mismatched paper", () => {
    const store = normalizeMediaStore(null);
    const a4 = activeMediaFor(store, slotFor("A4"));
    expect(planJob(queue, { paperSize: "A3", media: a4 }).ok).toBe(false);
    expect(planJob(queue, { paperSize: "invalid" }).ok).toBe(false);
    expect(kindForPaperSize("A3")).toBe("a3");
    const p = defaultPrinterProfile("a3", { id: "a3", scaleX: 0.999 });
    const saved = upsertPrinterProfile(null, p);
    expect(activePrinterProfile(saved, "A3")).toMatchObject({ pageW: 297, pageH: 420, scaleX: 0.999 });
    expect(activePrinterProfile(saved, "A4")).toBeNull();
    expect(normalizePrinterStore({ ...saved, active: { a4: "a3" } }).active.a4).toBeUndefined();
    expect(buildCalibrationSheetHtml(p, getPaperDimensions("A3"), { kind: "a3" })).toContain("size: 297mm 420mm");
  });
  it("keeps vinyl separate and uses larger cutter sheet geometry", () => {
    const media = activeMediaFor(normalizeMediaStore(null), slotFor("A3", true));
    expect(media).toMatchObject({ paper: "A3", family: "vinyl" });
    const plan = planJob(queue, { paperSize: "A3", media, cutter: { margin: 10, gap: 4, bleed: 1 } });
    expect(plan.ok).toBe(true);
    expect(plan.pageW).toBe(297);
    expect(plan.pageH).toBe(420);
  });
});

// Free Designs go through the same cut files, queue list and history as library stickers.
import { describe, expect, it } from "vitest";
import { createBlankDesign, createLayer, inspectFreeDesignPreflight } from "../src/utils/freeDesignDoc.js";
import {
  createFreeDesignQueueEntry,
  freeDesignCutRadiusMm,
  freeDesignTemplateId,
  parseFreeDesignTemplateId,
} from "../src/utils/freeDesignPrintAdapter.js";
import { labelRadiusMm } from "../src/utils/cutterUtils.js";
import { expectedCutPath } from "../src/utils/jobBundle.js";
import { sortQueueEntries } from "../src/utils/queueSort.js";
import { layoutTemplate } from "../src/config/tokens.js";

describe("Free Design cut corners", () => {
  it("puts the design's own corner radius in its size id and the cutter follows it", () => {
    const doc = createBlankDesign({ widthMm: 50, heightMm: 30, shape: "rounded", cornerRadiusMm: 4 });
    const entry = createFreeDesignQueueEntry(doc);
    expect(entry.templateId).toBe("free-500x300r40");
    expect(labelRadiusMm(entry.templateId, 30)).toBe(4);
    expect(layoutTemplate(entry.templateId)).toMatchObject({ w: 50, h: 30 });
  });

  it("cuts square corners for a rectangle and a circle for a round sticker", () => {
    const rect = createBlankDesign({ widthMm: 40, heightMm: 20, shape: "rect" });
    expect(labelRadiusMm(createFreeDesignQueueEntry(rect).templateId, 20)).toBe(0);
    const circle = createBlankDesign({ widthMm: 30, heightMm: 30, shape: "ellipse" });
    expect(labelRadiusMm(createFreeDesignQueueEntry(circle).templateId, 30)).toBe(15);
  });

  it("keeps the usual radius for a size id queued before the radius was added", () => {
    expect(parseFreeDesignTemplateId("free-400x400")).not.toHaveProperty("radius");
    expect(labelRadiusMm("free-400x400", 40)).toBe(2);
  });

  it("never asks the cutter for corners wider than half the sticker", () => {
    expect(freeDesignTemplateId(20, 10, 9)).toBe("free-200x100r50");
    expect(freeDesignCutRadiusMm({ shape: "rounded", widthMm: 20, heightMm: 10, cornerRadiusMm: 9 })).toBe(5);
  });

  it("checks a Free Design label's cut path in a job bundle instead of refusing its size", () => {
    const placement = { sku: "FD-1", templateId: "free-500x300r40", x: 10, y: 10, w: 50, h: 30 };
    const path = expectedCutPath(placement, 0);
    expect(path.length).toBeGreaterThan(4);
    expect(Math.min(...path.map((p) => p.x))).toBeCloseTo(10, 5);
    expect(Math.max(...path.map((p) => p.x))).toBeCloseTo(60, 5);
    expect(() => expectedCutPath({ sku: "X", templateId: "nope-1", x: 0, y: 0, w: 1, h: 1 })).toThrow();
  });

  it("warns when the drawn outline is not what the cutter cuts", () => {
    const oval = createBlankDesign({ widthMm: 50, heightMm: 30, shape: "ellipse" });
    expect(inspectFreeDesignPreflight(oval).map((w) => w.code)).toContain("CUT_SHAPE_APPROX");
    const circle = createBlankDesign({ widthMm: 30, heightMm: 30, shape: "ellipse" });
    expect(inspectFreeDesignPreflight(circle).map((w) => w.code)).not.toContain("CUT_SHAPE_APPROX");
    const withCutLine = { ...circle, layers: [createLayer("path", { isCutContour: true })] };
    expect(inspectFreeDesignPreflight(withCutLine).map((w) => w.code)).toContain("CUT_LAYERS_NOT_CUT");
  });
});

describe("Free Design labels in the queue list", () => {
  it("sorts and names a Free Design by its own size, not the 50×25 fallback", () => {
    const small = createFreeDesignQueueEntry(createBlankDesign({ name: "Small", widthMm: 20, heightMm: 20 }));
    const big = createFreeDesignQueueEntry(createBlankDesign({ name: "Big", widthMm: 90, heightMm: 60 }));
    const rows = sortQueueEntries([big, small], { key: "size", dir: "asc" });
    expect(rows.map((r) => r.entry.item.name)).toEqual(["Small", "Big"]);
    expect(layoutTemplate(big.templateId).size).toBe("90×60 mm");
  });

  it("gives each batch row its own label id", () => {
    const doc = createBlankDesign({ name: "Kit" });
    const a = createFreeDesignQueueEntry(doc, { variables: { sku: "A-1" }, rowNumber: 2 });
    const b = createFreeDesignQueueEntry(doc, { variables: { sku: "A-2" }, rowNumber: 3 });
    expect(a.item.id).not.toBe(b.item.id);
    expect(createFreeDesignQueueEntry(doc).item.id).toBe(`free:${doc.id}:1`);
  });
});

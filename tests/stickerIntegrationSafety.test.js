import { describe, expect, it } from "vitest";
import { planJob } from "../src/utils/jobPlanner.js";
import { cutterSpacing } from "../src/utils/cutterUtils.js";
import { checkJobIdentities } from "../src/utils/assetIdentity.js";

const line = (sku, templateId) => ({
  item: { id: sku, sku, name: "Synthetic", category: "Camera" },
  templateId,
  qty: 1,
  options: { theme: "light", codeType: "qr" },
});

describe("integrated shape and identity safety", () => {
  it("plans the exact standard shape dimensions on A4 without a cutter", () => {
    const plan = planJob([line("SQUARE", "tsq"), line("ROUND", "tcr"), line("OVAL", "tov")], {
      paperSize: "A4",
    });
    expect(plan.ok).toBe(true);
    const sizes = Object.fromEntries(
      plan.manifest.pages.flatMap((page) =>
        page.placements.map((p) => [p.templateId, [p.w, p.h].sort((a, b) => a - b)])
      )
    );
    expect(sizes).toEqual({ tsq: [40, 40], tcr: [30, 30], tov: [25, 51] });
  });

  it("refuses unverified round and oval cutter paths", () => {
    for (const id of ["tcr", "tov"]) {
      const plan = planJob([line("SYNTHETIC", id)], { cutter: cutterSpacing({}) });
      expect(plan.ok).toBe(false);
      expect(plan.errors.join(" ")).toContain("cutter paths are not verified");
    }
  });

  it("warns about a manual code matching another queued equipment label", () => {
    const labels = [
      { sku: "GEAR-09", item: { name: "Equipment" }, templateId: "t3", entryIndex: 0 },
      { sku: "GEAR-09", item: { manual: true }, templateId: "t3", entryIndex: 1 },
    ];
    expect(checkJobIdentities(labels).errors).toEqual([]);
    expect(checkJobIdentities(labels).warnings.join(" ")).toContain("manual label code");
  });

  it("still treats repeated ordinary equipment labels as warnings", () => {
    const labels = [
      { sku: "GEAR-09", item: { name: "Equipment" }, templateId: "t3", entryIndex: 0 },
      { sku: "GEAR-09", item: { name: "Equipment" }, templateId: "t3", entryIndex: 1 },
    ];
    const result = checkJobIdentities(labels);
    expect(result.errors).toEqual([]);
    expect(result.warnings.length).toBeGreaterThan(0);
  });
});

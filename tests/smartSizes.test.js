import { describe, it, expect } from "vitest";
import { smartSizeChoices, smartSizePlan, smartReviewKey, appendReviewedSmartQueue } from "../src/utils/smartSizes.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { labelKeysOfPlan } from "../src/utils/jobHistory.js";
const item = { id: "local-a", sku: "CAM-A-01", name: "Camera", category: "Camera" };
const req = { item, base: "t4", quantity: 21, options: { theme: "light", codeType: "qr" } };
describe("optional smart-size planning", () => {
  it("uses exact current presets and preserves total, including boundaries", () => {
    expect(smartSizePlan(req).map((r) => [r.templateId, r.qty, r.w, r.h])).toEqual([
      ["t4", 7, 100, 45],
      ["t3", 7, 70, 30],
      ["t2m", 7, 62, 29],
    ]);
    for (const quantity of [1, 7, 8, 14, 15, 22, 500])
      expect(smartSizePlan({ ...req, quantity }).reduce((n, r) => n + r.qty, 0)).toBe(quantity);
  });
  it("never increases either dimension or substitutes specialized labels", () => {
    for (const base of ["t4", "t3", "t2m", "t2x", "t2", "t1l"]) {
      const rows = smartSizePlan({ ...req, base });
      for (let i = 1; i < rows.length; i++) {
        expect(rows[i].w).toBeLessThanOrEqual(rows[i - 1].w);
        expect(rows[i].h).toBeLessThanOrEqual(rows[i - 1].h);
      }
    }
    expect(smartSizeChoices("tc")).toEqual([]);
    expect(() => smartSizePlan({ ...req, base: "t1" })).toThrow();
  });
  it("rejects OS units, numbering, multi-mode, invalid totals", () => {
    for (const patch of [
      { item: { ...item, osUnitId: "u" } },
      { numbered: true },
      { multiple: true },
      { quantity: 501 },
      { quantity: 0 },
      { quantity: 1.5 },
    ])
      expect(() => smartSizePlan({ ...req, ...patch })).toThrow();
  });
  it("requires fresh review of quantity, artwork and selected asset; preserves keys and idempotence", () => {
    const key = smartReviewKey(req, smartSizePlan(req));
    const result = appendReviewedSmartQueue([], req, key, [item]);
    expect(result.added).toBe(21);
    const plan = planJob(result.queue, { items: [item] });
    expect(plan.ok).toBe(true);
    expect(plan.labels.every((l) => l.sku === item.sku)).toBe(true);
    expect(new Set(labelKeysOfPlan(plan).keys).size).toBe(21);
    expect(appendReviewedSmartQueue(result.queue, req, key, [item]).added).toBe(0);
    expect(() => appendReviewedSmartQueue([], { ...req, quantity: 22 }, key, [item])).toThrow();
    expect(() => appendReviewedSmartQueue([], { ...req, options: { theme: "dark" } }, key, [item])).toThrow();
  });
  it("handles small totals as ordinary same-SKU copies with no extra stickers", () => {
    const small = { ...req, quantity: 3 };
    const result = appendReviewedSmartQueue([], small, smartReviewKey(small, smartSizePlan(small)), [item]);
    expect(result.queue).toHaveLength(1);
    expect(result.queue[0].qty).toBe(3);
    expect(result.queue[0].copies).toBe(true);
  });
});

import { describe, it, expect } from "vitest";
import { previewOsFile, appendOsLabels, validateOsQueue, MAX_FILE_BYTES } from "../src/utils/osUnitImport.js";
const row = (n, patch = {}) => ({
  unit_id: "u" + n,
  product_id: "p1",
  asset_code: "EQ000001",
  asset_tag: "EQ000001-" + n,
  name: "Synthetic camera",
  category: "Camera",
  status: "In Stock",
  ...patch,
});
const preview = (units) => {
  const text = JSON.stringify({ schema: "babin.unit-labels.v1", units });
  return previewOsFile(text, new TextEncoder().encode(text).length);
};
const append = (queue, rows) => appendOsLabels(queue, preview(rows).labels, () => "t3");
describe("Rental OS physical unit handoff", () => {
  it("preserves nonconsecutive tags and disables sequencing", () => {
    const q = append([], [row("01"), row("09")]).queue;
    expect(q.map((x) => x.item.sku)).toEqual(["EQ000001-01", "EQ000001-09"]);
    expect(q.every((x) => x.qty === 1 && !x.sequenceConfig.enabled)).toBe(true);
  });
  it("skips retired rows", () =>
    expect(preview([row("01", { status: "Retired" }), row("02")]).labels.map((x) => x.osUnitId)).toEqual(["u02"]));
  it("treats an empty retirement date as not retired", () => {
    const out = preview([
      row("01", { retired_at: "" }),
      row("02", { retiredAtAd: "" }),
      row("03", { retired_at: null }),
    ]);
    expect(out.skipped).toBe(0);
    expect(out.labels.map((x) => x.osUnitId)).toEqual(["u01", "u02", "u03"]);
  });
  it("still skips a unit that has a retirement date", () =>
    expect(preview([row("01", { retired_at: "2026-11-30" }), row("02")]).skipped).toBe(1));
  it("does not rescan the whole queue for each imported label", () => {
    let reads = 0;
    const queue = Array.from({ length: 2000 }, (_, i) => ({
      get item() {
        reads++;
        return { sku: "BULK-" + i, name: "Bulk " + i };
      },
      qty: 1,
      templateId: "t3",
    }));
    const labels = preview(Array.from({ length: 200 }, (_, i) => row(String(i).padStart(3, "0")))).labels;
    reads = 0;
    const out = appendOsLabels(queue, labels, () => "t3");
    expect(out.added).toBe(200);
    expect(out.queue).toHaveLength(2200);
    expect(reads).toBeLessThan(25000);
  });
  it("rejects duplicate case insensitive tags", () =>
    expect(() => preview([row("01"), row("02", { asset_tag: "eq000001-01" })])).toThrow());
  it("rejects a product code masquerading as unit", () =>
    expect(() => preview([row("01", { asset_tag: "EQ000001" })])).toThrow());
  it("rejects product-only export", () =>
    expect(() => previewOsFile('{"schema":"babin.unit-labels.v1","products":[]}', 50)).toThrow());
  it("rejects oversized file", () => expect(() => previewOsFile("{}", MAX_FILE_BYTES + 1)).toThrow());
  it("does not add duplicate copies on reimport", () => {
    const q = append([], [row("01")]).queue;
    const r = append(q, [row("01")]);
    expect(r.added).toBe(0);
    expect(r.alreadyQueued).toBe(1);
    expect(r.queue).toEqual(q);
  });
  it("rejects legacy tag collision atomically", () => {
    const q = [{ item: { sku: "EQ000001-09" }, qty: 1 }];
    expect(() => append(q, [row("01"), row("09")])).toThrow();
    expect(q).toHaveLength(1);
  });
  it("rejects a changed identity", () => {
    const q = append([], [row("01")]).queue;
    expect(() => append(q, [row("01", { asset_tag: "OTHER" })])).toThrow();
  });
  it("rejects changed quantity or sequence", () => {
    const [q] = append([], [row("01")]).queue;
    expect(() => validateOsQueue([{ ...q, qty: 2 }])).toThrow();
    expect(() => validateOsQueue([{ ...q, sequenceConfig: { enabled: true } }])).toThrow();
  });
  it("detects collision with expanded legacy sequence", () => {
    const q = append([], [row("01")]).queue;
    expect(() => validateOsQueue(q, [...q, { item: { sku: "EQ000001-01" } }])).toThrow();
  });
  it("rejects altered printed tag", () => {
    const [q] = append([], [row("01")]).queue;
    expect(() => validateOsQueue([{ ...q, item: { ...q.item, sku: "WRONG" } }])).toThrow();
  });
});

import { planJob } from "../src/utils/jobPlanner.js";
import { reprintEntriesFor } from "../src/utils/jobHistory.js";

describe("OS unit identity in the shared job planner", () => {
  it("preserves the actual asset tag for print and cut geometry", () => {
    const queue = append([], [row("01"), row("09")]).queue;
    const plan = planJob(queue);
    expect(plan.ok).toBe(true);
    expect(plan.labels.map((x) => x.sku)).toEqual(["EQ000001-01", "EQ000001-09"]);
    expect(plan.counts.placed).toBe(2);
  });
  it("blocks an OS quantity override even when marked as copies", () => {
    const [entry] = append([], [row("01")]).queue;
    expect(planJob([{ ...entry, qty: 2, copies: true }]).ok).toBe(false);
  });
  it("blocks partially removed OS identity metadata", () => {
    const [entry] = append([], [row("01")]).queue;
    const item = { ...entry.item };
    delete item.osUnitId;
    expect(planJob([{ ...entry, item }]).ok).toBe(false);
  });
  it("blocks case-insensitive duplicates even across batches", () => {
    const [entry] = append([], [row("01")]).queue;
    const legacy = {
      item: { sku: "eq000001-01", name: "Legacy" },
      qty: 1,
      templateId: "tp",
      copies: true,
    };
    for (const batch of [0, 1]) {
      expect(planJob([entry, legacy], { maxLabels: 1, batch }).ok).toBe(false);
    }
  });
  it("blocks generated asset tag collisions in a later batch", () => {
    const [entry] = append([], [row("02")]).queue;
    const legacy = {
      item: { sku: "EQ000001", name: "Legacy" },
      qty: 2,
      templateId: "t3",
      sequenceConfig: { enabled: true, prefix: "EQ000001-", pad: 2, start: 1 },
    };
    expect(planJob([entry, legacy], { maxLabels: 1, batch: 0 }).ok).toBe(false);
  });
  it("permits unrelated labels in a later batch", () => {
    const [entry] = append([], [row("01")]).queue;
    const legacy = { item: { sku: "OTHER", name: "Legacy" }, qty: 1, templateId: "t3" };
    expect(planJob([entry, legacy], { maxLabels: 1, batch: 1 }).ok).toBe(true);
  });
  it("blocks restored OS copy offsets and forced numbered labels before printing", () => {
    const [entry] = append([], [row("01")]).queue;
    for (const patch of [{ copyOffset: 1 }, { copyOffset: "0" }, { copyOffset: -1 }, { numberedOverride: true }]) {
      expect(() => validateOsQueue([{ ...entry, ...patch }])).toThrow(/Conflicting OS label identity/);
      expect(planJob([{ ...entry, ...patch }]).ok).toBe(false);
    }
    expect(planJob([{ ...entry, copyOffset: 0, numberedOverride: false }]).ok).toBe(true);
  });
  it("preserves a single imported tag and copy number in history reprints", () => {
    const queue = append([], [row("01")]).queue;
    const picked = reprintEntriesFor(queue, ["EQ000001-01#1"]);
    expect(picked.ok).toBe(true);
    const plan = planJob(picked.entries);
    expect(plan.ok).toBe(true);
    expect(plan.labels[0]).toMatchObject({ sku: "EQ000001-01", copyIndex: 0 });
  });
});

describe("OS tag history and product identity review findings", () => {
  it("accepts a 118-character asset tag unchanged", () => {
    const tag = "A".repeat(118);
    expect(preview([row("01", { asset_tag: tag })]).labels[0].sku).toBe(tag);
  });
  it("rejects a 119-character tag rather than truncating it", () => {
    expect(() => preview([row("01", { asset_tag: "A".repeat(119) })])).toThrow(/history limit/);
  });
  it("refuses a restored queue with an oversized OS tag", () => {
    const [entry] = append([], [row("01")]).queue;
    const tag = "A".repeat(119);
    expect(() => validateOsQueue([{ ...entry, item: { ...entry.item, sku: tag, osAssetTag: tag } }])).toThrow();
  });
  it("rejects cross-product collisions case-insensitively in either row order", () => {
    const first = row("01");
    const second = row("02", {
      product_id: "p2",
      asset_code: "eq000001-01",
      asset_tag: "OTHER-02",
    });
    expect(() => preview([first, second])).toThrow(/matches a product code/);
    expect(() => preview([second, first])).toThrow(/matches a product code/);
  });
  it("also rejects collisions against retired product codes", () => {
    expect(() =>
      preview([
        row("01"),
        row("02", {
          status: "Retired",
          product_id: "p2",
          asset_code: "EQ000001-01",
          asset_tag: "OTHER-02",
        }),
      ])
    ).toThrow();
  });
  it("rejects cross-file product collisions without modifying the original queue", () => {
    const queue = append([], [row("01")]).queue;
    const other = row("02", { product_id: "p2", asset_code: "eq000001-01", asset_tag: "OTHER-02" });
    expect(() => append(queue, [other])).toThrow();
    expect(queue).toHaveLength(1);
  });
});

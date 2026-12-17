import { describe, it, expect } from "vitest";
import {
  appendLibraryBatch,
  editCustomPreferredSize,
  preferredSizes,
  togglePreferredSize,
  rowQueueRequest,
} from "../src/utils/libraryBatch.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { labelKeysOfPlan } from "../src/utils/jobHistory.js";
const a = { id: "a", sku: "CAM-01", name: "Camera", category: "Camera", quantity: 3 },
  b = { id: "b", sku: "LNS-01", name: "Lens", category: "Lens" };
const request = (item) => ({ item, sizes: ["t3", "t2x"], quantities: { t3: 2, t2x: 1 } });
describe("library size batch", () => {
  it("queues multiple assets with independent per-size quantities and stable keys", () => {
    const q = appendLibraryBatch([], [request(a), request(b)], {}, [a, b]);
    expect(q.added).toBe(6);
    const p = planJob(q.queue, { items: [a, b] });
    expect(p.ok).toBe(true);
    expect(labelKeysOfPlan(p).keys).toHaveLength(6);
    expect(appendLibraryBatch(q.queue, [request(a), request(b)], {}, [a, b]).added).toBe(0);
  });
  it("keeps changed multi-size quantities printable with a warning and distinct occurrence keys", () => {
    const initial = appendLibraryBatch([], [request(a)], {}, [a, b]).queue;
    const before = JSON.stringify(initial);
    const result = appendLibraryBatch(initial, [request(b), { ...request(a), quantities: { t3: 3, t2x: 1 } }], {}, [
      a,
      b,
    ]);
    expect(result.added).toBe(6);
    const plan = planJob(result.queue, { items: [a, b] });
    expect(plan.ok).toBe(true);
    expect(plan.warnings.join(" ")).toMatch(/already queued|occurrence/i);
    const keys = labelKeysOfPlan(plan).keys;
    expect(keys).toHaveLength(9);
    expect(new Set(keys).size).toBe(9);
    expect(JSON.stringify(initial)).toBe(before);
  });
  it("rejects invalid quantities atomically and preserves the original queue", () => {
    const initial = appendLibraryBatch([], [request(a)], {}, [a, b]).queue;
    const before = JSON.stringify(initial);
    expect(() =>
      appendLibraryBatch(initial, [request(b), { ...request(a), quantities: { t3: 501, t2x: 1 } }], {}, [a, b])
    ).toThrow(/1–500/);
    expect(JSON.stringify(initial)).toBe(before);
  });
  it("keeps numbered inventory quantity distinct from same-SKU copies", () => {
    const q = appendLibraryBatch([], [{ item: a, sizes: ["t3"], mode: "inventory" }], {}, [a]);
    expect(q.added).toBe(3);
    expect(planJob(q.queue, { items: [a] }).labels.map((l) => l.sku)).toEqual(["CAM-01", "CAM-02", "CAM-03"]);
    expect(() => appendLibraryBatch([], [{ ...request(a), mode: "inventory" }])).toThrow();
  });
  it("allows repeated same-SKU entries with different sizes or settings with a warning", () => {
    const first = appendLibraryBatch([], [{ item: a, sizes: ["t3"], quantities: { t3: 1 } }], { theme: "light" }, [a]);
    const second = appendLibraryBatch(
      first.queue,
      [{ item: a, sizes: ["t2x"], quantities: { t2x: 2 } }],
      { theme: "dark" },
      [a]
    );
    expect(second.added).toBe(2);
    expect(second.queue).toHaveLength(2);
    expect(second.warnings.join(" ")).toMatch(/already has another queued line/i);
  });

  it("skips a line that is already queued with the same settings", () => {
    const first = appendLibraryBatch([], [{ item: a, sizes: ["t3"], quantities: { t3: 1 } }], { theme: "light" }, [a]);
    const again = appendLibraryBatch(
      first.queue,
      [{ item: a, sizes: ["t3"], quantities: { t3: 1 } }],
      { theme: "light" },
      [a]
    );
    expect(again.added).toBe(0);
    expect(again.queue).toHaveLength(1);
    expect(again.warnings.join(" ")).toMatch(/already queued with these settings/i);
  });

  it("warns about two items with one SKU queued in one batch, the second finding the first in this call", () => {
    const batch = appendLibraryBatch(
      [],
      [
        { item: a, sizes: ["t3"], quantities: { t3: 1 } },
        { item: { ...a, id: a.id + "-b" }, sizes: ["t2x"], quantities: { t2x: 1 } },
      ],
      { theme: "light" },
      [a]
    );
    expect(batch.queue.map((line) => line.item.id)).toEqual([a.id, a.id + "-b"]);
    expect(batch.warnings.join(" ")).toMatch(/already has another queued line/i);
  });

  it("warns about a single-size line whose SKU a multi-size request queued earlier in the same batch", () => {
    // The multi-size lines must be in the SKU index too, or this warning is lost.
    const multi = { item: a, sizes: ["t3", "t2x"], quantities: { t3: 1, t2x: 1 } };
    const single = { item: { ...a, id: a.id + "-b" }, sizes: ["t3"], quantities: { t3: 1 } };
    const batch = appendLibraryBatch([], [multi, single], { theme: "light" }, [a]);
    expect(batch.queue).toHaveLength(3);
    expect(batch.warnings.join(" ")).toMatch(/already has another queued line/i);
  });

  it("keeps OS units out of local bulk, validates saved choices", () => {
    expect(() => appendLibraryBatch([], [request({ ...a, osUnitId: "os" })])).toThrow();
    expect(preferredSizes({ ...a, preferredStickerSizes: ["t3", "t3", "bogus", "t2x"] })).toEqual(["t3", "t2x"]);
  });
});

describe("row size chips", () => {
  it("adds and removes sizes, starting from the suggested size", () => {
    const suggested = preferredSizes(b)[0];
    const two = togglePreferredSize(b, "t3");
    expect(two).toEqual([suggested, "t3"]);
    expect(togglePreferredSize({ ...b, preferredStickerSizes: two }, suggested)).toEqual(["t3"]);
  });
  it("never removes the last size, and refuses unknown sizes and OS units", () => {
    expect(togglePreferredSize({ ...a, preferredStickerSizes: ["t3"] }, "t3")).toEqual(["t3"]);
    expect(() => togglePreferredSize(a, "bogus")).toThrow();
    expect(() => togglePreferredSize({ ...a, osUnitId: "os" }, "t3")).toThrow();
  });
  it("queues one label per unit in every saved size, once", () => {
    const item = { ...a, preferredStickerSizes: ["t3", "t2x"] };
    expect(rowQueueRequest(item)).toMatchObject({ sizes: ["t3", "t2x"], mode: "inventory-copies" });
    const q = appendLibraryBatch([], [rowQueueRequest(item)], {}, [item]);
    expect(q.added).toBe(6);
    expect(appendLibraryBatch(q.queue, [rowQueueRequest(item)], {}, [item]).added).toBe(0);
  });
});

describe("custom row previews", () => {
  const size = "custom-rect-700-300-0";
  const replacement = "custom-rect-800-400-0";
  it("adds, edits and removes custom sizes without changing the original row", () => {
    const row = { ...a, preferredStickerSizes: ["t3"] };
    const added = editCustomPreferredSize(row, null, size);
    expect(added).toEqual(["t3", size]);
    const edited = editCustomPreferredSize({ ...row, preferredStickerSizes: added }, size, replacement);
    expect(edited).toEqual(["t3", replacement]);
    expect(editCustomPreferredSize({ ...row, preferredStickerSizes: edited }, replacement, null)).toEqual(["t3"]);
    expect(row.preferredStickerSizes).toEqual(["t3"]);
  });
  it("refuses duplicates, invalid geometry, removing the last size and authoritative OS units", () => {
    const row = { ...a, preferredStickerSizes: [size] };
    expect(() => editCustomPreferredSize(row, null, size)).toThrow(/already/);
    expect(() => editCustomPreferredSize(row, size, null)).toThrow(/at least one/);
    expect(() => editCustomPreferredSize(row, null, "custom-invalid")).toThrow();
    expect(() => editCustomPreferredSize({ ...row, osUnitId: "os" }, null, replacement)).toThrow(/authoritative/);
  });
});

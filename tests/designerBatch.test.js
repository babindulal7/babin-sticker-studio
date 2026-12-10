import { describe, it, expect } from "vitest";
import { batchFromSelection, batchKey } from "../src/utils/designerBatch.js";

const library = [
  { id: "a", sku: "CAM-A", name: "Camera A" },
  { id: "b", sku: "LNS-B", name: "Lens B" },
  { id: "c", sku: "LGT-C", name: "Light C" },
  { sku: "CBL-D", name: "Cable D" },
];

describe("batchKey", () => {
  it("uses the id when there is one, otherwise the SKU", () => {
    expect(batchKey({ id: "a", sku: "CAM-A" })).toBe("a");
    expect(batchKey({ sku: "CBL-D" })).toBe("CBL-D");
  });
});

describe("batchFromSelection", () => {
  it("returns every selected item, in Library order, not selection order", () => {
    const batch = batchFromSelection(library, new Set(["c", "a", "CBL-D"]));
    expect(batch.map((item) => item.name)).toEqual(["Camera A", "Light C", "Cable D"]);
  });

  it("returns nothing when nothing is selected", () => {
    expect(batchFromSelection(library, new Set())).toEqual([]);
  });

  it("includes each selected item exactly once, even when a key repeats in the Library", () => {
    const withDuplicate = [...library, { id: "a", sku: "CAM-A", name: "Camera A again" }];
    const batch = batchFromSelection(withDuplicate, new Set(["a", "b"]));
    expect(batch.map((item) => item.name)).toEqual(["Camera A", "Lens B"]);
  });

  it("ignores selected keys that are not in the Library", () => {
    const batch = batchFromSelection(library, new Set(["b", "missing"]));
    expect(batch.map((item) => item.name)).toEqual(["Lens B"]);
  });

  it("keeps every selected item even when the Library is larger than the selection", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ id: `id-${i}`, sku: `SKU-${i}`, name: `Item ${i}` }));
    const selected = new Set(many.filter((_, i) => i % 3 === 0).map((item) => item.id));
    expect(batchFromSelection(many, selected)).toHaveLength(selected.size);
  });
});

import { describe, it, expect } from "vitest";
import {
  appendLibraryBatch,
  libraryCategories,
  normalizeBatchPreference,
  quickEditMetadata,
} from "../src/utils/libraryBatch.js";
import { planJob } from "../src/utils/jobPlanner.js";
const a = { id: "a", sku: "CAM-01", name: "Camera", category: "Camera", quantity: 3 },
  b = { id: "b", sku: "LNS-01", name: "Lens", category: "Lens", quantity: 2 };
describe("library workflow preferences", () => {
  it("adds imported categories without duplicating case variants", () => {
    const c = libraryCategories([
      a,
      { category: "camera" },
      { category: "Cinema Accessories" },
      { category: "cinema accessories" },
      { category: "All" },
    ]);
    expect(c.filter((x) => x.toLowerCase() === "camera")).toHaveLength(1);
    expect(c.filter((x) => x.toLowerCase() === "cinema accessories")).toHaveLength(1);
    expect(c.filter((x) => x === "All")).toHaveLength(1);
  });
  it("validates remembered choices and does not invent sizes", () => {
    expect(
      normalizeBatchPreference({ sizes: ["t3", "bad", "t2x", "t3"], mode: "copies", quantities: { t3: 2 } })
    ).toEqual({ sizes: ["t3", "t2x"], mode: "copies", quantities: { t3: 2, t2x: 1 } });
    expect(normalizeBatchPreference({ sizes: ["t3", "t2x"], mode: "inventory" })).toBeNull();
    expect(normalizeBatchPreference({ sizes: ["t3"], quantities: { t3: 501 } })).toBeNull();
  });
  it("uses each asset's own inventory count as copies of every size without numbering", () => {
    const result = appendLibraryBatch(
      [],
      [a, b].map((item) => ({ item, sizes: ["t3", "t2x"], mode: "inventory-copies" })),
      {},
      [a, b]
    );
    expect(result.added).toBe(10);
    const plan = planJob(result.queue, { items: [a, b] });
    expect(plan.ok).toBe(true);
    expect(plan.labels.filter((x) => x.sku === a.sku)).toHaveLength(6);
    expect(plan.labels.filter((x) => x.sku === b.sku)).toHaveLength(4);
  });
  it("metadata-only quick edits preserve identity and history and reject OS edits", () => {
    const prior = { ...a, isPrinted: true };
    expect(
      quickEditMetadata(prior, {
        name: "New name",
        category: "Cinema",
        quantity: 4,
        sku: "BAD",
        id: "BAD",
        isPrinted: false,
      })
    ).toEqual({ ...prior, name: "New name", category: "Cinema", quantity: 4 });
    expect(() => quickEditMetadata(prior, { name: "", category: "Cinema", quantity: 4 })).toThrow();
    expect(() =>
      quickEditMetadata({ ...prior, osUnitId: "unit" }, { name: "New name", category: "Cinema", quantity: 4 })
    ).toThrow();
  });
});

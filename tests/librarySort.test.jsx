// Sorting the Library list by a column heading.

import { describe, it, expect } from "vitest";
import { sortItems } from "../src/components/library/LibraryView.jsx";

const items = [
  { id: "a", sku: "LNS-SIG-2470", name: "Sigma", category: "Lens", quantity: 1, isPrinted: true },
  { id: "b", sku: "CAM-FX3-10", name: "Camera B", category: "Camera", quantity: 3, isPrinted: false },
  { id: "c", sku: "CAM-FX3-2", name: "Camera A", category: "Camera", quantity: 2, needsReprint: true },
  { id: "d", sku: "LGT-APU-MC8", name: "Aputure", category: "Lighting", quantity: 1, isPrinted: false },
];

const ids = (list) => list.map((item) => item.id);

describe("sortItems", () => {
  it("keeps the order when no column is chosen", () => {
    expect(sortItems(items, { key: null, dir: "asc" })).toBe(items);
  });

  it("sorts SKUs naturally, so 2 comes before 10", () => {
    expect(ids(sortItems(items, { key: "sku", dir: "asc" }))).toEqual(["c", "b", "d", "a"]);
  });

  it("reverses the order for descending", () => {
    expect(ids(sortItems(items, { key: "name", dir: "asc" }))).toEqual(["d", "c", "b", "a"]);
    expect(ids(sortItems(items, { key: "name", dir: "desc" }))).toEqual(["a", "b", "c", "d"]);
  });

  it("sorts quantity as a number, not as text", () => {
    expect(ids(sortItems(items, { key: "qty", dir: "asc" }))).toEqual(["a", "d", "c", "b"]);
  });

  it("sorts status: not printed, printed, then needs reprint", () => {
    expect(ids(sortItems(items, { key: "status", dir: "asc" }))).toEqual(["b", "d", "a", "c"]);
  });

  it("keeps the original order for equal values, in both directions", () => {
    expect(ids(sortItems(items, { key: "category", dir: "asc" }))).toEqual(["b", "c", "a", "d"]);
    expect(ids(sortItems(items, { key: "category", dir: "desc" }))).toEqual(["d", "a", "b", "c"]);
  });

  it("does not change the list it is given", () => {
    const copy = [...items];
    sortItems(items, { key: "sku", dir: "desc" });
    expect(items).toEqual(copy);
  });
});

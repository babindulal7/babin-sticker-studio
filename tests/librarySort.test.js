// The Library's Sort by order. Pure logic, so these run without a DOM.
import { describe, expect, it } from "vitest";
import { LIBRARY_SORTS, LIBRARY_SORT_IDS, sortLibraryItems } from "../src/utils/librarySort.js";

// Synthetic fixtures only.
const ITEMS = [
  { id: "a", name: "Zoom lens", sku: "TEST-LENS-10", category: "Lens", quantity: 1 },
  { id: "b", name: "Camera body", sku: "TEST-CAM-02", category: "Camera", quantity: 3 },
  { id: "c", name: "Camera 2", sku: "TEST-CAM-10", category: "Camera", quantity: 2 },
  { id: "d", name: "Cable", sku: "TEST-CAB-01", category: "Accessories", quantity: 3 },
];

const ids = (items) => items.map((item) => item.id);

describe("sortLibraryItems", () => {
  it("keeps the library order for 'library' and for an unknown id", () => {
    expect(ids(sortLibraryItems(ITEMS, "library"))).toEqual(["a", "b", "c", "d"]);
    expect(ids(sortLibraryItems(ITEMS))).toEqual(["a", "b", "c", "d"]);
    expect(ids(sortLibraryItems(ITEMS, "not-a-sort"))).toEqual(["a", "b", "c", "d"]);
  });

  it("returns a new array and never reorders the input", () => {
    const copy = [...ITEMS];
    const sorted = sortLibraryItems(ITEMS, "name-asc");
    expect(sorted).not.toBe(ITEMS);
    expect(ITEMS).toEqual(copy);
  });

  it("sorts by name both ways, ignoring case", () => {
    expect(ids(sortLibraryItems(ITEMS, "name-asc"))).toEqual(["d", "c", "b", "a"]);
    expect(ids(sortLibraryItems(ITEMS, "name-desc"))).toEqual(["a", "b", "c", "d"]);
  });

  it("sorts by SKU in natural order, so 02 comes before 10", () => {
    expect(ids(sortLibraryItems(ITEMS, "sku-asc"))).toEqual(["d", "b", "c", "a"]);
  });

  it("sorts by category, then by name inside each category", () => {
    expect(ids(sortLibraryItems(ITEMS, "category-asc"))).toEqual(["d", "c", "b", "a"]);
  });

  it("sorts by units, most or fewest first, and keeps the library order between equal units", () => {
    expect(ids(sortLibraryItems(ITEMS, "units-desc"))).toEqual(["b", "d", "c", "a"]);
    expect(ids(sortLibraryItems(ITEMS, "units-asc"))).toEqual(["a", "c", "b", "d"]);
  });

  it("counts a missing quantity as zero", () => {
    const items = [{ id: "x", quantity: 2 }, { id: "y" }, { id: "z", quantity: 1 }];
    expect(ids(sortLibraryItems(items, "units-asc"))).toEqual(["y", "z", "x"]);
  });

  it("lists every sort once, with 'library' first", () => {
    expect(LIBRARY_SORT_IDS[0]).toBe("library");
    expect(new Set(LIBRARY_SORT_IDS).size).toBe(LIBRARY_SORTS.length);
    expect(LIBRARY_SORTS.every((sort) => typeof sort.label === "string" && sort.label.length > 0)).toBe(true);
  });
});

describe("Library sort text order", () => {
  it("treats letter case as the same text when sorting names, so an upper and lower case name keep their order", () => {
    const items = [
      { id: "lower", name: "apple", sku: "A", category: "Lens", quantity: 1 },
      { id: "upper", name: "Apple", sku: "B", category: "Lens", quantity: 1 },
    ];
    expect(sortLibraryItems(items, "name-asc").map((i) => i.id)).toEqual(["lower", "upper"]);
    expect(sortLibraryItems([...items].reverse(), "name-asc").map((i) => i.id)).toEqual(["upper", "lower"]);
  });

  it("sorts numbers inside names by their value, so 2 comes before 10", () => {
    const items = [
      { id: "ten", name: "Light 10", sku: "L-10", category: "Lighting", quantity: 1 },
      { id: "two", name: "Light 2", sku: "L-2", category: "Lighting", quantity: 1 },
    ];
    expect(sortLibraryItems(items, "name-asc").map((i) => i.id)).toEqual(["two", "ten"]);
  });
});

// The rows the import adds: the first selected valid row for each SKU. The preview's counts, filters and Confirm button use the
// same rows, so they must match what mergeImportedItems adds.
import { describe, it, expect } from "vitest";
import { mergeImportedItems, rowsToImport } from "../src/utils/importUtils.js";

describe("the rows the import adds", () => {
  it("takes the first selected row for each SKU, ignoring case and spaces at the ends", () => {
    const rows = [
      { sku: "a-1 ", name: "First", _changeType: "new", _selected: true },
      { sku: "A-1", name: "Second", _changeType: "new", _selected: true, _isSubsequentDuplicate: true },
      { sku: "B-2", name: "Third", _changeType: "new", _selected: true },
    ];
    expect(rowsToImport(rows).map((r) => r.name)).toEqual(["First", "Third"]);
  });

  it("skips unselected rows, invalid rows and rows with no SKU", () => {
    const rows = [
      { sku: "C-3", name: "Off", _changeType: "new", _selected: false },
      { sku: "D-4", name: "Bad", _changeType: "invalid", _selected: true },
      { sku: "", name: "No SKU", _changeType: "new", _selected: true },
      { sku: "E-5", name: "On", _changeType: "new", _selected: true },
    ];
    expect(rowsToImport(rows).map((r) => r.name)).toEqual(["On"]);
  });

  it("takes the later row when the first one is unselected", () => {
    const rows = [
      { sku: "F-6", name: "Unticked", _changeType: "new", _selected: false },
      { sku: "F-6", name: "Ticked", _changeType: "new", _selected: true, _isSubsequentDuplicate: true },
    ];
    expect(rowsToImport(rows).map((r) => r.name)).toEqual(["Ticked"]);
  });

  it("gives no rows for an empty preview", () => {
    expect(rowsToImport([])).toEqual([]);
    expect(rowsToImport()).toEqual([]);
  });

  it("adds exactly the rows the merge adds", () => {
    const rows = [
      { sku: "G-7", name: "One", category: "Lens", _changeType: "new", _selected: true, _rowNum: 2 },
      { sku: "g-7", name: "Two", category: "Lens", _changeType: "new", _selected: true, _rowNum: 3 },
      { sku: "H-8", name: "Three", category: "Cable", _changeType: "new", _selected: true, _rowNum: 4 },
      { sku: "I-9", name: "Off", category: "Cable", _changeType: "new", _selected: false, _rowNum: 5 },
    ];
    const merged = mergeImportedItems({ existingItems: [], preparedRows: rows });
    expect(merged.map((item) => item.name)).toEqual(rowsToImport(rows).map((r) => r.name));
  });
});

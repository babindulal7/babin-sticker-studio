// The filters and the search of the import preview: which rows each one lists, in what order, and how many. The rows the
// import adds are passed in, as the preview computes them with rowsToImport.
import { describe, it, expect } from "vitest";
import {
  PREVIEW_FILTERS,
  countPreviewFilters,
  previewRowMatches,
  previewRowMatchesSearch,
  visiblePreviewRows,
} from "../src/utils/previewFilter.js";
import { rowsToImport } from "../src/utils/importUtils.js";

const rows = [
  // The first row of a duplicate SKU is flagged as a duplicate too, as the import analysis flags both rows.
  { sku: "A-1", name: "Alpha", _changeType: "new", _selected: true, _isDuplicateInFile: true },
  { sku: "B-2", name: "Beta", _changeType: "update", _selected: false },
  { sku: "C-3", name: "Gamma", _changeType: "invalid", _selected: false, _error: "Missing SKU" },
  {
    sku: "A-1",
    name: "Alpha copy",
    _changeType: "new",
    _selected: false,
    _isDuplicateInFile: true,
    _isSubsequentDuplicate: true,
  },
  { sku: "E-5", name: "Epsilon", _changeType: "unchanged", _selected: true, _isDuplicateInFile: true },
  // Selected, but a later row with the same SKU is the one the import keeps, so this one does not import.
  {
    sku: "E-5",
    name: "Epsilon copy",
    _changeType: "new",
    _selected: true,
    _isDuplicateInFile: true,
    _isSubsequentDuplicate: true,
  },
];
const importable = new Set(rowsToImport(rows));

const indexesOf = (list) => list.map(({ index }) => index);

describe("import preview filters", () => {
  it("offers the five filters, starting with every row", () => {
    expect(PREVIEW_FILTERS.map(({ id }) => id)).toEqual(["all", "import", "skip", "invalid", "duplicate"]);
    expect(indexesOf(visiblePreviewRows(rows, "all", "", importable))).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("counts the rows each filter lists", () => {
    expect(countPreviewFilters(rows, importable)).toEqual({
      all: 6,
      import: 2,
      skip: 3,
      invalid: 1,
      duplicate: 4,
    });
    expect(countPreviewFilters([], importable)).toEqual({ all: 0, import: 0, skip: 0, invalid: 0, duplicate: 0 });
  });

  it("Will import lists only the rows the import adds, one per SKU", () => {
    expect(indexesOf(visiblePreviewRows(rows, "import", "", importable))).toEqual([0, 4]);
  });

  it("Will not import lists the valid rows the import leaves out, unselected or superseded", () => {
    expect(indexesOf(visiblePreviewRows(rows, "skip", "", importable))).toEqual([1, 3, 5]);
  });

  it("Invalid lists the rows that cannot import", () => {
    expect(indexesOf(visiblePreviewRows(rows, "invalid", "", importable))).toEqual([2]);
  });

  it("Duplicate SKUs in file lists every row that shares its SKU, the first one too", () => {
    expect(indexesOf(visiblePreviewRows(rows, "duplicate", "", importable))).toEqual([0, 3, 4, 5]);
  });

  it("lists every row for an unknown filter", () => {
    expect(previewRowMatches(rows[2], "no-such-filter", importable)).toBe(true);
  });

  it("gives no rows for an empty preview", () => {
    expect(visiblePreviewRows([], "import", "", importable)).toEqual([]);
  });
});

describe("import preview search", () => {
  it("looks in the SKU and the item name, without case, and ignores spaces at the ends", () => {
    expect(indexesOf(visiblePreviewRows(rows, "all", "  gamma ", importable))).toEqual([2]);
    expect(indexesOf(visiblePreviewRows(rows, "all", "e-5", importable))).toEqual([4, 5]);
    expect(indexesOf(visiblePreviewRows(rows, "all", "ALPHA", importable))).toEqual([0, 3]);
  });

  it("lists every row for an empty search", () => {
    expect(previewRowMatchesSearch(rows[0], "")).toBe(true);
    expect(previewRowMatchesSearch(rows[0], "   ")).toBe(true);
  });

  it("combines with the filter", () => {
    expect(indexesOf(visiblePreviewRows(rows, "duplicate", "copy", importable))).toEqual([3, 5]);
    expect(visiblePreviewRows(rows, "invalid", "alpha", importable)).toEqual([]);
  });

  it("keeps each row's index in the whole preview, so a change lands on the right row", () => {
    const [found] = visiblePreviewRows(rows, "all", "epsilon copy", importable);
    expect(found.index).toBe(5);
    expect(found.row).toBe(rows[5]);
  });
});

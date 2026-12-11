// Filters the rows of an import preview, so the operator can find the rows that need a decision: by whether the import will
// add each row, and by the SKU or the item name. A filter only changes which rows are listed. It does not change what
// imports. The rows the import adds come from rowsToImport in importUtils.js, passed in as `importable`.

export const PREVIEW_FILTERS = [
  { id: "all", label: "All rows" },
  { id: "import", label: "Will import" },
  { id: "skip", label: "Will not import" },
  { id: "invalid", label: "Invalid" },
  { id: "duplicate", label: "Duplicate SKUs in file" },
];

/**
 * Whether a preview row is listed under a filter. `importable` is the set of rows the import adds. An unknown filter lists
 * every row.
 */
export function previewRowMatches(row, filter = "all", importable = new Set()) {
  const invalid = row?._changeType === "invalid";
  switch (filter) {
    case "import":
      return importable.has(row);
    case "skip":
      return !invalid && !importable.has(row);
    case "invalid":
      return invalid;
    case "duplicate":
      return Boolean(row._isDuplicateInFile);
    default:
      return true;
  }
}

/** Whether a preview row matches the search text, which is looked for in the SKU and the item name, not case-sensitive. */
export function previewRowMatchesSearch(row, search = "") {
  const query = String(search).trim().toLowerCase();
  if (!query) return true;
  return `${row?.sku ?? ""} ${row?.name ?? ""}`.toLowerCase().includes(query);
}

/** The rows that pass the filter and the search, in order, each with its index in the whole preview. */
export function visiblePreviewRows(rows = [], filter = "all", search = "", importable = new Set()) {
  return rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => previewRowMatches(row, filter, importable) && previewRowMatchesSearch(row, search));
}

/** How many rows each filter lists, keyed by the filter's id, for the filter's labels. */
export function countPreviewFilters(rows = [], importable = new Set()) {
  return Object.fromEntries(
    PREVIEW_FILTERS.map(({ id }) => [id, rows.filter((row) => previewRowMatches(row, id, importable)).length])
  );
}

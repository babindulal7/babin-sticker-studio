// The Library list can be shown in a chosen order. Sorting only changes the order of the rows on screen; the saved
// items keep the order they were added in, and "Library order" is the unsorted view.

export const LIBRARY_SORTS = Object.freeze([
  { id: "library", label: "Library order" },
  { id: "name-asc", label: "Name A–Z" },
  { id: "name-desc", label: "Name Z–A" },
  { id: "sku-asc", label: "SKU A–Z" },
  { id: "category-asc", label: "Category A–Z" },
  { id: "units-desc", label: "Units, most first" },
  { id: "units-asc", label: "Units, fewest first" },
]);

export const LIBRARY_SORT_IDS = LIBRARY_SORTS.map((sort) => sort.id);

const textOf = (value) => String(value ?? "").trim();
// One collator for the whole list. localeCompare with options builds a new collator on every call, which made
// sorting a 5,000-item library slow. A shared collator gives the same order.
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const compareText = (a, b) => collator.compare(textOf(a), textOf(b));
const unitsOf = (item) => Number(item?.quantity) || 0;

// Each sort is a comparison on two items; ties keep the order they already had.
const COMPARE = {
  "name-asc": (a, b) => compareText(a.name, b.name),
  "name-desc": (a, b) => compareText(b.name, a.name),
  "sku-asc": (a, b) => compareText(a.sku, b.sku),
  "category-asc": (a, b) => compareText(a.category, b.category) || compareText(a.name, b.name),
  "units-desc": (a, b) => unitsOf(b) - unitsOf(a),
  "units-asc": (a, b) => unitsOf(a) - unitsOf(b),
};

/**
 * The items in the chosen order, as a new array. An unknown id, or "library", keeps the order given.
 * @param {Array<object>} items
 * @param {string} [sortId] one of LIBRARY_SORT_IDS
 */
export function sortLibraryItems(items, sortId = "library") {
  const compare = COMPARE[sortId];
  if (!compare) return [...items];
  return items
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => compare(a.item, b.item) || a.idx - b.idx)
    .map(({ item }) => item);
}

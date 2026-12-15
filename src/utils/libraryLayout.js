// Library layout is a local display preference, separate from equipment and print data.
export const LIBRARY_LAYOUT_KEY = "bsa.ui.library.layout.v1";

export const LIBRARY_COLUMNS = {
  SKU: { initial: 145, min: 100, max: 420 },
  Item: { initial: 250, min: 190, max: 640 },
  Category: { initial: 150, min: 120, max: 360 },
  Units: { initial: 84, min: 84, max: 160 },
  Sizes: { initial: 320, min: 240, max: 800 },
  Status: { initial: 140, min: 120, max: 320 },
  Actions: { initial: 240, min: 240, max: 480 },
};

export function clampLibraryWidth(column, width) {
  const spec = LIBRARY_COLUMNS[column];
  if (!spec) return undefined;
  if (typeof width !== "number" || !Number.isFinite(width)) return spec.initial;
  return Math.max(spec.min, Math.min(spec.max, Math.round(width)));
}

export const OPTIONAL_LIBRARY_COLUMNS = ["Category", "Units"];

export function normalizeLibraryLayout(value) {
  return {
    density: ["compact", "standard", "comfortable"].includes(value?.density) ? value.density : "standard",
    hidden: OPTIONAL_LIBRARY_COLUMNS.filter((key) => Array.isArray(value?.hidden) && value.hidden.includes(key)),
    widths: Object.fromEntries(
      Object.keys(LIBRARY_COLUMNS).map((key) => [key, clampLibraryWidth(key, value?.widths?.[key])])
    ),
  };
}

export function readLibraryLayout() {
  try {
    return normalizeLibraryLayout(JSON.parse(window.localStorage.getItem(LIBRARY_LAYOUT_KEY)));
  } catch {
    return normalizeLibraryLayout(null);
  }
}

export function writeLibraryLayout(value) {
  try {
    window.localStorage.setItem(LIBRARY_LAYOUT_KEY, JSON.stringify(normalizeLibraryLayout(value)));
  } catch {
    // Storage may be unavailable; the current session still works.
  }
}

/** Fit the visible columns to the workspace, preserving minimum usable widths. */
export function fitLibraryWidths(available, visibleColumns) {
  const keys = Object.keys(LIBRARY_COLUMNS).filter((key) => visibleColumns.includes(key));
  const widths = Object.fromEntries(keys.map((key) => [key, LIBRARY_COLUMNS[key].min]));
  if (!Number.isFinite(available)) return widths;
  let remaining = Math.max(0, Math.floor(available) - 60 - keys.reduce((sum, key) => sum + widths[key], 0));
  // Give the equipment name and sizes first claim on spare room.
  const order = ["Sizes", "Item", "SKU", "Category", "Units", "Status", "Actions"].filter((key) => keys.includes(key));
  for (const limit of ["initial", "max"]) {
    for (const key of order) {
      const add = Math.min(remaining, LIBRARY_COLUMNS[key][limit] - widths[key]);
      widths[key] += add;
      remaining -= add;
    }
  }
  return widths;
}

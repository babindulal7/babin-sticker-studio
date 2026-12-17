// Library layout is a local display preference, separate from equipment and print data.
// Only what the user chose is stored. Anything not chosen follows the width the Library opened at.
export const LIBRARY_LAYOUT_KEY = "bsa.ui.library.layout.v1"; // version 1 saved every default too; read once to migrate
export const LIBRARY_CHOICES_KEY = "bsa.ui.library.layout.v2";

// Below this width the Library opens narrow: the filter rail folds, Category and Units hide, and the columns start at
// their minimum widths, so the table fits. At this width and wider the Library opens with its usual defaults.
export const LIBRARY_WIDE_MIN_WIDTH = 1480;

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

const DENSITIES = ["compact", "standard", "comfortable"];

/** A complete layout: every value resolved, so the table can render it directly. */
export function normalizeLibraryLayout(value) {
  return {
    density: DENSITIES.includes(value?.density) ? value.density : "standard",
    hidden: OPTIONAL_LIBRARY_COLUMNS.filter((key) => Array.isArray(value?.hidden) && value.hidden.includes(key)),
    widths: Object.fromEntries(
      Object.keys(LIBRARY_COLUMNS).map((key) => [key, clampLibraryWidth(key, value?.widths?.[key])])
    ),
  };
}

// When the table starts narrow, these columns give up room first and start at their minimums. The others keep their usual
// widths, so a status chip or an action button is not cut down to its minimum.
const SQUEEZED_WHEN_NARROW = ["SKU", "Item", "Sizes"];

/**
 * The layout the table renders from the user's choices. A column follows its own choice; otherwise it follows the
 * opening width. Narrow hides the optional columns and squeezes the columns that can give up room; wide keeps the usual defaults.
 */
export function resolveLibraryLayout(choices, startsNarrow) {
  return normalizeLibraryLayout({
    density: choices?.density,
    hidden: OPTIONAL_LIBRARY_COLUMNS.filter((key) => choices?.hidden?.[key] ?? startsNarrow),
    widths: Object.fromEntries(
      Object.keys(LIBRARY_COLUMNS).map((key) => [
        key,
        choices?.widths?.[key] ??
          (startsNarrow && SQUEEZED_WHEN_NARROW.includes(key)
            ? LIBRARY_COLUMNS[key].min
            : LIBRARY_COLUMNS[key].initial),
      ])
    ),
  });
}

/** Keeps only real choices: a density, a column shown or hidden on purpose, and a width set by hand. */
export function normalizeLibraryChoices(value) {
  const choices = {};
  if (DENSITIES.includes(value?.density)) choices.density = value.density;
  const hidden = Object.fromEntries(
    OPTIONAL_LIBRARY_COLUMNS.filter((key) => typeof value?.hidden?.[key] === "boolean").map((key) => [
      key,
      value.hidden[key],
    ])
  );
  if (Object.keys(hidden).length) choices.hidden = hidden;
  const widths = Object.fromEntries(
    Object.keys(LIBRARY_COLUMNS)
      .filter((key) => typeof value?.widths?.[key] === "number" && Number.isFinite(value.widths[key]))
      .map((key) => [key, clampLibraryWidth(key, value.widths[key])])
  );
  if (Object.keys(widths).length) choices.widths = widths;
  return choices;
}

/**
 * Version 1 saved the whole layout, defaults included. A width equal to its initial value, or an empty hidden list,
 * was therefore a default and not a choice; only what differs from those defaults carries over.
 */
export function migrateLegacyLibraryLayout(value) {
  const hidden = Array.isArray(value?.hidden) ? value.hidden : [];
  const widths = Object.fromEntries(
    Object.keys(LIBRARY_COLUMNS)
      .filter((key) => typeof value?.widths?.[key] === "number" && Number.isFinite(value.widths[key]))
      .map((key) => [key, clampLibraryWidth(key, value.widths[key])])
      .filter(([key, width]) => width !== LIBRARY_COLUMNS[key].initial)
  );
  return normalizeLibraryChoices({
    density: value?.density,
    hidden: Object.fromEntries(
      OPTIONAL_LIBRARY_COLUMNS.filter((key) => hidden.includes(key)).map((key) => [key, true])
    ),
    widths,
  });
}

/** The stored choices. Reads version 2, or migrates version 1 once when no version 2 exists yet. */
export function readLibraryChoices() {
  try {
    const current = window.localStorage.getItem(LIBRARY_CHOICES_KEY);
    if (current !== null) return normalizeLibraryChoices(JSON.parse(current));
    const legacy = window.localStorage.getItem(LIBRARY_LAYOUT_KEY);
    return legacy === null ? {} : migrateLegacyLibraryLayout(JSON.parse(legacy));
  } catch {
    return {};
  }
}

export function writeLibraryChoices(choices) {
  try {
    window.localStorage.setItem(LIBRARY_CHOICES_KEY, JSON.stringify(normalizeLibraryChoices(choices)));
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

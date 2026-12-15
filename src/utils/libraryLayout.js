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

export function normalizeLibraryLayout(value) {
  return {
    density: ["compact", "standard", "comfortable"].includes(value?.density) ? value.density : "standard",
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

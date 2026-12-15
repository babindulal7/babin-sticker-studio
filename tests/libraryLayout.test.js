import { describe, expect, it } from "vitest";
import { clampLibraryWidth, LIBRARY_COLUMNS, normalizeLibraryLayout } from "../src/utils/libraryLayout.js";

describe("library layout preferences", () => {
  it("uses safe defaults for missing and corrupt preferences", () => {
    expect(normalizeLibraryLayout(null)).toEqual({
      density: "standard",
      widths: Object.fromEntries(Object.entries(LIBRARY_COLUMNS).map(([key, spec]) => [key, spec.initial])),
    });
    expect(normalizeLibraryLayout({ density: "invalid", widths: { SKU: "123", Sizes: Infinity } })).toEqual(
      normalizeLibraryLayout(null)
    );
  });

  it("clamps, rounds and ignores unknown columns", () => {
    const layout = normalizeLibraryLayout({ density: "compact", widths: { SKU: 10, Sizes: 1000, Item: 300.4, X: 10 } });
    expect(layout.density).toBe("compact");
    expect(layout.widths.SKU).toBe(100);
    expect(layout.widths.Sizes).toBe(800);
    expect(layout.widths.Item).toBe(300);
    expect(layout.widths).not.toHaveProperty("X");
    expect(clampLibraryWidth("Units", 100)).toBe(100);
  });
});

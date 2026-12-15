import { describe, expect, it } from "vitest";
import {
  clampLibraryWidth,
  fitLibraryWidths,
  LIBRARY_COLUMNS,
  normalizeLibraryLayout,
} from "../src/utils/libraryLayout.js";

describe("library layout preferences", () => {
  it("uses safe defaults for missing and corrupt preferences", () => {
    expect(normalizeLibraryLayout(null)).toEqual({
      density: "standard",
      hidden: [],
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

  it("only allows hiding optional columns and keeps mandatory controls visible", () => {
    expect(normalizeLibraryLayout({ hidden: ["Category", "Units", "SKU", "Actions"] }).hidden).toEqual([
      "Category",
      "Units",
    ]);
  });

  it("fits visible columns without violating minimum or maximum widths", () => {
    const visible = ["SKU", "Item", "Sizes"];
    expect(fitLibraryWidths(200, visible)).toEqual({ SKU: 100, Item: 190, Sizes: 240 });
    const fitted = fitLibraryWidths(900, visible);
    expect(Object.values(fitted).reduce((sum, width) => sum + width, 60)).toBe(900);
    expect(fitLibraryWidths(10000, visible)).toEqual({ SKU: 420, Item: 640, Sizes: 800 });
  });
});

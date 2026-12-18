import { describe, expect, it } from "vitest";
import {
  clampLibraryWidth,
  fitLibraryWidths,
  LIBRARY_COLUMNS,
  migrateLegacyLibraryLayout,
  normalizeLibraryChoices,
  normalizeLibraryLayout,
  resolveLibraryLayout,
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

  it("opens narrow with the optional columns hidden and SKU, Item and Sizes at their minimums", () => {
    const narrow = resolveLibraryLayout({}, true);
    expect(narrow.hidden).toEqual(["Category", "Units"]);
    expect(narrow.widths).toEqual({
      SKU: LIBRARY_COLUMNS.SKU.min,
      Item: LIBRARY_COLUMNS.Item.min,
      Category: LIBRARY_COLUMNS.Category.initial,
      Units: LIBRARY_COLUMNS.Units.initial,
      Sizes: LIBRARY_COLUMNS.Sizes.min,
      Status: LIBRARY_COLUMNS.Status.initial,
      Actions: LIBRARY_COLUMNS.Actions.initial,
    });
    expect(narrow.density).toBe("standard");
  });

  it("opens wide with the usual defaults", () => {
    expect(resolveLibraryLayout({}, false)).toEqual(normalizeLibraryLayout(null));
  });

  it("lets a stored choice win over the opening width, one column at a time", () => {
    const choices = normalizeLibraryChoices({ hidden: { Category: false }, widths: { SKU: 180 } });
    const narrow = resolveLibraryLayout(choices, true);
    expect(narrow.hidden).toEqual(["Units"]);
    expect(narrow.widths.SKU).toBe(180);
    expect(narrow.widths.Item).toBe(LIBRARY_COLUMNS.Item.min);
    expect(resolveLibraryLayout(choices, false).hidden).toEqual([]);
  });

  it("stores only real choices", () => {
    expect(normalizeLibraryChoices({ density: "invalid", hidden: ["Category"], widths: {} })).toEqual({});
    expect(normalizeLibraryChoices({ hidden: { Category: true, SKU: true }, widths: { SKU: 10 } })).toEqual({
      hidden: { Category: true },
      widths: { SKU: 100 },
    });
  });

  it("migrates version 1 without turning its saved defaults into choices", () => {
    // Version 1 wrote the full layout on every open, so its defaults must not survive as choices.
    expect(migrateLegacyLibraryLayout(normalizeLibraryLayout(null))).toEqual({ density: "standard" });
    expect(
      migrateLegacyLibraryLayout({ density: "compact", hidden: ["Units"], widths: { SKU: 180, Item: 250 } })
    ).toEqual({ density: "compact", hidden: { Units: true }, widths: { SKU: 180 } });
  });

  it("fits visible columns without violating minimum or maximum widths", () => {
    const visible = ["SKU", "Item", "Sizes"];
    expect(fitLibraryWidths(200, visible)).toEqual({ SKU: 100, Item: 190, Sizes: 240 });
    const fitted = fitLibraryWidths(900, visible);
    expect(Object.values(fitted).reduce((sum, width) => sum + width, 60)).toBe(900);
    expect(fitLibraryWidths(10000, visible)).toEqual({ SKU: 420, Item: 640, Sizes: 800 });
  });
});

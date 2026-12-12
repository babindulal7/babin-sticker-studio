import { describe, it, expect } from "vitest";
import { fillMissingSkus, makeSku, skuCategoryCode, skuModelCode, takenSkus } from "../src/utils/skuGenerator.js";
import { analyzeImport, mergeImportedItems } from "../src/utils/importUtils.js";

describe("SKU parts", () => {
  it("picks the model word from the item name", () => {
    expect(skuModelCode("Sony FX3 Camera Body")).toBe("FX3");
    expect(skuModelCode("DJI RS 4 Pro")).toBe("RS4");
    expect(skuModelCode("Desview Blade 5 Pro")).toBe("BLADE5");
    expect(skuModelCode("")).toBe("");
  });

  it("uses the house category codes", () => {
    expect(skuCategoryCode("Camera", "Sony FX3 Camera Body")).toBe("CAM");
    expect(skuCategoryCode("Lens", "Sigma 24-70mm Art")).toBe("LEN");
    expect(skuCategoryCode("Accessories", "SDI cable 3m")).toBe("CBL");
    expect(skuCategoryCode("Accessories", "Tilta matte box")).toBe("FIL");
    expect(skuCategoryCode("", "Some odd thing")).toBe("ACC");
  });
});

describe("makeSku", () => {
  it("follows the CAT-MODEL-NN pattern and skips SKUs in use", () => {
    const item = { name: "Sony FX3 Camera Body", category: "Camera" };
    expect(makeSku(item)).toBe("CAM-FX3-01");
    expect(makeSku(item, takenSkus([{ sku: "cam-fx3-01" }]))).toBe("CAM-FX3-02");
  });

  it("uses a three-digit number when the name gives no model", () => {
    expect(makeSku({ name: "", category: "Camera" })).toBe("CAM-001");
  });

  it("only uses letters, digits and dashes, so every scanner reads it", () => {
    const sku = makeSku({ name: "Tilta Mirage matte-box (2 slot)with FSND", category: "Accessories" });
    expect(sku).toMatch(/^[A-Z0-9-]+$/);
    expect(sku.length).toBeLessThanOrEqual(16);
  });
});

describe("fillMissingSkus", () => {
  it("fills only blank SKUs, keeps every SKU it was given, and never repeats one", () => {
    const existing = [{ sku: "CAM-FX3-01", name: "Sony FX3 Camera Body" }];
    const items = [
      { name: "Sony FX3 Camera Body", category: "Camera", sku: "" },
      { name: "Sony FX3 Camera Body", category: "Camera" },
      { name: "Keep me", category: "Camera", sku: "MY-OWN-SKU" },
    ];
    const out = fillMissingSkus(items, existing);
    expect(out.map((i) => i.sku)).toEqual(["CAM-FX3-02", "CAM-FX3-03", "MY-OWN-SKU"]);
    expect(out[2]).toBe(items[2]);
    expect(out[0].skuGenerated).toBe(true);
    expect(items[0].sku).toBe("");
  });
});

describe("import with blank SKUs", () => {
  const mapping = { name: "Name", sku: "SKU", category: "Category" };

  it("makes a unique SKU for each blank row and never changes a SKU from the file", () => {
    const analysis = analyzeImport({
      rawData: [
        { Name: "Sony FX3 Camera Body", SKU: "", Category: "Camera" },
        { Name: "Sony FX3 Camera Body", SKU: "CAM-FX3-01", Category: "Camera" },
        { Name: "Sony FX3 Camera Body", SKU: "  ", Category: "Camera" },
      ],
      mapping,
      existingItems: [],
    });
    const skus = analysis.preparedRows.map((r) => r.sku);
    expect(skus[1]).toBe("CAM-FX3-01");
    expect(new Set(skus).size).toBe(3);
    expect(skus[0]).not.toBe("CAM-FX3-01");
    expect(analysis.summary.invalidCount).toBe(0);
    expect(analysis.preparedRows[1].skuGenerated).toBeUndefined();
  });

  it("works with no SKU column at all", () => {
    const analysis = analyzeImport({
      rawData: [{ Name: "Aputure 600d", Category: "Lighting" }],
      mapping: { name: "Name", category: "Category" },
      existingItems: [],
    });
    expect(analysis.summary.invalidCount).toBe(0);
    expect(analysis.preparedRows[0].sku).toMatch(/^LGT-/);
  });

  it("updates the matching item on a second import instead of adding a copy", () => {
    const rows = [{ Name: "Aputure 600d", SKU: "", Category: "Lighting" }];
    const first = analyzeImport({ rawData: rows, mapping, existingItems: [] });
    const library = mergeImportedItems({ existingItems: [], preparedRows: first.preparedRows });
    expect(library).toHaveLength(1);

    const second = analyzeImport({ rawData: rows, mapping, existingItems: library });
    expect(second.preparedRows[0].sku).toBe(library[0].sku);
    expect(second.preparedRows[0]._changeType).not.toBe("new");
    const after = mergeImportedItems({ existingItems: library, preparedRows: second.preparedRows });
    expect(after).toHaveLength(1);
  });

  it("does not reuse a library SKU when two items share the name", () => {
    const library = [
      { id: "a", name: "V-mount battery", sku: "BAT-001" },
      { id: "b", name: "V-mount battery", sku: "BAT-002" },
    ];
    const analysis = analyzeImport({
      rawData: [{ Name: "V-mount battery", SKU: "", Category: "Battery" }],
      mapping,
      existingItems: library,
    });
    const row = analysis.preparedRows[0];
    expect(row._changeType).toBe("new");
    expect(["BAT-001", "BAT-002"]).not.toContain(row.sku);
  });
});

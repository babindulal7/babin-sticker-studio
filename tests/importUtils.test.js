import { describe, it, expect } from "vitest";
import {
  normalizeSku,
  analyzeImport,
  mergeImportedItems,
  rowsToImport,
  autoMapHeaders,
  normalizeQuantity,
  isWholeQuantity,
} from "../src/utils/importUtils.js";
import { unitsOf } from "../src/utils/itemUnits.js";

describe("importUtils - Inventory Reimport Integrity & Idempotence", () => {
  it("normalizes SKUs consistently with trimming and case-insensitivity", () => {
    expect(normalizeSku(" cam-fx3-01 ")).toBe("CAM-FX3-01");
    expect(normalizeSku("LENS_2470")).toBe("LENS_2470");
    expect(normalizeSku(null)).toBe("");
  });

  it("auto-maps common Booqable and spreadsheet headers", () => {
    const headers = ["Name", "Product Type", "SKU", "Quantity", "Description"];
    const mapping = autoMapHeaders(headers);
    expect(mapping.name).toBe("Name");
    expect(mapping.category).toBe("Product Type");
    expect(mapping.sku).toBe("SKU");
    expect(mapping.quantity).toBe("Quantity");
    expect(mapping.notes).toBe("Description");
  });

  it("is idempotent: reimporting the exact same data results in 0 unintended changes", () => {
    const existing = [
      {
        id: "id-1",
        name: "Sony FX3 Camera Kit",
        sku: "CAM-FX3-01",
        category: "Camera",
        quantity: "1",
        isPrinted: true,
      },
      {
        id: "id-2",
        name: "Aputure 600d Pro",
        sku: "LIGHT-600D-01",
        category: "Lighting",
        quantity: "2",
        isPrinted: false,
      },
    ];

    const rawRows = [
      { "Item Name": "Sony FX3 Camera Kit", "Item Code": "CAM-FX3-01", Cat: "Camera", Qty: "1" },
      { "Item Name": "Aputure 600d Pro", "Item Code": "LIGHT-600D-01", Cat: "Lighting", Qty: "2" },
    ];

    const mapping = {
      name: "Item Name",
      sku: "Item Code",
      category: "Cat",
      quantity: "Qty",
    };

    const analysis = analyzeImport({
      rawData: rawRows,
      mapping,
      existingItems: existing,
    });

    expect(analysis.summary.newCount).toBe(0);
    expect(analysis.summary.updateCount).toBe(0);
    expect(analysis.summary.unchangedCount).toBe(2);

    const merged = mergeImportedItems({
      existingItems: existing,
      preparedRows: analysis.preparedRows,
    });

    expect(merged).toHaveLength(2);
    expect(merged[0].id).toBe("id-1");
    expect(merged[0].isPrinted).toBe(true);
    expect(merged[1].id).toBe("id-2");
    expect(merged[1].isPrinted).toBe(false);
  });

  it("preserves isPrinted status and internal ID when updating equipment name", () => {
    const existing = [
      {
        id: "original-id-99",
        name: "Old Camera Name",
        sku: "CAM-01",
        category: "Camera",
        isPrinted: true,
        customNotes: "Careful with sensor",
      },
    ];

    const rawRows = [{ name: "Updated Sony Cinema Camera", sku: "CAM-01", category: "Camera" }];

    const mapping = { name: "name", sku: "sku", category: "category" };

    const analysis = analyzeImport({
      rawData: rawRows,
      mapping,
      existingItems: existing,
    });

    expect(analysis.summary.updateCount).toBe(1);
    expect(analysis.preparedRows[0].id).toBe("original-id-99");
    expect(analysis.preparedRows[0].isPrinted).toBe(true);
    expect(analysis.preparedRows[0].name).toBe("Updated Sony Cinema Camera");

    const merged = mergeImportedItems({
      existingItems: existing,
      preparedRows: analysis.preparedRows,
    });

    expect(merged[0].id).toBe("original-id-99");
    expect(merged[0].isPrinted).toBe(true);
    expect(merged[0].name).toBe("Updated Sony Cinema Camera");
    expect(merged[0].customNotes).toBe("Careful with sensor");
  });

  it("does not overwrite legitimate existing values with empty cells from spreadsheet", () => {
    const existing = [
      {
        id: "lens-id",
        name: "Sony 50mm f/1.2 GM",
        sku: "LENS-50-01",
        category: "Lens",
        serial_number: "SN-987654321",
        qr_url: "https://babinrentals.com/items/LENS-50-01",
      },
    ];

    // Spreadsheet has empty serial_number and qr_url
    const rawRows = [
      {
        "Item Name": "Sony 50mm f/1.2 GM",
        "Item Code": "LENS-50-01",
        Serial: "",
        QR: "",
      },
    ];

    const mapping = {
      name: "Item Name",
      sku: "Item Code",
      serial_number: "Serial",
      qr_url: "QR",
    };

    const analysis = analyzeImport({
      rawData: rawRows,
      mapping,
      existingItems: existing,
    });

    const merged = mergeImportedItems({
      existingItems: existing,
      preparedRows: analysis.preparedRows,
    });

    // Existing serial number and QR URL must remain untouched
    expect(merged[0].serial_number).toBe("SN-987654321");
    expect(merged[0].qr_url).toBe("https://babinrentals.com/items/LENS-50-01");
  });

  it("detects and flags duplicate SKUs within the imported file", () => {
    const rawRows = [
      { name: "Camera Unit 1", sku: "DUPLICATE-SKU-01" },
      { name: "Camera Unit 2", sku: "DUPLICATE-SKU-01" },
      { name: "Light Unit", sku: "UNIQUE-SKU-02" },
    ];

    const mapping = { name: "name", sku: "sku" };

    const analysis = analyzeImport({
      rawData: rawRows,
      mapping,
      existingItems: [],
    });

    expect(analysis.summary.duplicateInFileCount).toBe(2);
    expect(analysis.duplicateRows).toHaveLength(2);
    // First occurrence is selected; subsequent duplicate row is unselected by default
    expect(analysis.preparedRows[0]._selected).toBe(true);
    expect(analysis.preparedRows[1]._selected).toBe(false);
    expect(analysis.preparedRows[1]._isSubsequentDuplicate).toBe(true);

    // Merge preserves first occurrence
    const merged = mergeImportedItems({
      existingItems: [],
      preparedRows: analysis.preparedRows,
    });
    expect(merged).toHaveLength(2);
    expect(merged.find((i) => i.sku === "DUPLICATE-SKU-01").name).toBe("Camera Unit 1");
  });

  it("flags a row with no name as invalid, and makes a SKU for a row with none", () => {
    const rawRows = [
      { name: "", sku: "SKU-WITHOUT-NAME" },
      { name: "Name Without SKU", sku: "" },
    ];

    const mapping = { name: "name", sku: "sku" };

    const analysis = analyzeImport({
      rawData: rawRows,
      mapping,
      existingItems: [],
    });

    expect(analysis.summary.invalidCount).toBe(1);
    expect(analysis.invalidRows[0]._error).toContain("Missing Item Name");
    const made = analysis.preparedRows[1];
    expect(made._changeType).toBe("new");
    expect(made.sku).toMatch(/^[A-Z]{3}-/);
    expect(made.skuGenerated).toBe(true);
  });
});

describe("saved items after import", () => {
  it("keep none of the preview's internal flags", () => {
    const analysis = analyzeImport({
      rawData: [
        { Name: "Sony FX3", SKU: "CAM-FX3-01" },
        { Name: "Sony FX3 again", SKU: "CAM-FX3-01" },
      ],
      mapping: { name: "Name", sku: "SKU" },
      existingItems: [],
    });
    const merged = mergeImportedItems({ existingItems: [], preparedRows: analysis.preparedRows });
    expect(merged).toHaveLength(1);
    expect(Object.keys(merged[0]).filter((k) => k.startsWith("_"))).toEqual([]);
  });
});

describe("short names in spreadsheets", () => {
  it("map a Short Name column and keep it on the item", () => {
    const mapping = autoMapHeaders(["Item Name", "SKU", "Short Name"]);
    expect(mapping.shortName).toBe("Short Name");
    const analysis = analyzeImport({
      rawData: [
        {
          "Item Name": "Sigma 24-70mm f/2.8 DG DN Art Lens",
          SKU: "LNS-SIG-2470",
          "Short Name": "Sigma 24-70",
        },
      ],
      mapping,
      existingItems: [],
    });
    const merged = mergeImportedItems({ existingItems: [], preparedRows: analysis.preparedRows });
    expect(merged[0].shortName).toBe("Sigma 24-70");
  });
});

describe("Babin Rentals OS inventory export", () => {
  it("reads the stock count as the number of labels", () => {
    expect(normalizeQuantity("3 units · 1 retired")).toBe("3");
    expect(normalizeQuantity("1 unit")).toBe("1");
    expect(normalizeQuantity("1,200")).toBe("1200");
    expect(normalizeQuantity("12,000 metres")).toBe("1");
    // Quantities that are not whole counts are returned as typed, so the row is refused rather than changed (LIB-06).
    expect(normalizeQuantity("0")).toBe("0");
    expect(normalizeQuantity("0 units")).toBe("0 units");
    expect(normalizeQuantity("2.5")).toBe("2.5");
    expect(normalizeQuantity("2.5 units")).toBe("2.5 units");
    expect(normalizeQuantity("1e5")).toBe("1e5");
    expect(normalizeQuantity("-5")).toBe("-5");
    expect(normalizeQuantity("abc")).toBe("abc");
    expect(isWholeQuantity("1")).toBe(true);
    expect(isWholeQuantity("500")).toBe(true);
    expect(isWholeQuantity("501")).toBe(false);
    expect(isWholeQuantity("0")).toBe(false);
    expect(isWholeQuantity("2.5")).toBe(false);
    expect(isWholeQuantity("abc")).toBe(false);
    expect(isWholeQuantity("")).toBe(true);
    expect(normalizeQuantity("")).toBe("");
  });

  it("maps the export's columns, with the asset code as the SKU", () => {
    const headers = [
      "Equipment",
      "Asset code",
      "Category",
      "Brand",
      "Model",
      "Tracking",
      "Stock",
      "Status",
      "Condition",
    ];
    const mapping = autoMapHeaders(headers);
    expect(mapping).toMatchObject({
      name: "Equipment",
      sku: "Asset code",
      category: "Category",
      quantity: "Stock",
    });
    const analysis = analyzeImport({
      rawData: [{ Equipment: "Sony FX3", "Asset code": "CAM-FX3-01", Category: "Camera", Stock: "2 units" }],
      mapping,
      existingItems: [],
    });
    const [item] = mergeImportedItems({ existingItems: [], preparedRows: analysis.preparedRows });
    expect(item).toMatchObject({ name: "Sony FX3", sku: "CAM-FX3-01", quantity: "2" });
  });

  it("counts only the first occurrence in updateCount and unchangedCount for duplicate existing SKUs", () => {
    const existing = [{ id: "1", sku: "CAM-01", name: "Old Name", category: "Camera" }];
    const analysis = analyzeImport({
      rawData: [
        { name: "New Name 1", sku: "CAM-01" },
        { name: "New Name 2", sku: " cam-01 " },
      ],
      mapping: { name: "name", sku: "sku" },
      existingItems: existing,
    });
    expect(analysis.summary.updateCount).toBe(1);
    expect(analysis.summary.unchangedCount).toBe(0);
    expect(rowsToImport(analysis.preparedRows)).toHaveLength(1);
  });
});

describe("quantity changes keep unit serials", () => {
  // CAM-FX3-01 with three units, each holding its own serial.
  const threeUnits = (units) => ({
    id: "cam",
    name: "Sony FX3 Camera Body",
    sku: "CAM-FX3-01",
    category: "Camera",
    quantity: "3",
    units,
    unitsVersion: 1,
  });
  const importQuantity = (existing, quantity) => {
    const analysis = analyzeImport({
      rawData: [{ Name: "Sony FX3 Camera Body", SKU: "CAM-FX3-01", Qty: quantity }],
      mapping: { name: "Name", sku: "SKU", quantity: "Qty" },
      existingItems: [existing],
    });
    const [item] = mergeImportedItems({ existingItems: [existing], preparedRows: analysis.preparedRows });
    return { analysis, item };
  };

  it("keeps the quantity and every serial when the import would drop a unit that holds one", () => {
    const existing = threeUnits([
      { id: "u1", serial: "SN-1" },
      { id: "u2", serial: "SN-2" },
      { id: "u3", serial: "SN-3" },
    ]);
    const { analysis, item } = importQuantity(existing, "1");
    expect(item.quantity).toBe("3");
    expect(unitsOf(item).map((unit) => unit.serial)).toEqual(["SN-1", "SN-2", "SN-3"]);
    expect(analysis.warnings).toHaveLength(1);
    expect(analysis.warnings[0].message).toMatch(/Clear the serial on unit 2 before lowering the quantity/);
    expect(Object.keys(item).filter((key) => key.startsWith("_"))).toEqual([]);
  });

  it("lowers the quantity when the dropped units are blank, and keeps unit 1's serial", () => {
    const existing = threeUnits([
      { id: "u1", serial: "SN-1" },
      { id: "u2", serial: "" },
      { id: "u3", serial: "" },
    ]);
    const { analysis, item } = importQuantity(existing, "1");
    expect(item.quantity).toBe("1");
    expect(unitsOf(item).map((unit) => unit.serial)).toEqual(["SN-1"]);
    expect(analysis.warnings).toEqual([]);
  });
});

describe("made SKUs avoid every unit code, also for a stored quantity of any size", () => {
  const mapping = { name: "Name", sku: "SKU", category: "Category", quantity: "Qty" };
  // Stored with quantity 99999999999 (LIBA-02). Older data can hold it; the import no longer creates it.
  const hugeBattery = {
    id: "bat",
    name: "Synthetic Battery Pack",
    sku: "BAT-HUGE",
    category: "Battery / Power",
    quantity: "99999999999",
  };

  it("does not throw for an unrelated row while the library holds that quantity", () => {
    const analysis = analyzeImport({
      rawData: [{ Name: "Rode VideoMic", SKU: "MIC-01", Category: "Audio", Qty: "1" }],
      mapping,
      existingItems: [hugeBattery],
    });
    expect(analysis.summary.newCount).toBe(1);
    expect(analysis.summary.invalidCount).toBe(0);
  });

  it("lowers that item to 2 with no warning when a re-import asks for 2", () => {
    const analysis = analyzeImport({
      rawData: [{ Name: "Synthetic Battery Pack", SKU: "BAT-HUGE", Category: "Battery / Power", Qty: "2" }],
      mapping,
      existingItems: [hugeBattery],
    });
    expect(analysis.warnings).toEqual([]);
    expect(analysis.preparedRows[0]._changeType).toBe("update");
    const [item] = mergeImportedItems({ existingItems: [hugeBattery], preparedRows: analysis.preparedRows });
    expect(item.quantity).toBe("2");
    expect(item.units).toHaveLength(2);
  });

  it("refuses, without throwing, a blank-SKU row whose base every unit number of the item takes", () => {
    const analysis = analyzeImport({
      rawData: [{ Name: "Sony FX3 Cage", SKU: "", Category: "Camera" }],
      mapping,
      existingItems: [
        { id: "cam", name: "Sony FX3 Camera Body", sku: "CAM-FX3-01", category: "Camera", quantity: "99999999999" },
      ],
    });
    expect(analysis.summary.invalidCount).toBe(1);
    expect(analysis.preparedRows[0]._error).toMatch(/^Row 1: No free SKU left for CAM-FX3/);
  });

  it("still makes a SKU for a blank-SKU row with another base", () => {
    const analysis = analyzeImport({
      rawData: [{ Name: "Rode VideoMic", SKU: "", Category: "Audio" }],
      mapping,
      existingItems: [hugeBattery],
    });
    expect(analysis.preparedRows[0].skuGenerated).toBe(true);
    expect(analysis.preparedRows[0].sku).toBe("AUD-RODE-01");
  });

  it("does not make CAM-FX3-02 for a blank row when the same file has CAM-FX3-01 with quantity 3", () => {
    const analysis = analyzeImport({
      rawData: [
        { Name: "Sony FX3 Camera Body", SKU: "CAM-FX3-01", Category: "Camera", Qty: "3" },
        { Name: "Sony FX3 Cage", SKU: "", Category: "Camera", Qty: "" },
      ],
      mapping,
      existingItems: [],
    });
    expect(analysis.preparedRows[1].skuGenerated).toBe(true);
    expect(analysis.preparedRows[1].sku).toBe("CAM-FX3-04");
  });

  it("skips a number when one of the made item's unit codes is a library SKU", () => {
    const analysis = analyzeImport({
      rawData: [{ Name: "Sony FX3 Cage", SKU: "", Category: "Camera", Qty: "3" }],
      mapping,
      existingItems: [{ id: "bat", name: "Sony FX3 Battery", sku: "CAM-FX3-02", category: "Camera", quantity: "1" }],
    });
    // CAM-FX3-01 would give units 01, 02 and 03, and unit 2 is the battery's SKU. The first free run is 03 to 05.
    expect(analysis.preparedRows[0].sku).toBe("CAM-FX3-03");
  });

  it("does not let a row refused for its own quantity reserve that row's units", () => {
    const analysis = analyzeImport({
      rawData: [
        { Name: "Sony FX3 Camera Body", SKU: "CAM-FX3-01", Category: "Camera", Qty: "99999999999" },
        { Name: "Sony FX3 Cage", SKU: "", Category: "Camera", Qty: "" },
      ],
      mapping,
      existingItems: [],
    });
    expect(analysis.preparedRows[0]._changeType).toBe("invalid");
    expect(analysis.preparedRows[1].sku).toBe("CAM-FX3-02");
  });

  it("keeps the unit codes of a made item with several units from a later made SKU", () => {
    const analysis = analyzeImport({
      rawData: [
        { Name: "Sony FX3 Cage", SKU: "", Category: "Camera", Qty: "3" },
        { Name: "Sony FX3 Body", SKU: "", Category: "Camera", Qty: "" },
      ],
      mapping,
      existingItems: [],
    });
    // The cage is CAM-FX3-01 with units 01 to 03, so the body starts after them.
    expect(analysis.preparedRows.map((row) => row.sku)).toEqual(["CAM-FX3-01", "CAM-FX3-04"]);
  });
});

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

  it("uses per-prefix cursors to generate thousands of colliding SKUs linearly (LIB-11)", () => {
    const items = Array.from({ length: 2500 }, () => ({ name: "Sony FX3 Camera Body", category: "Camera", sku: "" }));
    const start = performance.now();
    const out = fillMissingSkus(items, []);
    const elapsed = performance.now() - start;
    expect(new Set(out.map((i) => i.sku)).size).toBe(2500);
    expect(elapsed).toBeLessThan(1000);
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

  it("never takes a name as identity: a re-import leaves the item alone and adds nothing unticked", () => {
    const rows = [{ Name: "Aputure 600d", SKU: "", Category: "Lighting" }];
    const first = analyzeImport({ rawData: rows, mapping, existingItems: [] });
    const library = mergeImportedItems({ existingItems: [], preparedRows: first.preparedRows });
    expect(library).toHaveLength(1);

    const second = analyzeImport({ rawData: rows, mapping, existingItems: library });
    const row = second.preparedRows[0];
    expect(row._changeType).toBe("new");
    expect(row.sku).not.toBe(library[0].sku);
    expect(row._selected).toBe(false);
    expect(row._possibleMatchSkus).toEqual([library[0].sku]);
    expect(second.summary.newCount).toBe(0);
    expect(second.summary.updateCount).toBe(0);
    expect(second.summary.possibleMatchCount).toBe(1);
    const after = mergeImportedItems({ existingItems: library, preparedRows: second.preparedRows });
    expect(after).toEqual(library);
  });

  it("does not touch an existing item that shares the name, even when the user ticks the row", () => {
    const library = [{ id: "a", name: "V-mount battery", sku: "BAT-001", serial_number: "SN-1", printed: 3 }];
    const analysis = analyzeImport({
      rawData: [{ Name: "V-mount battery", SKU: "", Category: "Battery" }],
      mapping,
      existingItems: library,
    });
    const ticked = analysis.preparedRows.map((r) => ({ ...r, _selected: true }));
    const after = mergeImportedItems({ existingItems: library, preparedRows: ticked });
    expect(after).toHaveLength(2);
    expect(after[0]).toEqual(library[0]);
    expect(after[1].sku).not.toBe("BAT-001");
    expect(after[1]._possibleMatchSkus).toBeUndefined();
  });

  it("re-importing two same-name rows adds no extra items", () => {
    const rows = [
      { Name: "V-mount battery", SKU: "", Category: "Battery" },
      { Name: "V-mount battery", SKU: "", Category: "Battery" },
    ];
    const first = analyzeImport({ rawData: rows, mapping, existingItems: [] });
    expect(first.summary.newCount).toBe(2);
    const library = mergeImportedItems({ existingItems: [], preparedRows: first.preparedRows });
    expect(library).toHaveLength(2);
    expect(new Set(library.map((i) => i.sku)).size).toBe(2);

    const second = analyzeImport({ rawData: rows, mapping, existingItems: library });
    expect(second.preparedRows.every((r) => r._selected === false)).toBe(true);
    expect(second.summary.newCount).toBe(0);
    expect(second.summary.possibleMatchCount).toBe(2);
    const after = mergeImportedItems({ existingItems: library, preparedRows: second.preparedRows });
    expect(after).toEqual(library);
  });

  it("a row that fails its checks uses up no SKU number", () => {
    const withBad = analyzeImport({
      rawData: [
        { Name: "Sony FX3 Camera Body", SKU: "", Category: "Camera", Copies: "lots" },
        { Name: "Sony FX3 Camera Body", SKU: "", Category: "Camera", Copies: "1" },
      ],
      mapping: { ...mapping, copies: "Copies" },
      existingItems: [],
    });
    const withoutBad = analyzeImport({
      rawData: [{ Name: "Sony FX3 Camera Body", SKU: "", Category: "Camera", Copies: "1" }],
      mapping: { ...mapping, copies: "Copies" },
      existingItems: [],
    });
    expect(withBad.summary.invalidCount).toBe(1);
    expect(withBad.preparedRows[0]._changeType).toBe("invalid");
    expect(withBad.preparedRows[0]._error).toMatch(/Copies must be a whole number/);
    expect(withBad.preparedRows[1].sku).toBe(withoutBad.preparedRows[0].sku);
  });

  it("leaves SKUs from the sheet exactly as they are", () => {
    const library = [{ id: "a", name: "Sony FX3 Camera Body", sku: "CAM-FX3-01" }];
    const analysis = analyzeImport({
      rawData: [
        { Name: "Sony FX3 Camera Body", SKU: "CAM-FX3-01", Category: "Camera" },
        { Name: "Sony FX3 Camera Body", SKU: "", Category: "Camera" },
      ],
      mapping,
      existingItems: library,
    });
    expect(analysis.preparedRows[0].sku).toBe("CAM-FX3-01");
    expect(analysis.preparedRows[0]._changeType).not.toBe("new");
    expect(analysis.preparedRows[1].sku).not.toBe("CAM-FX3-01");
    expect(analysis.preparedRows[1].skuGenerated).toBe(true);
  });

  it("never makes a SKU that is a unit code of a library item (unit 2 of CAM-FX3-01 is CAM-FX3-02)", () => {
    // CAM-FX3-01 has three units: CAM-FX3-01, CAM-FX3-02 and CAM-FX3-03. A made SKU must skip all three.
    const library = [{ id: "cam", name: "Sony FX3 Camera Body", sku: "CAM-FX3-01", category: "Camera", quantity: "3" }];
    const analysis = analyzeImport({
      rawData: [{ Name: "Sony FX3 Cage", Category: "Camera" }],
      mapping: { name: "Name", category: "Category" },
      existingItems: library,
    });
    const row = analysis.preparedRows[0];
    expect(row.skuGenerated).toBe(true);
    expect(["CAM-FX3-01", "CAM-FX3-02", "CAM-FX3-03"]).not.toContain(row.sku);
    expect(row.sku).toBe("CAM-FX3-04");
  });
});

describe("fillMissingSkus in one batch", () => {
  it("numbers a long batch in order without repeats, skipping SKUs already in the library", () => {
    const batch = Array.from({ length: 400 }, () => ({ name: "Sony FX3 Camera Body", category: "Camera", sku: "" }));
    const existing = [{ name: "Old FX3", category: "Camera", sku: "CAM-FX3-02" }];
    const out = fillMissingSkus(batch, existing).map((item) => item.sku);
    // 02 is taken by the library, so the batch starts at 01, then 03, 04 and on.
    const expected = [];
    for (let n = 1; expected.length < 400; n++) {
      if (n !== 2) expected.push(`CAM-FX3-${String(n).padStart(2, "0")}`);
    }
    expect(out).toEqual(expected);
    expect(new Set(out.map((sku) => sku.toUpperCase())).size).toBe(400);
  });

  it("keeps separate numbers for different bases in one batch", () => {
    const out = fillMissingSkus(
      [
        { name: "Sony FX3 Camera Body", category: "Camera", sku: "" },
        { name: "Sony FX6 Camera Body", category: "Camera", sku: "" },
        { name: "Sony FX3 Camera Body", category: "Camera", sku: "" },
        { name: "Sony FX6 Camera Body", category: "Camera", sku: "" },
      ],
      []
    ).map((item) => item.sku);
    expect(out).toEqual(["CAM-FX3-01", "CAM-FX6-01", "CAM-FX3-02", "CAM-FX6-02"]);
  });
});

describe("makeSku with a batch cursor", () => {
  const item = { name: "Sony FX3 Camera Body", category: "Camera" };

  it("gives the same SKUs with the cursor as the plain search, when each SKU is added to taken", () => {
    const plain = new Set(["CAM-FX3-02", "CAM-FX3-05"]);
    const cursored = new Set(["CAM-FX3-02", "CAM-FX3-05"]);
    const cursor = new Map();
    const withoutCursor = [];
    const withCursor = [];
    for (let i = 0; i < 120; i++) {
      const a = makeSku(item, plain);
      plain.add(a);
      withoutCursor.push(a);
      const b = makeSku(item, cursored, cursor);
      cursored.add(b);
      withCursor.push(b);
    }
    expect(withCursor).toEqual(withoutCursor);
  });

  it("moves on to the next number when the caller did not add the last SKU, while a plain call still repeats it", () => {
    // The cursor holds the number after the one it returned, as on main. Callers add each SKU to taken, which is
    // what makes the next search start after it; a caller that skips that step gets the next number here.
    const cursor = new Map();
    const taken = new Set();
    const first = makeSku(item, taken, cursor);
    expect(makeSku(item, taken, cursor)).not.toBe(first);
    expect(makeSku(item, taken)).toBe(first);
  });

  it("numbers the blank rows of a 150-row import in order, without repeats", () => {
    const rows = Array.from({ length: 150 }, () => ({ Name: "Sony FX3 Camera Body", SKU: "", Category: "Camera" }));
    const analysis = analyzeImport({
      rawData: rows,
      mapping: { name: "Name", sku: "SKU", category: "Category" },
      existingItems: [],
    });
    const skus = analysis.preparedRows.map((row) => row.sku);
    expect(skus[0]).toBe("CAM-FX3-01");
    expect(skus[149]).toBe("CAM-FX3-150");
    expect(new Set(skus).size).toBe(150);
  });
});

describe("makeSku for an item with several units", () => {
  const cage = { name: "Sony FX3 Cage", category: "Camera" };

  it("needs every unit code of the item to be free, not only its own SKU", () => {
    expect(makeSku({ ...cage, quantity: 3 }, new Set(["CAM-FX3-02"]))).toBe("CAM-FX3-03");
  });

  it("checks only its own SKU for an item with one unit", () => {
    expect(makeSku({ ...cage, quantity: 1 }, new Set(["CAM-FX3-02"]))).toBe("CAM-FX3-01");
  });

  it("returns at once for a stored quantity of any size, since it checks at most 500 unit codes", () => {
    expect(makeSku({ ...cage, quantity: "99999999999" }, new Set())).toBe("CAM-FX3-01");
  });

  it("fails at once for the same base after the numbers run out, with a code the import reads", () => {
    const cursor = new Map();
    let thrown;
    try {
      makeSku(cage, { has: () => true }, cursor);
    } catch (error) {
      thrown = error;
    }
    expect(thrown.message).toMatch(/No free SKU left for CAM-FX3/);
    expect(thrown.code).toBe("NO_FREE_SKU");
    expect(cursor.get("CAM-FX3")).toBe(100000);
  });
});

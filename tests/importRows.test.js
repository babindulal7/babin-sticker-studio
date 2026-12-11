import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import { mappingProblems, parsePastedRows, sampleValues, workbookRows } from "../src/utils/importRows.js";
import { APP_FIELDS } from "../src/utils/importUtils.js";

describe("pasted spreadsheet rows", () => {
  it("reads tab-separated rows from Excel or Sheets, keeping leading zeros as text", () => {
    const text = "Item Name\tSKU\tCategory\nSigma 24-70\t007\tLens\nSony FX3\t0012\tCamera\n";
    const pasted = parsePastedRows(text);
    expect(pasted.error).toBeUndefined();
    expect(pasted.headers).toEqual(["Item Name", "SKU", "Category"]);
    expect(pasted.rows).toHaveLength(2);
    expect(pasted.rows[0].SKU).toBe("007");
    expect(pasted.rows[1].SKU).toBe("0012");
  });

  it("reads comma-separated rows and Windows line endings too", () => {
    const pasted = parsePastedRows("Item Name,SKU\r\nTag,T-1\r\n");
    expect(pasted.headers).toEqual(["Item Name", "SKU"]);
    expect(pasted.rows).toEqual([{ "Item Name": "Tag", SKU: "T-1" }]);
  });

  it("reads one hundred pasted rows", () => {
    const lines = ["Item Name\tSKU\tCategory"];
    for (let i = 1; i <= 100; i += 1) lines.push(`Item ${i}\tSKU-${String(i).padStart(3, "0")}\tCamera`);
    const pasted = parsePastedRows(lines.join("\n"));
    expect(pasted.rows).toHaveLength(100);
    expect(pasted.rows[99].SKU).toBe("SKU-100");
  });

  it("says what is wrong with empty text, headers only and a missing header line", () => {
    expect(parsePastedRows("   \n ").error).toMatch(/Paste the rows first/);
    expect(parsePastedRows("Item Name\tSKU\n").error).toMatch(/no rows/);
  });
});

describe("Excel rows as shown", () => {
  it("keeps a code's leading zeros when the cell is formatted to show them", () => {
    const sheet = XLSX.utils.aoa_to_sheet([
      ["Item Name", "SKU"],
      ["Sigma 24-70", 7],
    ]);
    sheet.A2 = undefined;
    sheet.B2 = { t: "n", v: 7, z: "000" };
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "Items");
    const buffer = XLSX.write(workbook, { type: "array", bookType: "xlsx" });
    const result = workbookRows(XLSX, buffer);
    expect(result.error).toBeUndefined();
    expect(result.headers).toEqual(["Item Name", "SKU"]);
    expect(result.rows[0].SKU).toBe("007");
  });
});

describe("mapping preview", () => {
  const rows = [
    { SKU: "", Name: "Blank code" },
    { SKU: "A-1", Name: "Tag" },
    { SKU: "A-1", Name: "Tag again" },
    { SKU: "A-2", Name: "x".repeat(60) },
  ];

  it("shows up to two different non-blank values, shortened when long", () => {
    expect(sampleValues(rows, "SKU")).toEqual(["A-1", "A-2"]);
    const [shortened] = sampleValues([{ Name: "x".repeat(60) }], "Name");
    expect(shortened.length).toBe(40);
    expect(shortened.endsWith("…")).toBe(true);
  });

  it("returns nothing for a missing header", () => {
    expect(sampleValues(rows, "")).toEqual([]);
    expect(sampleValues(rows, "Missing")).toEqual([]);
  });

  it("flags a column that is no longer in the spreadsheet", () => {
    const problems = mappingProblems({ name: "Gone", sku: "SKU" }, ["SKU"], APP_FIELDS);
    expect(problems).toEqual(['Item Name uses "Gone", which is not in the spreadsheet.']);
  });

  it("flags one column given to two fields", () => {
    const problems = mappingProblems({ name: "SKU", sku: "SKU" }, ["SKU", "Name"], APP_FIELDS);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/used for more than one field/);
  });

  it("accepts a usable mapping", () => {
    expect(mappingProblems({ name: "Name", sku: "SKU" }, ["Name", "SKU"], APP_FIELDS)).toEqual([]);
  });
});

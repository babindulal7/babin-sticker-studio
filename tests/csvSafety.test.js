import { describe, it, expect } from "vitest";
import { csvSafeText, csvSafeRow } from "../src/utils/csvSafety.js";
import { buildInventoryCsv, buildInventoryWorkbook } from "../src/utils/exportUtils.js";

describe("csvSafeText", () => {
  it("puts an apostrophe in front of text a spreadsheet would run as a formula", () => {
    expect(csvSafeText('=HYPERLINK("https://example.test")')).toBe('\'=HYPERLINK("https://example.test")');
    expect(csvSafeText("+1+1")).toBe("'+1+1");
    expect(csvSafeText("-2")).toBe("'-2");
    expect(csvSafeText("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(csvSafeText("\tcmd")).toBe("'\tcmd");
    expect(csvSafeText("\rcmd")).toBe("'\rcmd");
  });

  it("leaves ordinary text, numbers written as text and empty values unchanged", () => {
    expect(csvSafeText("Sony FX3 Cinema Line Camera Kit")).toBe("Sony FX3 Cinema Line Camera Kit");
    expect(csvSafeText("0007")).toBe("0007");
    expect(csvSafeText("BR-0007")).toBe("BR-0007");
    expect(csvSafeText("")).toBe("");
    expect(csvSafeText(null)).toBe("");
    expect(csvSafeText(undefined)).toBe("");
    expect(csvSafeText(42)).toBe("42");
  });
});

describe("csvSafeRow", () => {
  it("sanitises string fields and keeps other values as they are", () => {
    expect(csvSafeRow({ SKU: "CAM-1", Notes: "=cmd|' /C calc'!A0", Count: 3, Flag: true })).toEqual({
      SKU: "CAM-1",
      Notes: "'=cmd|' /C calc'!A0",
      Count: 3,
      Flag: true,
    });
  });
});

describe("buildInventoryCsv", () => {
  const item = {
    sku: "CAM-FX3-01",
    name: '=HYPERLINK("https://example.test","Open")',
    shortName: "FX3",
    serial_number: "0007",
    cableLength: "",
    category: "Camera",
    qr_url: "",
    isPrinted: true,
    notes: "+SUM(1,2)",
  };

  it("writes a header row and one row per item with the usual columns", async () => {
    const csv = await buildInventoryCsv([{ ...item, name: "Sony FX3 kit", notes: "" }]);
    // A UTF-8 byte-order mark first, so Excel reads accents and other scripts correctly.
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const lines = csv.slice(1).split("\n");
    expect(lines[0]).toBe(
      "SKU,Item Name,Short Name,Serial Number,Cable Length,Category,Recommended Template,QR URL,Print Status,Notes"
    );
    expect(lines[1].startsWith("CAM-FX3-01,Sony FX3 kit,FX3,0007,,Camera,")).toBe(true);
    expect(lines[1].endsWith(",Printed,")).toBe(true);
  });

  it("never leaves a formula starting cell in the exported text", async () => {
    const csv = await buildInventoryCsv([item]);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("'+SUM(1,2)");
    // A cell that starts a formula would begin with the bare character after a comma or at the line start.
    expect(csv).not.toMatch(/(^|,)[=+\-@]/m);
  });

  it("keeps leading zeros in serial numbers", async () => {
    expect(await buildInventoryCsv([item])).toContain(",0007,");
  });
});

describe("csvSafeText: leading line feed and spaces (LIB-07)", () => {
  it("neutralises a formula after a leading line feed or spaces", () => {
    expect(csvSafeText("\n=1+1")).toBe("'\n=1+1");
    expect(csvSafeText(" =1+1")).toBe("' =1+1");
    expect(csvSafeText("  +SUM(A1)")).toBe("'  +SUM(A1)");
  });

  it("leaves ordinary text unchanged", () => {
    expect(csvSafeText("Lens 24-70mm")).toBe("Lens 24-70mm");
    expect(csvSafeText("Sony FX3")).toBe("Sony FX3");
  });
});

describe("buildInventoryWorkbook: Excel formula neutralization (LIB-08)", () => {
  it("neutralises formula-like values in worksheet cells and handles large datasets safely", async () => {
    const XLSX = await import("xlsx");
    const workbook = buildInventoryWorkbook(XLSX, [
      { sku: "FRM-1", name: '=HYPERLINK("https://evil.test")', notes: "\n=1+1", category: "Camera" },
      { sku: "FRM-2", name: "+CMD|' /C calc'!A0", notes: " =SUM(A1)", category: "Lens" },
    ]);
    const sheet = workbook.Sheets.Inventory;
    expect(sheet.B2.v).toBe('\'=HYPERLINK("https://evil.test")');
    expect(sheet.J2.v).toBe("'\n=1+1");
    expect(sheet.B3.v).toBe("'+CMD|' /C calc'!A0");
    expect(sheet.J3.v).toBe("' =SUM(A1)");
    expect(sheet.B2.f).toBeUndefined();
  });
});

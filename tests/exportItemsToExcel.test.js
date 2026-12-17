import { describe, expect, it, vi } from "vitest";

// The workbook is captured instead of written to disk. Everything else in the export is the real library.
const { writeFile } = vi.hoisted(() => ({ writeFile: vi.fn() }));
vi.mock("xlsx", async (importOriginal) => ({ ...(await importOriginal()), writeFile }));

import { exportItemsToExcel } from "../src/utils/exportUtils.js";

describe("exportItemsToExcel", () => {
  it("protects formula-like text the same way the CSV export does", async () => {
    writeFile.mockClear();
    const items = [
      { sku: "CAM-1", name: '=HYPERLINK("http://example.test")', category: "Camera", notes: "=1+1", quantity: 1 },
    ];
    await exportItemsToExcel(items, "inventory.xlsx");
    expect(writeFile).toHaveBeenCalledTimes(1);
    const sheet = writeFile.mock.calls[0][0].Sheets.Inventory;
    // Columns: A SKU, B Item Name, ..., J Notes. Row 1 is the header.
    expect(sheet.A2.v).toBe("CAM-1");
    expect(sheet.B2.v).toBe('\'=HYPERLINK("http://example.test")');
    expect(sheet.J2.v).toBe("'=1+1");
  });

  // This checks the 5,000-row export and its column widths. It does not reach the argument limit that the
  // old Math.max spread could hit; a row count near that limit would be too slow to run here.
  it("exports 5,000 rows and sizes the columns from the longest values", async () => {
    writeFile.mockClear();
    const items = Array.from({ length: 5000 }, (_, i) => ({
      sku: `SKU-${i}`,
      name: i === 4321 ? "A very long equipment name that sets the width of the item column" : `Item ${i}`,
      category: "Lens",
      quantity: 1,
    }));
    await exportItemsToExcel(items, "large.xlsx");
    const sheet = writeFile.mock.calls[0][0].Sheets.Inventory;
    const widths = sheet["!cols"];
    expect(widths).toHaveLength(10);
    // Item Name is the second column; its width follows the longest name plus 2, capped at 60.
    expect(widths[1].wch).toBe(60);
    expect(sheet["!ref"]).toMatch(/A1:J5001$/);
  });
});

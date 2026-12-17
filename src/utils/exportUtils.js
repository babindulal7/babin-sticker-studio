import { suggestTemplate } from "../config/tokens.js";
import { csvSafeRow } from "./csvSafety.js";

// One row per inventory item. Both spreadsheet exports use the same columns.
function inventoryRows(items) {
  return items.map((item) => ({
    SKU: item.sku || "",
    "Item Name": item.name || "",
    "Short Name": item.shortName || "",
    "Serial Number": item.serial_number || "",
    "Cable Length": item.cableLength || "",
    Category: item.category || "",
    "Recommended Template": suggestTemplate(item.category, item.name),
    "QR URL": item.qr_url || "",
    "Print Status": item.isPrinted ? "Printed" : "Not Printed",
    Notes: item.notes || "",
  }));
}

// The CSV text for the inventory. Every field passes through csvSafeRow, so a spreadsheet opens a
// value such as "=HYPERLINK(...)" as plain text instead of running it.
// The spreadsheet library is loaded on first use, so it is not part of the first download.
export async function buildInventoryCsv(items) {
  const XLSX = await import("xlsx");
  // The byte-order mark tells Excel the file is UTF-8, so names with accents or other scripts open correctly.
  return "﻿" + XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(inventoryRows(items).map(csvSafeRow)));
}

export function buildInventoryWorkbook(XLSX, items) {
  const data = inventoryRows(items).map(csvSafeRow);

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Inventory");

  // Auto-fit column widths iteratively (avoids spreading huge arrays into Math.max).
  const maxProps = [
    "SKU",
    "Item Name",
    "Short Name",
    "Serial Number",
    "Cable Length",
    "Category",
    "Recommended Template",
    "QR URL",
    "Print Status",
    "Notes",
  ];
  worksheet["!cols"] = maxProps.map((key) => {
    let maxLen = key.length;
    for (const row of data) {
      const len = String(row[key] || "").length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(Math.max(maxLen + 2, 10), 60) };
  });

  return workbook;
}

export async function exportItemsToExcel(items, filename = "BabinRentals-Inventory.xlsx") {
  if (!items || items.length === 0) return false;

  const XLSX = await import("xlsx");
  const workbook = buildInventoryWorkbook(XLSX, items);
  XLSX.writeFile(workbook, filename);
  return true;
}

export async function exportItemsToCsv(items, filename = "BabinRentals-Inventory.csv") {
  if (!items || items.length === 0) return false;

  const csv = await buildInventoryCsv(items);

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}

export function exportBackupJson(data, filename = "babin-rentals-backup.json") {
  const jsonStr = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}

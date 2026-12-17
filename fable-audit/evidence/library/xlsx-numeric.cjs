// How numeric cells in a workbook come out of the importer's reader (sheet_to_json raw:false, as src/utils/importRows.js:32).
const XLSX = require("C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad/audit-main-wt/node_modules/xlsx");
const nums = [1234567890, 12345678901, 123456789012, 1234567890123, 4006381333931, 123456789012345, 0.5, 1234.50];
const ws = XLSX.utils.aoa_to_sheet([["SKU"], ...nums.map((n) => [n])]);
const buf = XLSX.write({ SheetNames: ["s"], Sheets: { s: ws } }, { type: "array", bookType: "xlsx" });
const wb = XLSX.read(buf, { type: "array" });
const rows = XLSX.utils.sheet_to_json(wb.Sheets.s, { raw: false, defval: "" });
const out = nums.map((n, i) => ({ stored: String(n), imported: rows[i].SKU, ok: String(n) === rows[i].SKU }));
console.table(out); require("fs").writeFileSync(__dirname + "/xlsx-numeric-results.json", JSON.stringify(out, null, 2));

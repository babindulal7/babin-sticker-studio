import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";

const MAIN_WT = "C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad/audit-main-wt";
const OUT_DIR = "C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/library";

const imp = (rel) => import(pathToFileURL(path.join(MAIN_WT, rel)).href);

const Papa = (await import(pathToFileURL(path.join(MAIN_WT, "node_modules/papaparse/papaparse.min.js")).href)).default ||
  (await import("node:module")).createRequire(path.join(MAIN_WT, "package.json"))("papaparse");
const XLSX = await import(pathToFileURL(path.join(MAIN_WT, "node_modules/xlsx/xlsx.mjs")).href);
if (typeof XLSX.set_fs === "function") XLSX.set_fs(fs);

const importUtils = await imp("src/utils/importUtils.js");
const importRows = await imp("src/utils/importRows.js");
const importCopies = await imp("src/utils/importCopies.js");
const csvSafety = await imp("src/utils/csvSafety.js");
const exportUtils = await imp("src/utils/exportUtils.js");
const libraryBatch = await imp("src/utils/libraryBatch.js");
const librarySort = await imp("src/utils/librarySort.js");
const itemUnits = await imp("src/utils/itemUnits.js");
const skuGenerator = await imp("src/utils/skuGenerator.js");
const osUnitImport = await imp("src/utils/osUnitImport.js");
const legacyMigration = await imp("src/utils/legacyMigration.js");
const qrIdentity = await imp("src/utils/qrIdentity.js");
const assetIdentity = await imp("src/utils/assetIdentity.js");
const serialUnits = await imp("src/utils/serialUnits.js");
const labelCatalogPreview = await imp("src/utils/labelCatalogPreview.js");
const tokens = await imp("src/config/tokens.js");

fs.mkdirSync(OUT_DIR, { recursive: true });

// ------------------------------------------------------------
// 1. Write synthetic CSV / JSON / XLSX fixtures
// ------------------------------------------------------------
const leadingZeroUnicodeCsv = [
  "SKU,Item Name,Category,Serial Number,Notes",
  '00123,"Sony α7S III 🎥 Camera",Camera,0007,"Café Lumière — test"',
  '00007,"क्यामेरा लेन्स",Lens,00001,"एनडी फिल्टर नोट्स"',
  'नेपाली-01,"Aputure 600d Pro 🌟",Lighting,00999,"Acéñts & नेपाली"',
  '00456,"",Camera,00012,"Missing name test"',
].join("\n") + "\n";
fs.writeFileSync(path.join(OUT_DIR, "edge-cases-leading-zeros-unicode.csv"), leadingZeroUnicodeCsv, "utf8");

const bomCsv = "\uFEFF" + leadingZeroUnicodeCsv;
fs.writeFileSync(path.join(OUT_DIR, "edge-cases-csv-bom.csv"), bomCsv, "utf8");

const formulaCsv = [
  "SKU,Item Name,Category,Serial Number,Notes",
  'FRM-01,"=HYPERLINK(""http://evil.example"",""Click"")",Camera,SN1,"plain"',
  'FRM-02,"+CMD|\' /C calc\'!A0",Lighting,SN2,"=1+1"',
  'FRM-03,"-2+3",Lens,SN3,"@SUM(1+1)"',
  'FRM-04,"@SUM(1+1)",Grip,SN4,"\t=1+1"',
  'FRM-05,"\r\n=1+1",Audio,SN5,"\n=1+1"',
  'FRM-06," =1+1",Accessories,SN6,"＝1+1"',
].join("\n") + "\n";
fs.writeFileSync(path.join(OUT_DIR, "edge-cases-formula-injection.csv"), formulaCsv, "utf8");

const dupesAndQtyCsv = [
  "SKU,Item Name,Category,Quantity,Copies,Serial Number",
  'CAM-01,"Sony FX3",Camera,2,1,',
  ' cam-01 ,"Sony FX3 Updated",Camera,3,1,',
  '   ,"Sony FX3",Camera,1,1,',
  '   ,"Sony FX3",Camera,1,1,',
  'QTY-ZERO,"Zero Qty Item",Grip,0,1,',
  'QTY-NEG,"Neg Qty Item",Grip,-5,1,',
  'QTY-DEC,"Dec Qty Item",Grip,2.5,1,',
  'QTY-TXT,"Alpha Qty Item",Grip,abc,1,',
  'QTY-COM,"Comma Qty Item",Grip,"1,200",1,',
  'QTY-OS,"OS Qty Item",Grip,"3 units · 1 retired",1,',
  'QTY-MTR,"Cable Bulk",Cables,"120 metres",1,',
  'QTY-0U,"Zero Units Item",Grip,"0 units",1,',
  'QTY-501,"Over Max Qty Item",Grip,501,1,',
  'CPY-0,"Bad Copies 0",Lens,1,0,',
  'CPY-NEG,"Bad Copies -1",Lens,1,-1,',
  'CPY-DEC,"Bad Copies 2.5",Lens,1,2.5,',
  'CPY-501,"Bad Copies 501",Lens,1,501,',
  'CPY-TXT,"Bad Copies three",Lens,1,three,',
  'CPY-005,"Leading Zero Copies 005",Lens,1,005,',
  'SER-NEW,"Serialized New Multi",Camera,1,2,SN-ABC-01',
  'SER-EX,"Serialized Existing Blank",Camera,1,2,',
].join("\n") + "\n";
fs.writeFileSync(path.join(OUT_DIR, "edge-cases-dupes-and-qty.csv"), dupesAndQtyCsv, "utf8");

// Synthetic XLSX with numeric leading-zero format vs unformatted number vs text
const wb = XLSX.utils.book_new();
const ws = XLSX.utils.aoa_to_sheet([
  ["SKU", "Item Name", "Category", "Serial Number", "Notes"],
  ["00123", "Text Leading Zero", "Camera", "0007", "text cell"],
  [123, "Numeric Formatted Zero", "Camera", 7, "00000 format"],
  [456, "Numeric Unformatted", "Lens", 9, "general format"],
  ["NEP-01", "क्यामेरा 🎥", "Lighting", "SN-α", "Café"],
  ["FRM-01", '=HYPERLINK("http://evil.example","Click")', "Grip", "+CMD|' /C calc'!A0", "\n=1+1"],
]);
ws["A3"].z = "00000"; // Formatted numeric 123 -> "00123"
ws["D3"].z = "0000";  // Formatted numeric 7 -> "0007"
ws["B6"].t = "s";     // Keep as string (not formula)
XLSX.utils.book_append_sheet(wb, ws, "Inventory");
const xlsxPath = path.join(OUT_DIR, "edge-cases-excel.xlsx");
XLSX.writeFile(wb, xlsxPath);

// Synthetic OS unit-label JSON
const osValidJson = {
  schema: "babin.unit-labels.v1",
  units: [
    {
      unit_id: "u-001",
      product_id: "p-001",
      asset_tag: "UNIT-001",
      asset_code: "CAM-FX3",
      status: "ACTIVE",
      name: "Sony FX3 #1",
      category: "Camera",
      serial_no: "000123",
      short_name: "FX3 #1",
    },
    {
      unit_id: "u-002",
      product_id: "p-001",
      asset_tag: "UNIT-002",
      asset_code: "CAM-FX3",
      status: "RETIRED",
      name: "Sony FX3 #2 (Retired)",
      category: "Camera",
      retired_at: "2026-01-01T00:00:00Z",
    },
  ],
};
fs.writeFileSync(path.join(OUT_DIR, "edge-cases-os-units.json"), JSON.stringify(osValidJson, null, 2), "utf8");

// Synthetic Legacy migration JSON
const legacyJson = {
  br_items: [
    { id: "leg-1", sku: "LEG-001", name: "Legacy Camera", category: "Camera", quantity: 1, isPrinted: true, preferredStickerSizes: ["t5"] },
    { id: "leg-2", sku: "LEG-002", name: "Legacy Bad Qty", category: "Camera", quantity: 501 },
    { id: "leg-3", sku: "LEG-003", name: "Legacy Dup", category: "Lens", quantity: 1 },
    { id: "leg-4", sku: "leg-003", name: "Legacy Dup Lower", category: "Lens", quantity: 1 },
    { id: "os-unit:x", sku: "OS-1", name: "Spoof OS", category: "Camera", quantity: 1 },
  ],
  br_queue: [
    { itemId: "leg-1", item: { id: "leg-1", sku: "LEG-001" }, templateId: "t5", qty: 2 },
    { itemId: "leg-1", item: { id: "leg-1", sku: "LEG-001" }, templateId: "t5", qty: 8 },
  ],
};
fs.writeFileSync(path.join(OUT_DIR, "edge-cases-legacy.json"), JSON.stringify(legacyJson, null, 2), "utf8");

// ------------------------------------------------------------
// 2. Run edge-case matrix
// ------------------------------------------------------------
const results = [];
const record = (id, category, input, expected, actual, pass) => {
  results.push({ id, category, input, expected, actual, pass });
};

// 2a. Leading zeros & Unicode in CSV + BOM + XLSX
const parsedLZ = Papa.parse(leadingZeroUnicodeCsv, { header: true, skipEmptyLines: true });
const lzMap = importUtils.autoMapHeaders(parsedLZ.meta.fields);
const lzAnalysis = importUtils.analyzeImport({ rawData: parsedLZ.data, mapping: lzMap, existingItems: [] });
record(
  "LZ-CSV-01",
  "Leading zeros CSV",
  'SKU="00123", Serial="0007"',
  'Preserved as "00123" and "0007"',
  `SKU="${lzAnalysis.preparedRows[0].sku}", Serial="${lzAnalysis.preparedRows[0].serial_number}"`,
  lzAnalysis.preparedRows[0].sku === "00123" && lzAnalysis.preparedRows[0].serial_number === "0007"
);
record(
  "UNI-CSV-01",
  "Unicode/Nepali/emoji CSV",
  'SKU="00007", Name="क्यामेरा लेन्स", Row3="Sony α7S III 🎥" / "नेपाली-01"',
  "Unicode preserved cleanly across name, sku, category, notes",
  `row0="${lzAnalysis.preparedRows[0].name}", row1="${lzAnalysis.preparedRows[1].name}", row2.sku="${lzAnalysis.preparedRows[2].sku}"`,
  lzAnalysis.preparedRows[0].name === "Sony α7S III 🎥 Camera" &&
    lzAnalysis.preparedRows[1].name === "क्यामेरा लेन्स" &&
    lzAnalysis.preparedRows[2].sku === "नेपाली-01"
);

// UTF-8 BOM CSV
const parsedBom = Papa.parse(bomCsv, { header: true, skipEmptyLines: true });
const bomMap = importUtils.autoMapHeaders(parsedBom.meta.fields);
record(
  "BOM-CSV-01",
  "UTF-8 BOM CSV header mapping",
  '\\uFEFFSKU,Item Name,...',
  'autoMapHeaders maps sku -> "SKU" (or strips BOM)',
  `fields[0]=${JSON.stringify(parsedBom.meta.fields[0])}, mapping.sku=${JSON.stringify(bomMap.sku)}`,
  Boolean(bomMap.sku)
);

// XLSX reading via workbookRows
const xlsxBuf = fs.readFileSync(xlsxPath);
const xlsxAB = xlsxBuf.buffer.slice(xlsxBuf.byteOffset, xlsxBuf.byteOffset + xlsxBuf.byteLength);
const wbRows = importRows.workbookRows(XLSX, xlsxAB);
record(
  "LZ-XLSX-01",
  "Leading zeros XLSX text cell",
  'A2="00123" (text), D2="0007" (text)',
  'Preserved as "00123" and "0007"',
  `SKU="${wbRows.rows[0].SKU}", Serial="${wbRows.rows[0]["Serial Number"]}"`,
  wbRows.rows[0].SKU === "00123" && wbRows.rows[0]["Serial Number"] === "0007"
);
record(
  "LZ-XLSX-02",
  "Leading zeros XLSX formatted numeric cell",
  'A3=123 fmt "00000", D3=7 fmt "0000"',
  'Preserved as "00123" and "0007" via raw:false',
  `SKU="${wbRows.rows[1].SKU}", Serial="${wbRows.rows[1]["Serial Number"]}"`,
  wbRows.rows[1].SKU === "00123" && wbRows.rows[1]["Serial Number"] === "0007"
);
record(
  "LZ-XLSX-03",
  "XLSX unformatted numeric cell",
  'A4=456 general, D4=9 general',
  'Coerced as string "456", "9" (Excel already dropped zeros if saved unformatted)',
  `SKU=${JSON.stringify(wbRows.rows[2].SKU)}, Serial=${JSON.stringify(wbRows.rows[2]["Serial Number"])}`,
  wbRows.rows[2].SKU === "456" && wbRows.rows[2]["Serial Number"] === "9"
);

// Nepali-only SKU generation
const nepaliSku = skuGenerator.makeSku({ name: "क्यामेरा लेन्स", category: "अन्य" }, new Set());
record(
  "UNI-SKU-01",
  "Nepali-only auto SKU",
  'name="क्यामेरा लेन्स", category="अन्य"',
  "Generates valid unique ASCII fallback SKU",
  nepaliSku,
  /^ACC-\d{3}$/.test(nepaliSku)
);

// 2b. Formula injection across csvSafeRow, buildInventoryCsv, exportItemsToExcel
const formulaPayloads = [
  '=HYPERLINK("http://evil.example","Click")',
  "+CMD|' /C calc'!A0",
  "-2+3",
  "@SUM(1+1)",
  "\t=1+1",
  "\r\n=1+1",
  "\n=1+1",
  " =1+1",
];
const safeChecks = formulaPayloads.map((p) => ({
  payload: JSON.stringify(p),
  safe: JSON.stringify(csvSafety.csvSafeText(p)),
  prefixed: csvSafety.csvSafeText(p).startsWith("'"),
}));
record(
  "CSV-INJ-01",
  "csvSafeText formula prefixes",
  "=HYPERLINK, +CMD, -2+3, @SUM, \\t=1+1, \\r\\n=1+1",
  "All 6 prefixed with single quote",
  safeChecks.slice(0, 6).map((x) => `${x.payload}->${x.safe}`).join("; "),
  safeChecks.slice(0, 6).every((x) => x.prefixed)
);
record(
  "CSV-INJ-02",
  "csvSafeText leading LF (\\n=1+1)",
  '"\\n=1+1"',
  "Prefixed with single quote",
  safeChecks[6].safe,
  safeChecks[6].prefixed
);
record(
  "CSV-INJ-03",
  "csvSafeText leading space ( =1+1)",
  '" =1+1"',
  "Neutralized (prefixed) or documented",
  safeChecks[7].safe,
  safeChecks[7].prefixed
);

const formulaItems = formulaPayloads.map((p, i) => ({
  id: `f-${i}`,
  sku: `FRM-0${i + 1}`,
  name: p,
  shortName: "",
  serial_number: "",
  cableLength: "",
  category: "Camera",
  qr_url: "",
  isPrinted: false,
  notes: p,
}));
const builtCsv = await exportUtils.buildInventoryCsv(formulaItems);
fs.writeFileSync(path.join(OUT_DIR, "exported-formula-check.csv"), builtCsv, "utf8");
const hasBomExport = builtCsv.charCodeAt(0) === 0xfeff;
record(
  "CSV-EXP-BOM",
  "buildInventoryCsv UTF-8 BOM",
  "Exported CSV with Unicode/Nepali items",
  "Contains UTF-8 BOM (\\uFEFF) for Excel Unicode decoding",
  `startsWithBOM=${hasBomExport}`,
  hasBomExport
);

// Round-trip CSV export -> import
const reParsed = Papa.parse(builtCsv, { header: true, skipEmptyLines: true });
const reMap = importUtils.autoMapHeaders(reParsed.meta.fields);
const reAnalysis = importUtils.analyzeImport({ rawData: reParsed.data, mapping: reMap, existingItems: [] });
const firstRoundTripName = reAnalysis.preparedRows[0]?.name;
record(
  "CSV-RT-01",
  "CSV export->import round-trip formula quote",
  'name="=HYPERLINK(...)" exported then reimported',
  "Leading apostrophe stripped on reimport OR documented",
  `reimported="${firstRoundTripName}"`,
  firstRoundTripName === formulaPayloads[0]
);
const reCheckLF = reParsed.data[6]?.["Item Name"];
record(
  "CSV-EXP-LF",
  "buildInventoryCsv \\n=1+1 cell",
  'name="\\n=1+1"',
  "Neutralized with leading apostrophe in CSV output",
  JSON.stringify(reCheckLF),
  typeof reCheckLF === "string" && reCheckLF.startsWith("'")
);

// Export to Excel using real exportItemsToExcel
const exportedXlsxPath = path.join(OUT_DIR, "exported-formula-check.xlsx");
const excelDone = await exportUtils.exportItemsToExcel(formulaItems, exportedXlsxPath);
const readBackWb = XLSX.readFile(exportedXlsxPath);
const readBackSheet = readBackWb.Sheets["Inventory"];
const excelCellB2 = readBackSheet["B2"]; // =HYPERLINK...
const excelCellB3 = readBackSheet["B3"]; // +CMD...
const excelCellB8 = readBackSheet["B8"]; // \n=1+1
record(
  "XLSX-INJ-01",
  "exportItemsToExcel formula-like strings",
  "=HYPERLINK, +CMD, -2+3, @SUM, \\t=1+1, \\r\\n=1+1, \\n=1+1",
  "Either sanitized via csvSafeRow or stored strictly as non-formula string cells (t='s', no .f)",
  `done=${excelDone}, B2={t:${excelCellB2?.t},v:${JSON.stringify(excelCellB2?.v)},f:${JSON.stringify(excelCellB2?.f)}}, B3={t:${excelCellB3?.t},v:${JSON.stringify(excelCellB3?.v)}}, B8={t:${excelCellB8?.t},v:${JSON.stringify(excelCellB8?.v)}}`,
  excelCellB2?.t === "s" && !excelCellB2?.f && typeof excelCellB2?.v === "string" && excelCellB2.v.startsWith("'")
);

// Verify whether xlsx XML itself contains formula <f> tag
record(
  "XLSX-INJ-02",
  "exportItemsToExcel sheet cell type (no .f formula)",
  "All 8 formula-like payloads written via XLSX.utils.json_to_sheet",
  "No cell has Excel formula property (.f)",
  [2, 3, 4, 5, 6, 7, 8, 9].map((r) => `B${r}:t=${readBackSheet[`B${r}`]?.t},f=${Boolean(readBackSheet[`B${r}`]?.f)}`).join(" "),
  [2, 3, 4, 5, 6, 7, 8, 9].every((r) => readBackSheet[`B${r}`]?.t === "s" && !readBackSheet[`B${r}`]?.f)
);

// 2c. Duplicates, blank SKUs, possible matches, bad quantities, bad copies, serialized copies > 1
const existingForDupes = [
  { id: "ex-1", sku: "CAM-01", name: "Sony FX3", category: "Camera", quantity: 2, isPrinted: true, qr_url: "https://babinrentals.com/products/sony-fx3", notes: "keep me" },
  { id: "ex-2", sku: "SER-EX", name: "Existing Serialized", category: "Camera", quantity: 1, serial_number: "SN-EXIST-99", isPrinted: false },
];
const parsedDupes = Papa.parse(dupesAndQtyCsv, { header: true, skipEmptyLines: true });
const dupeMap = importUtils.autoMapHeaders(parsedDupes.meta.fields);
const dupeAnalysis = importUtils.analyzeImport({ rawData: parsedDupes.data, mapping: dupeMap, existingItems: existingForDupes });
const bySku = (s) => dupeAnalysis.preparedRows.find((r) => r.raw?.SKU?.trim() === s || r.sku === s);
const byRow = (n) => dupeAnalysis.preparedRows.find((r) => r._rowNum === n);

record(
  "DUP-01",
  "Duplicate SKU case/whitespace variant",
  'Row1 "CAM-01", Row2 " cam-01 " (matches existing ex-1)',
  "Row1 selected update, Row2 duplicate unselected; summary.updateCount counts unique updates (1)",
  `row1._changeType=${byRow(1)._changeType}, row1._selected=${byRow(1)._selected}, row2._isDuplicateInFile=${byRow(2)._isDuplicateInFile}, row2._selected=${byRow(2)._selected}, summary.updateCount=${dupeAnalysis.summary.updateCount}, summary.duplicateInFileCount=${dupeAnalysis.summary.duplicateInFileCount}`,
  byRow(1)._selected === true && byRow(2)._selected === false && dupeAnalysis.summary.updateCount === 1
);
record(
  "DUP-02",
  "Duplicate blank-SKU rows matching library name",
  'Row3 & Row4 blank SKU, name="Sony FX3"',
  "Both get unique generated SKUs, flagged as possible match, left unselected",
  `row3={sku:${byRow(3).sku},gen:${byRow(3).skuGenerated},sel:${byRow(3)._selected},match:${JSON.stringify(byRow(3)._possibleMatchSkus)}}, row4={sku:${byRow(4).sku},sel:${byRow(4)._selected},match:${JSON.stringify(byRow(4)._possibleMatchSkus)}}, possibleMatchCount=${dupeAnalysis.summary.possibleMatchCount}`,
  byRow(3).sku !== byRow(4).sku && !byRow(3)._selected && !byRow(4)._selected && byRow(3)._possibleMatchSkus?.includes("CAM-01")
);

const qtyExpect = [
  ["QTY-ZERO", "0", "Rejected or preserved as 0 (not silently 1)"],
  ["QTY-NEG", "-5", "Rejected as invalid quantity"],
  ["QTY-DEC", "2.5", "Rejected or warned (not silently coerced to 1)"],
  ["QTY-TXT", "abc", "Rejected as invalid quantity"],
  ["QTY-COM", "1,200", "Normalized to '1200'"],
  ["QTY-OS", "3 units · 1 retired", "Normalized to '3'"],
  ["QTY-MTR", "120 metres", "Normalized to '1'"],
  ["QTY-0U", "0 units", "Rejected or preserved as 0 (not silently 1)"],
  ["QTY-501", "501", "Rejected (>500 max) or flagged"],
];
for (const [sku, rawVal, exp] of qtyExpect) {
  const row = dupeAnalysis.preparedRows.find((r) => r.sku === sku);
  const pass =
    sku === "QTY-COM" ? row?.quantity === "1200" :
    sku === "QTY-OS" ? row?.quantity === "3" :
    sku === "QTY-MTR" ? row?.quantity === "1" :
    row?._changeType === "invalid";
  record(`QTY-${sku.slice(4)}`, `Bad/special quantity "${rawVal}"`, `quantity="${rawVal}"`, exp, `_changeType=${row?._changeType}, quantity=${JSON.stringify(row?.quantity)}, labelCountFor=${tokens.labelCountFor(row)}`, pass);
}

for (const [sku, rawVal] of [["CPY-0", "0"], ["CPY-NEG", "-1"], ["CPY-DEC", "2.5"], ["CPY-501", "501"], ["CPY-TXT", "three"], ["CPY-005", "005"]]) {
  const row = bySku(sku);
  const pass = sku === "CPY-005" ? row?._copies === 5 && row?._changeType !== "invalid" : row?._changeType === "invalid";
  record(`CPY-${sku.slice(4)}`, `Copies "${rawVal}"`, `copies="${rawVal}"`, sku === "CPY-005" ? "Parsed as 5" : "Marked invalid", `_changeType=${row?._changeType}, _copies=${row?._copies}, _error=${JSON.stringify(row?._error)}`, pass);
}

const serNew = bySku("SER-NEW");
const serEx = bySku("SER-EX");
record(
  "SER-01",
  "Serialized new item copies > 1",
  'SER-NEW, copies=2, serial_number="SN-ABC-01"',
  "Marked invalid",
  `_changeType=${serNew?._changeType}, _error=${JSON.stringify(serNew?._error)}`,
  serNew?._changeType === "invalid"
);
record(
  "SER-02",
  "Serialized existing item blank incoming serial copies > 1",
  'SER-EX (existing serial SN-EXIST-99), copies=2, incoming serial=""',
  "Marked invalid",
  `_changeType=${serEx?._changeType}, _error=${JSON.stringify(serEx?._error)}`,
  serEx?._changeType === "invalid"
);

// 2d. Malformed QR URLs & parseQrPayload
const qrInputs = [
  ["QR-MAL-01", "https://babinrentals.com/items/%E0%A4%A", "Returns { valid: false, kind: 'malformed_url' } without throwing"],
  ["QR-XSS-01", "javascript:alert(1)", "Returns { valid: false, kind: 'unsafe_scheme' }"],
  ["QR-HTTP-01", "http://babinrentals.com/e/AbCd12345678", "Returns { valid: false, kind: 'unsafe_scheme' }"],
  ["QR-HOST-01", "https://babinrentals.com.evil.com/e/AbCd12345678", "Returns { valid: false, kind: 'hostile_origin' }"],
  ["QR-CRED-01", "https://user:pass@babinrentals.com/e/AbCd12345678", "Returns { valid: false, kind: 'unsafe_url' }"],
  ["QR-PROD-01", "https://babinrentals.com/products/fx3?sku=CAM-FX3-01", "Returns { valid: true, kind: 'legacy_url', sku: 'CAM-FX3-01' }"],
];
for (const [id, url, exp] of qrInputs) {
  let out;
  let threw = false;
  try {
    out = qrIdentity.parseQrPayload(url);
  } catch (err) {
    threw = true;
    out = { thrown: `${err.name}: ${err.message}` };
  }
  const pass =
    !threw &&
    (id === "QR-PROD-01" ? out.valid === true && out.sku === "CAM-FX3-01" : out.valid === false);
  record(id, "QR payload validation", url, exp, JSON.stringify(out), pass);
}

// Also test savedProductQrPayload & validateCustomQrUrl
record(
  "QR-SAVE-01",
  "savedProductQrPayload rejects non-/products/ and http",
  'qr_url="http://babinrentals.com/products/fx3" & "https://evil.com/products/fx3"',
  "Falls back to bare SKU",
  `http->${qrIdentity.savedProductQrPayload({ sku: "FX3", qr_url: "http://babinrentals.com/products/fx3" }, "t3")}; evil->${qrIdentity.savedProductQrPayload({ sku: "FX3", qr_url: "https://evil.com/products/fx3" }, "t3")}`,
  qrIdentity.savedProductQrPayload({ sku: "FX3", qr_url: "http://babinrentals.com/products/fx3" }, "t3") === "FX3" &&
    qrIdentity.savedProductQrPayload({ sku: "FX3", qr_url: "https://evil.com/products/fx3" }, "t3") === "FX3"
);

// 2e. ImportView sku-only reimport wiping existing qr_url (mirroring ImportView.jsx:347-360 verbatim)
const existingWithQr = [
  { id: "q-1", sku: "CAM-QR-1", name: "FX3", category: "Camera", quantity: 1, qr_url: "https://babinrentals.com/products/sony-fx3", isPrinted: true },
  { id: "q-2", sku: "CAM-QR-2", name: "A7S3", category: "Camera", quantity: 1, qr_url: "http://babinrentals.com/products/a7s3", isPrinted: false },
];
const reimportRaw = [{ SKU: "CAM-QR-1", "Item Name": "FX3 Updated", Category: "Camera" }, { SKU: "CAM-QR-2", "Item Name": "A7S3 Updated", Category: "Camera" }];
const reimportAnalysis = importUtils.analyzeImport({ rawData: reimportRaw, mapping: { sku: "SKU", name: "Item Name", category: "Category" }, existingItems: existingWithQr });
const simPrepared = (mode) =>
  reimportAnalysis.preparedRows.map((row) => {
    if (mode === "sku-only") return { ...row, qr_url: "" };
    if (row.qr_url) {
      const checked = qrIdentity.validateCustomQrUrl(row.qr_url);
      return checked.ok ? { ...row, qr_url: checked.url } : { ...row, qr_url: "" };
    }
    return row;
  });
const mergedSkuOnly = importUtils.mergeImportedItems({ existingItems: existingWithQr, preparedRows: simPrepared("sku-only") });
const mergedDual = importUtils.mergeImportedItems({ existingItems: existingWithQr, preparedRows: simPrepared("dual-purpose") });
record(
  "IMP-QR-WIPE-01",
  "sku-only reimport wipes existing qr_url (ImportView.jsx:348-349)",
  "Existing CAM-QR-1 has valid https qr_url; CSV omits qr_url column; qrLinkMode='sku-only'",
  "Existing qr_url preserved",
  `before="${existingWithQr[0].qr_url}", after="${mergedSkuOnly[0].qr_url}"`,
  mergedSkuOnly[0].qr_url === existingWithQr[0].qr_url
);
record(
  "IMP-QR-WIPE-02",
  "dual-purpose reimport wipes existing http qr_url (ImportView.jsx:351-354)",
  "Existing CAM-QR-2 has http:// qr_url; CSV omits qr_url column; qrLinkMode='dual-purpose'",
  "Untouched existing qr_url preserved (or explicitly warned before clearing)",
  `before="${existingWithQr[1].qr_url}", after="${mergedDual[1].qr_url}"`,
  mergedDual[1].qr_url === existingWithQr[1].qr_url
);

// 2f. ensureBulkQrIdentities conflict handling
let bulkDupErr = null;
try {
  qrIdentity.ensureBulkQrIdentities([
    { id: "a", sku: "A", qrToken: "AbCdEfGh1234" },
    { id: "b", sku: "B", qrToken: "AbCdEfGh1234" },
  ]);
} catch (e) {
  bulkDupErr = e.message;
}
let bulkUnitErr = null;
try {
  qrIdentity.ensureBulkQrIdentities([
    { id: "a", sku: "A", qrToken: "AbCdEfGh1234" },
    { id: "b", sku: "B", unitQrTokens: { "B-01": "AbCdEfGh1234" } },
  ]);
} catch (e) {
  bulkUnitErr = e.message;
}
let bulkRetiredErr = null;
try {
  qrIdentity.ensureBulkQrIdentities(
    [{ id: "a", sku: "A", qrToken: "AbCdEfGh1234" }],
    ["AbCdEfGh1234"]
  );
} catch (e) {
  bulkRetiredErr = e.message;
}
const bulkOnce = qrIdentity.ensureBulkQrIdentities([{ id: "a", sku: "A" }, { id: "b", sku: "B" }]);
const bulkTwice = qrIdentity.ensureBulkQrIdentities(bulkOnce.items);
record("QR-BULK-01", "ensureBulkQrIdentities duplicate item token", "Two items share AbCdEfGh1234", "Throws conflict error", bulkDupErr || "NO ERROR", Boolean(bulkDupErr));
record("QR-BULK-02", "ensureBulkQrIdentities item vs unitQrTokens collision", "item A qrToken matches item B unitQrTokens", "Throws conflict error", bulkUnitErr || "NO ERROR", Boolean(bulkUnitErr));
record("QR-BULK-03", "ensureBulkQrIdentities retired token collision", "item A holds retired token", "Throws conflict error", bulkRetiredErr || "NO ERROR", Boolean(bulkRetiredErr));
record("QR-BULK-04", "ensureBulkQrIdentities idempotency", "Run twice on 2 items", "Second run changed=false, identical tokens", `changed=${bulkTwice.changed}, same=${bulkOnce.items[0].qrToken === bulkTwice.items[0].qrToken}`, bulkTwice.changed === false && bulkOnce.items[0].qrToken === bulkTwice.items[0].qrToken);

// 2g. OS unit-label JSON import validation & read-only enforcement
const osValidText = JSON.stringify(osValidJson);
const osValidOut = osUnitImport.previewOsFile(osValidText, Buffer.byteLength(osValidText));
record(
  "OS-01",
  "OS unit import valid active + retired",
  "1 active unit, 1 RETIRED unit",
  "labels.length=1, skipped=1",
  `labels=${osValidOut.labels.length}, skipped=${osValidOut.skipped}`,
  osValidOut.labels.length === 1 && osValidOut.skipped === 1
);

const osRetiredEmptyStr = JSON.stringify({
  schema: "babin.unit-labels.v1",
  units: [{ ...osValidJson.units[0], retired_at: "" }],
});
const osEmptyOut = osUnitImport.previewOsFile(osRetiredEmptyStr, Buffer.byteLength(osRetiredEmptyStr));
record(
  "OS-02",
  "OS unit import retired_at='' (empty string)",
  'status="ACTIVE", retired_at=""',
  "Treated as active (empty string is not a timestamp)",
  `labels=${osEmptyOut.labels.length}, skipped=${osEmptyOut.skipped}`,
  osEmptyOut.labels.length === 1 && osEmptyOut.skipped === 0
);

const osCases = [
  ["OS-OVERSIZE", () => osUnitImport.previewOsFile("x".repeat(osUnitImport.MAX_FILE_BYTES + 1), osUnitImport.MAX_FILE_BYTES + 1), /oversized/i],
  ["OS-DUP-TAG", () => {
    const t = JSON.stringify({ schema: "babin.unit-labels.v1", units: [osValidJson.units[0], { ...osValidJson.units[0], unit_id: "u-003", asset_tag: "unit-001" }] });
    return osUnitImport.previewOsFile(t, Buffer.byteLength(t));
  }, /duplicate/i],
  ["OS-TAG-CODE", () => {
    const t = JSON.stringify({ schema: "babin.unit-labels.v1", units: [{ ...osValidJson.units[0], asset_tag: "CAM-FX3" }] });
    return osUnitImport.previewOsFile(t, Buffer.byteLength(t));
  }, /duplicate|ambiguous/i],
  ["OS-CROSS-CODE", () => {
    const t = JSON.stringify({
      schema: "babin.unit-labels.v1",
      units: [
        osValidJson.units[0],
        { ...osValidJson.units[0], unit_id: "u-003", asset_tag: "OTHER-CODE", asset_code: "UNIT-001" },
      ],
    });
    return osUnitImport.previewOsFile(t, Buffer.byteLength(t));
  }, /product code/i],
  ["OS-MISSING", () => {
    const t = JSON.stringify({ schema: "babin.unit-labels.v1", units: [{ unit_id: "u-1" }] });
    return osUnitImport.previewOsFile(t, Buffer.byteLength(t));
  }, /invalid/i],
  ["OS-TAG-119", () => {
    const t = JSON.stringify({ schema: "babin.unit-labels.v1", units: [{ ...osValidJson.units[0], asset_tag: "T".repeat(119) }] });
    return osUnitImport.previewOsFile(t, Buffer.byteLength(t));
  }, /118/i],
  ["OS-BATCH-501", () => {
    const units = Array.from({ length: 501 }, (_, i) => ({
      unit_id: `u-${i}`,
      product_id: "p-1",
      asset_tag: `TAG-${i}`,
      asset_code: "PROD-1",
      status: "ACTIVE",
      name: `Item ${i}`,
      category: "Camera",
    }));
    const t = JSON.stringify({ schema: "babin.unit-labels.v1", units });
    return osUnitImport.previewOsFile(t, Buffer.byteLength(t));
  }, /500/i],
];
for (const [id, fn, rx] of osCases) {
  let msg = "DID NOT THROW";
  let pass = false;
  try {
    fn();
  } catch (e) {
    msg = e.message;
    pass = rx.test(msg);
  }
  record(id, "OS unit import validation", id, `Throws matching ${rx}`, msg, pass);
}

// OS read-only enforcement
const osItem = osValidOut.labels[0];
const roChecks = [
  ["togglePreferredSize", () => libraryBatch.togglePreferredSize(osItem, "t3")],
  ["editCustomPreferredSize", () => libraryBatch.editCustomPreferredSize(osItem, null, "custom_rect_50x30")],
  ["quickEditMetadata", () => libraryBatch.quickEditMetadata(osItem, { name: "Hacked", category: "Camera", quantity: 1 })],
  ["appendLibraryBatch", () => libraryBatch.appendLibraryBatch([], [{ item: osItem, sizes: ["t3"], mode: "copies", quantities: { t3: 1 } }])],
];
const roResults = roChecks.map(([name, fn]) => {
  try {
    fn();
    return `${name}:ALLOWED`;
  } catch {
    return `${name}:BLOCKED`;
  }
});
record("OS-RO-01", "OS unit read-only enforcement", "4 mutating library helpers called on os-unit", "All 4 blocked", roResults.join(", "), roResults.every((r) => r.endsWith(":BLOCKED")));

// Legacy migration check
const legPayload = legacyMigration.readLegacyPayload(legacyJson);
const legPreview = legacyMigration.previewLegacyMigration({
  data: legPayload,
  items: [],
  queue: [],
  mappings: { t5: { w: 70, h: 35, target: "t2" } },
  includeQueue: true,
});
record(
  "LEG-01",
  "Legacy migration preview guards",
  "5 items (1 valid, 1 qty 501, 2 dup SKU, 1 os-unit), 2 queue lines (qty 2, qty 8)",
  "addedItems=1, held=4; qty 8 held",
  `addedItems=${legPreview.addedItems}, addedLines=${legPreview.addedLines}, t5Mapped=${legacyMigration.exactLegacyTemplate({ w: 70, h: 35, target: "t2" })}, itemStatuses=${legPreview.itemRows.map((r) => r.status).join(",")}, queueStatuses=${legPreview.queueRows.map((r) => r.status).join(",")}`,
  legPreview.addedItems === 1 && legPreview.queueRows[1].status === "held"
);

// Item units & serials checks
let unitQtyErr = null;
try {
  itemUnits.unitFieldsForCount({ id: "u1", sku: "U1", quantity: 1 }, 501);
} catch (e) {
  unitQtyErr = e.message;
}
record("UNIT-01", "unitFieldsForCount max 500 cap", "quantity=501", "Throws error", unitQtyErr || "NO ERROR", Boolean(unitQtyErr));

// Check matchesSearch equivalent on unit serials (code inspection verified; here confirm unitFieldsFor stores unit 2 serial in item.units[1].serial only)
const multiUnitFields = itemUnits.unitFieldsFor(
  { id: "m1", sku: "M1", quantity: 2, serial_number: "" },
  [{ id: "m1-u1", serial: "SN-U1" }, { id: "m1-u2", serial: "SN-U2" }]
);
record(
  "UNIT-02",
  "Multi-unit serial storage shape",
  "qty=2, unit1=SN-U1, unit2=SN-U2",
  "serial_number='' and serials in units[0..1].serial (not searched by LibraryView.matchesSearch!)",
  JSON.stringify(multiUnitFields),
  multiUnitFields.serial_number === "" && multiUnitFields.units[1].serial === "SN-U2"
);

// ------------------------------------------------------------
// 3. Performance Benchmarks (100 / 1,000 / 5,000 synthetic items)
// ------------------------------------------------------------
function genItems(n, sameModel = false) {
  const cats = ["Camera", "Lens", "Lighting", "Grip", "Audio", "Battery / Power", "Accessories"];
  return Array.from({ length: n }, (_, i) => ({
    id: `syn-${i}`,
    sku: `SYN-${String(i + 1).padStart(5, "0")}`,
    name: sameModel ? `Sony FX3 Body` : `Synthetic ${cats[i % cats.length]} Model${i}`,
    category: cats[i % cats.length],
    quantity: (i % 5) + 1,
    isPrinted: i % 2 === 0,
    needsReprint: i % 11 === 0,
    serial_number: i % 3 === 0 ? `SN${String(i).padStart(6, "0")}` : "",
    notes: `Synthetic note ${i} — परीक्षण`,
    qr_url: `https://babinrentals.com/products/syn-${i}`,
  }));
}

// Mirror LibraryView.jsx sortItems verbatim to measure real UI sort cost
const sortValueLib = (item, key) => {
  if (key === "qty") return tokens.labelCountFor(item);
  if (key === "status") return item.needsReprint ? 2 : item.isPrinted ? 1 : 0;
  if (key === "name") return String(item.name ?? "");
  if (key === "category") return String(item.category ?? "");
  return String(item.sku ?? "");
};
function sortItemsLibraryView(list, { key, dir }) {
  if (!key) return list;
  const sign = dir === "desc" ? -1 : 1;
  return list
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const x = sortValueLib(a.item, key);
      const y = sortValueLib(b.item, key);
      const order = typeof x === "number" ? x - y : x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" });
      if (order !== 0) return order * sign;
      if (key === "category") {
        const byName = String(a.item.name ?? "").localeCompare(String(b.item.name ?? ""), undefined, { numeric: true });
        if (byName !== 0) return byName;
      }
      return a.index - b.index;
    })
    .map(({ item }) => item);
}

function measure(fn) {
  if (globalThis.gc) globalThis.gc();
  const m0 = process.memoryUsage().heapUsed;
  const t0 = performance.now();
  const out = fn();
  const ms = performance.now() - t0;
  const m1 = process.memoryUsage().heapUsed;
  return { ms: Number(ms.toFixed(2)), heapDeltaMB: Number(((m1 - m0) / (1024 * 1024)).toFixed(2)), out };
}
async function measureAsync(fn) {
  if (globalThis.gc) globalThis.gc();
  const m0 = process.memoryUsage().heapUsed;
  const t0 = performance.now();
  const out = await fn();
  const ms = performance.now() - t0;
  const m1 = process.memoryUsage().heapUsed;
  return { ms: Number(ms.toFixed(2)), heapDeltaMB: Number(((m1 - m0) / (1024 * 1024)).toFixed(2)), out };
}

const bench = [];
for (const n of [100, 1000, 5000]) {
  const existing = genItems(Math.floor(n / 2));
  const rawNew = Array.from({ length: n }, (_, i) => ({
    SKU: i < Math.floor(n / 2) ? existing[i].sku : `NEW-${String(i).padStart(5, "0")}`,
    "Item Name": `Imported Gear ${i}`,
    Category: "Camera",
    Quantity: String((i % 4) + 1),
    Notes: `Note ${i}`,
  }));
  const mapping = { sku: "SKU", name: "Item Name", category: "Category", quantity: "Quantity", notes: "Notes" };

  const analyzeRes = measure(() => importUtils.analyzeImport({ rawData: rawNew, mapping, existingItems: existing }));
  const mergeRes = measure(() => importUtils.mergeImportedItems({ existingItems: existing, preparedRows: analyzeRes.out.preparedRows }));

  const itemsN = genItems(n);
  const sortLibRes = measure(() => librarySort.sortLibraryItems(itemsN, "name-asc"));
  const sortUiRes = measure(() => sortItemsLibraryView(itemsN, { key: "name", dir: "asc" }));

  const takenRes = measure(() => skuGenerator.takenSkus(itemsN));
  const sameModelItems = genItems(n, true);
  const blankSameModel = sameModelItems.map((it) => ({ ...it, sku: "" }));
  const makeSkuDiverseRes = measure(() => {
    const taken = new Set();
    for (let i = 0; i < n; i++) {
      const s = skuGenerator.makeSku({ name: `Model${i}`, category: "Camera" }, taken);
      taken.add(importUtils.normalizeSku(s));
    }
    return taken.size;
  });
  const makeSkuWorstRes = measure(() => skuGenerator.fillMissingSkus(blankSameModel, []));

  const bulkQrRes = measure(() => qrIdentity.ensureBulkQrIdentities(itemsN));
  const csvRes = await measureAsync(() => exportUtils.buildInventoryCsv(itemsN));

  // queueImportedCopies (capped at 10000 labels so use copies=1)
  const copyRowsRaw = itemsN.map((it, i) => ({
    SKU: it.sku,
    "Item Name": it.name,
    Category: it.category,
    Copies: "1",
  }));
  const copyAnalysis = importUtils.analyzeImport({
    rawData: copyRowsRaw,
    mapping: { sku: "SKU", name: "Item Name", category: "Category", copies: "Copies" },
    existingItems: itemsN,
  });
  const queueCopiesRes = measure(() => importCopies.queueImportedCopies([], copyAnalysis.preparedRows, itemsN, {}));

  bench.push({
    n,
    analyzeImport: { ms: analyzeRes.ms, heapDeltaMB: analyzeRes.heapDeltaMB },
    mergeImportedItems: { ms: mergeRes.ms, heapDeltaMB: mergeRes.heapDeltaMB },
    sortLibraryItems: { ms: sortLibRes.ms, heapDeltaMB: sortLibRes.heapDeltaMB },
    sortItemsLibraryView: { ms: sortUiRes.ms, heapDeltaMB: sortUiRes.heapDeltaMB },
    takenSkus: { ms: takenRes.ms, heapDeltaMB: takenRes.heapDeltaMB },
    makeSkuDiverse: { ms: makeSkuDiverseRes.ms, heapDeltaMB: makeSkuDiverseRes.heapDeltaMB },
    fillMissingSkusSameModel: { ms: makeSkuWorstRes.ms, heapDeltaMB: makeSkuWorstRes.heapDeltaMB },
    ensureBulkQrIdentities: { ms: bulkQrRes.ms, heapDeltaMB: bulkQrRes.heapDeltaMB },
    buildInventoryCsv: { ms: csvRes.ms, heapDeltaMB: csvRes.heapDeltaMB, bytes: csvRes.out.length },
    queueImportedCopies: { ms: queueCopiesRes.ms, heapDeltaMB: queueCopiesRes.heapDeltaMB, added: queueCopiesRes.out.added },
  });
}

// Verify PR #92 vs main f621d49 module behavior is identical (diff was empty on these files)
const summary = {
  timestamp: new Date().toISOString(),
  node: process.version,
  mainCommit: "f621d49",
  pr92Commit: "d60d2e2",
  edgeCaseCount: results.length,
  failedEdgeCases: results.filter((r) => !r.pass).map((r) => r.id),
  results,
  bench,
};

fs.writeFileSync(path.join(OUT_DIR, "audit-results.json"), JSON.stringify(summary, null, 2), "utf8");
console.log("EDGE CASES:", results.length, "FAILED:", summary.failedEdgeCases.length, summary.failedEdgeCases.join(", "));
console.log("BENCH:", JSON.stringify(bench, null, 2));

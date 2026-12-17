// Audit harness (evidence only). Run: npx vitest run --root <worktree> <this file>

import fs from "node:fs";
import path from "node:path";
const WT = "C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad/audit-main-wt";
const OUT = "C:/Users/use/Documents/GitHub/babin-sticker-studio/fable-audit/evidence/library/logic-results.json";
const imp = (p) => import(/* @vite-ignore */ "file:///" + WT + "/" + p);

test("library/import logic audit", async () => {
  const { analyzeImport, mergeImportedItems, normalizeQuantity, parseCopies, autoMapHeaders } = await imp("src/utils/importUtils.js");
  const { parsePastedRows } = await imp("src/utils/importRows.js");
  const { buildInventoryCsv } = await imp("src/utils/exportUtils.js");
  const { getEquipmentType, suggestTemplate } = await imp("src/config/tokens.js");
  const { mergeBackupData, validateBackupPayload } = await imp("src/utils/backupUtils.js");
  const { ensureBulkQrIdentities } = await imp("src/utils/qrIdentity.js");
  const Papa = (await imp("node_modules/papaparse/papaparse.js")).default;
  const R = {};

  // 1 quantities
  R.normalizeQuantity = Object.fromEntries(["", "0", "-5", "abc", "2.5", "1e5", "1,000", "99999999999999999999", "3 units · 1 retired", "120 metres", " 7 ", "007", "5 pcs", "+3"].map((v) => [v, normalizeQuantity(v)]));
  R.parseCopies = Object.fromEntries(["", "0", "-1", "2.5", "500", "501", "three", "007", "1e2", " 3 "].map((v) => [v, parseCopies(v)]));

  // 2 header auto-mapping
  R.autoMap = {
    standard: autoMapHeaders(["Item Name", "SKU", "Category", "Quantity", "Serial Number", "QR URL", "Notes", "Copies"]),
    booqable: autoMapHeaders(["name", "product_type", "sku", "quantity", "id", "description", "stock_identifier", "available"]),
    babinOs: autoMapHeaders(["Equipment", "Asset Code", "Stock", "Category"]),
    variants: autoMapHeaders(["Product Name", "Item", "Title", "Code", "Barcode", "Qty", "Serial", "Serial No", "S/N", "Type", "Link", "Description"]),
    bomHeader: autoMapHeaders(["\uFEFFItem Name", "SKU"]),
    spaced: autoMapHeaders([" Item Name ", "sku ", "CATEGORY"]),
    both: autoMapHeaders(["name", "Item Name", "sku", "SKU / Item Code"]),
  };

  // 3 category detection
  const names = ["C-Stand 40in", "Sandbag 15lb", "Atomos Ninja V Monitor", "SmallHD 7in Monitor", "HDMI Cable 2m", "Pelican 1510 Case", "DJI RS3 Gimbal", "Widget Zorblax", "Sony FX6", "V-Mount Battery 98Wh", "Handheld Rig", "ND Filter 0.9", "Canon EF 50mm", "Rode NTG3", "Teradek Bolt 500 TX", "XLR 5m", "Blackmagic Pocket 6K", "SD Card 128GB", "Second Hand Tripod", "Extension Cord 10m", "Sennheiser G4 Wireless Lav"];
  R.categoryFromNameWhenBlank = Object.fromEntries(names.map((n) => [n, getEquipmentType("Other", n)]));
  R.categoryGiven = Object.fromEntries([["Monitor", "SmallHD 702"], ["Camera", "Sony FX6"], ["Lens", "Canon 50"], ["Drones", "DJI Mavic 3"], ["Zorblax", "Widget"], ["Battery", "BP-U60"], ["Cable", "SDI 3m"], ["Case", "Pelican"], ["monitor", "x"]].map(([c, n]) => [`${c} | ${n}`, { type: getEquipmentType(c, n), tpl: suggestTemplate(c, n) }]));

  // 4 analyze basic edge rows
  const lib = [
    { id: "a1", sku: "00123", name: "Sony FX6 Body", category: "Camera", serial_number: "000456", qr_url: "https://babinrentals.com/items/00123", qrToken: "7Kp4mN9xQ2aB", isPrinted: true, notes: "keep me", customField: "x", quantity: "2", preferredTemplates: ["t3"], needsReprint: false },
    { id: "a2", sku: "cam-a7s3", name: "Sony A7S III", category: "Camera", isPrinted: true, qr_url: "http://legacy.example/a7s3" },
    { id: "a3", sku: "LGT-001", name: "Aputure 300d", category: "Lighting", qr_url: "https://shop.example/custom/300d" },
  ];
  const mapping = { name: "Item Name", sku: "SKU", category: "Category", quantity: "Quantity", serial_number: "Serial", qr_url: "URL", notes: "Notes" };
  const rows = [
    { "Item Name": "Sony FX6 Body (renamed)", SKU: "00123", Category: "Camera", Quantity: "", Serial: "", URL: "", Notes: "" },
    { "Item Name": "Sony A7S III", SKU: "CAM-A7S3", Category: "Camera", Quantity: "", Serial: "", URL: "", Notes: "" },
    { "Item Name": "Sony A7S III dup-case", SKU: "Cam-A7S3", Category: "Camera", Quantity: "", Serial: "", URL: "", Notes: "" },
    { "Item Name": "Battery NP-F970", SKU: "BAT-1", Category: "", Quantity: "0", Serial: "", URL: "javascript:alert(1)", Notes: "=HYPERLINK(\"http://x\",\"y\")" },
    { "Item Name": "Battery NP-F970", SKU: "BAT-2", Category: "", Quantity: "-5", Serial: "", URL: "http://insecure.example/x", Notes: "+cmd" },
    { "Item Name": "Battery NP-F970", SKU: "BAT-3", Category: "", Quantity: "abc", Serial: "", URL: "not a url", Notes: "" },
    { "Item Name": "Battery NP-F970", SKU: "BAT-4", Category: "", Quantity: "99999999999999999999", Serial: "", URL: "https://x.example/" + "a".repeat(3000), Notes: "" },
    { "Item Name": "FX3 unit", SKU: "FX3", Category: "Camera", Quantity: "1", Serial: "SN-A", URL: "", Notes: "" },
    { "Item Name": "FX3 unit", SKU: "FX3", Category: "Camera", Quantity: "1", Serial: "SN-B", URL: "", Notes: "" },
    { "Item Name": "", SKU: "NONAME", Category: "", Quantity: "", Serial: "", URL: "", Notes: "" },
    { "Item Name": "Aputure 300d", SKU: "", Category: "", Quantity: "", Serial: "", URL: "", Notes: "" },
  ];
  const a = analyzeImport({ rawData: rows, mapping, existingItems: lib });
  R.analyze = { summary: a.summary, rows: a.preparedRows.map((r) => ({ row: r._rowNum, sku: r.sku, name: r.name, type: r._changeType, sel: r._selected, dup: r._isDuplicateInFile, sub: r._isSubsequentDuplicate, qty: r.quantity, cat: r.category, err: r._error, changes: r._fieldChanges, qr: (r.qr_url || "").slice(0, 60), serial: r.serial_number, pm: r._possibleMatchSkus, id: r.id })) };

  // 5 reimport integrity per QR mode (replicates ImportView.confirmImport lines 346-361)
  const { validateCustomQrUrl } = await imp("src/utils/qrIdentity.js");
  const confirm = (preview, items, mode) => {
    const p = preview.map((row) => {
      if (mode === "sku-only") return { ...row, qr_url: "" };
      if (row.qr_url) { const c = validateCustomQrUrl(row.qr_url); return c.ok ? { ...row, qr_url: c.url } : { ...row, qr_url: "" }; }
      return row;
    });
    const base = mergeImportedItems({ existingItems: items, preparedRows: p });
    return mode === "dual-purpose" ? ensureBulkQrIdentities(base).items : base;
  };
  const same = [
    { "Item Name": "Sony FX6 Body", SKU: "00123" }, { "Item Name": "Sony A7S III", SKU: "cam-a7s3" }, { "Item Name": "Aputure 300d", SKU: "LGT-001" },
  ];
  R.reimportIdentical = {};
  for (const mode of ["dual-purpose", "keep-mapped", "sku-only"]) {
    const an = analyzeImport({ rawData: same, mapping: { name: "Item Name", sku: "SKU" }, existingItems: lib });
    const out = confirm(an.preparedRows, lib, mode);
    R.reimportIdentical[mode] = { types: an.preparedRows.map((r) => r._changeType), before: lib.map((i) => ({ sku: i.sku, qr_url: i.qr_url, qrToken: i.qrToken })), after: out.map((i) => ({ id: i.id, sku: i.sku, name: i.name, qr_url: i.qr_url, qrToken: i.qrToken, isPrinted: i.isPrinted, notes: i.notes, customField: i.customField, preferredTemplates: i.preferredTemplates })) };
  }
  // sku case change on re-import
  const an2 = analyzeImport({ rawData: [{ "Item Name": "Sony A7S III", SKU: "CAM-A7S3" }], mapping: { name: "Item Name", sku: "SKU" }, existingItems: lib });
  R.skuCaseReimport = an2.preparedRows.map((r) => ({ type: r._changeType, sku: r.sku, changes: r._fieldChanges }));

  // 6 paste parsing
  const pasteCases = {
    tab: "Item Name\tSKU\tSerial\nSony FX3\t00123\t000456\n",
    semicolon: "Item Name;SKU\nSony FX3;00123\n",
    comma_quoted: 'Item Name,SKU,Notes\n"Lens, 24-70mm ""Art""",L-1,"line1\nline2"\n',
    crlf: "Item Name,SKU\r\nSony FX3,00123\r\n",
    bom: "\uFEFFItem Name,SKU\nSony FX3,00123\n",
    headerOnly: "Item Name,SKU\n",
    empty: "   \n",
    single_col: "Item Name\nSony FX3\nSony FX6\n",
    dupHeaders: "Item Name,SKU,SKU\nSony FX3,A1,B2\n",
    ragged: "Item Name,SKU\nSony FX3,A1,EXTRA,MORE\nOnlyName\n",
    devanagari: "Item Name\tSKU\nक्यामेरा सोनी\tNP-001\nCafé Lumière 🎥\tNP-002\n",
    pipe: "Item Name|SKU\nSony FX3|A1\n",
  };
  R.paste = Object.fromEntries(Object.entries(pasteCases).map(([k, v]) => { const p = parsePastedRows(v); return [k, p.error ? { error: p.error } : { headers: p.headers, rows: p.rows, auto: autoMapHeaders(p.headers) }]; }));
  // file-mode Papa (string) to see errors array is ignored
  const ragged = Papa.parse(pasteCases.ragged, { header: true, skipEmptyLines: true });
  R.papaRaggedErrors = ragged.errors;
  R.papaDupHeaders = Papa.parse(pasteCases.dupHeaders, { header: true, skipEmptyLines: true }).meta;
  const unterminated = Papa.parse('Item Name,SKU\n"Sony FX3,A1\nSony FX6,A2\nSony FX9,A3\n', { header: true, skipEmptyLines: true });
  R.papaUnterminatedQuote = { data: unterminated.data, errors: unterminated.errors };

  // 7 export safety + round trip
  const exItems = [
    { sku: "00123", name: "=HYPERLINK(\"http://evil.example\",\"click\")", category: "Camera", notes: "@SUM(A1)", serial_number: "000456" },
    { sku: "+1DIOP", name: "+1 Diopter 4x5.65", category: "Lens", notes: "-6dB pad" },
    { sku: "-ND6", name: "-2 Stop ND, \"Glass\"", category: "Lens", notes: "line1\nline2" },
    { sku: "NP-1", name: "क्यामेरा Café 🎥", category: "Camera", notes: " =1+1" },
    { sku: "T1", name: "\t=1+1", category: "Other", notes: "a,b;c" },
  ];
  const csv = await buildInventoryCsv(exItems);
  fs.writeFileSync(path.join(path.dirname(OUT), "export-sample.csv"), csv);
  const back = Papa.parse(csv, { header: true, skipEmptyLines: true });
  const rt = analyzeImport({ rawData: back.data, mapping: autoMapHeaders(back.meta.fields), existingItems: exItems.map((i, n) => ({ id: "e" + n, ...i })) });
  R.exportRoundTrip = { csv, hasBom: csv.charCodeAt(0) === 0xfeff, autoMap: autoMapHeaders(back.meta.fields), summary: rt.summary, rows: rt.preparedRows.map((r) => ({ sku: r.sku, type: r._changeType, changes: r._fieldChanges })) };

  // 8 backup merge
  const cur = [{ id: "a1", sku: "00123", name: "Local name", isPrinted: true, qrToken: "7Kp4mN9xQ2aB", notes: "local", preferredTemplates: ["t3"] }];
  const bk = { items: [{ id: "zz", sku: "00123", name: "Backup name", isPrinted: false, qrToken: "ZZZZZZZZ9999", notes: "", preferredTemplates: ["t1"] }, { id: "n1", sku: "NEW-1", name: "New" }], queue: [], settings: {} };
  const mg = mergeBackupData({ currentItems: cur, currentQueue: [], currentSettings: {}, backupData: bk });
  R.backupMerge = mg.items;
  R.backupValidate = { ok: validateBackupPayload({ version: 1, items: bk.items, queue: [], settings: {} }, 100), noItems: validateBackupPayload({}, 10), dupIds: validateBackupPayload({ items: [{ id: "x", sku: "A", name: "a" }, { id: "x", sku: "B", name: "b" }] }, 10), badItem: validateBackupPayload({ items: [{ foo: 1 }, null, "str"] }, 10) };

  // 9 analyze timing at 5000 (pure logic)
  const big = Array.from({ length: 5000 }, (_, i) => ({ "Item Name": `Synthetic Light ${i}`, SKU: `SYN-${String(i).padStart(5, "0")}`, Category: "Lighting" }));
  const libBig = big.map((r, i) => ({ id: "L" + i, sku: r.SKU, name: r["Item Name"], category: "Lighting" }));
  const t = [];
  for (let k = 0; k < 3; k++) { const s = performance.now(); analyzeImport({ rawData: big, mapping: { name: "Item Name", sku: "SKU", category: "Category" }, existingItems: libBig }); t.push(+(performance.now() - s).toFixed(1)); }
  const t2 = [];
  const noSku = big.map((r) => ({ "Item Name": r["Item Name"], Category: "Lighting" }));
  for (let k = 0; k < 3; k++) { const s = performance.now(); analyzeImport({ rawData: noSku, mapping: { name: "Item Name", category: "Category" }, existingItems: [] }); t2.push(+(performance.now() - s).toFixed(1)); }
  R.analyzeMs5000 = { withSkuAgainst5000Library: t, blankSkuGenerated: t2 };

  fs.writeFileSync(OUT, JSON.stringify(R, null, 2));
}, 120000);

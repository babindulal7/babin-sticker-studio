import { uid, getEquipmentType, labelCountFor } from "../config/tokens.js";
import { serializedCopiesError } from "./serialUnits.js";
import { makeSku } from "./skuGenerator.js";
import { createUnitCodeRegistry, unitFieldsForCount } from "./itemUnits.js";

export const APP_FIELDS = [
  { key: "name", label: "Item Name", required: true },
  { key: "shortName", label: "Short Name", required: false },
  { key: "category", label: "Category", required: true },
  { key: "subcategory", label: "Subcategory", required: false },
  // Optional: a row with no SKU gets one made by the app (see skuGenerator.js).
  { key: "sku", label: "SKU / Item Code", required: false },
  { key: "quantity", label: "Quantity", required: false },
  { key: "serial_number", label: "Serial Number", required: false },
  { key: "cableLength", label: "Cable Length", required: false },
  { key: "qr_url", label: "QR URL", required: false },
  { key: "department", label: "Department", required: false },
  { key: "notes", label: "Notes", required: false },
  { key: "software_id", label: "Software ID", required: false },
  { key: "status", label: "Status", required: false },
];

// The copies column is not an item field. It sets how many labels each row prints, so it never reaches the item.
export const COPIES_FIELD = { key: "copies", label: "Copies to print", required: false };
export const MAX_IMPORT_COPIES = 500;
const COPIES_HEADERS = new Set(["copies", "copy", "printcopies", "copiestoprint"]);
const LINK_HEADERS = new Set([
  "link",
  "links",
  "url",
  "qrurl",
  "qrlink",
  "producturl",
  "productlink",
  "website",
  "websitelink",
  "equipmenturl",
  "equipmentlink",
]);

export const BOOQABLE_AUTO = {
  name: "name",
  product_type: "category",
  sku: "sku",
  quantity: "quantity",
  id: "software_id",
  description: "notes",
  stock_identifier: "serial_number",
  available: "status",
};

// Columns of the Babin Rentals OS inventory export (Inventory > Export). Its asset code is the code
// the OS scans, so it becomes the label's SKU and both systems read the same code.
export const BABIN_OS_AUTO = {
  equipment: "name",
  "asset code": "sku",
  stock: "quantity",
  category: "category",
};

/**
 * Number of labels for a quantity cell. Plain numbers and the OS's "3 units · 1 retired" give the
 * live unit count; stock kept by measure ("120 metres") is one item and gets one label.
 */
export function normalizeQuantity(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const m = raw.match(/^(\d[\d,]*)(?:\s*(units?|pcs|pieces?|nos?\.?))?(?:\s*[·;(].*)?$/i);
  if (m) {
    const count = parseInt(m[1].replace(/,/g, ""), 10);
    // Zero is not a count. It is returned as typed so the row is refused, not turned into one label.
    return count >= 1 ? String(count) : raw;
  }
  // A fraction, an exponent, a sign or no number at the start is not a whole count. Return it as typed so the row
  // is refused rather than changed (2.5 became 1, -5 and abc were kept as typed).
  if (/^\d+\.\d/.test(raw) || /^[-+]?\d[\d.,]*(?:e[-+]?\d+)?$/i.test(raw) || !/^\d/.test(raw)) return raw;
  // Stock kept by measure ("120 metres") is one item and gets one label.
  return "1";
}

/** A quantity cell after normalizeQuantity: blank (no quantity given) or a whole count from 1 to MAX_IMPORT_COPIES. */
export function isWholeQuantity(value) {
  if (value === "") return true;
  return /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= MAX_IMPORT_COPIES;
}

/**
 * Copies to print from one cell. A blank cell prints one label. Otherwise the cell must be a whole number from 1 to
 * MAX_IMPORT_COPIES, so "2.5" or "three" is reported rather than guessed. Returns { copies } or { error }.
 */
export function parseCopies(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return { copies: 1 };
  const copies = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!(copies >= 1 && copies <= MAX_IMPORT_COPIES)) {
    const shown = raw.length > 20 ? `${raw.slice(0, 19)}…` : raw;
    return { error: `Copies must be a whole number from 1 to ${MAX_IMPORT_COPIES}, not "${shown}".` };
  }
  return { copies };
}

/**
 * Normalizes SKU for stable, case-insensitive comparison
 */
export function normalizeSku(sku) {
  if (sku == null) return "";
  return String(sku).trim().toUpperCase();
}

/**
 * Automatically maps incoming spreadsheet headers to application fields
 */
export function autoMapHeaders(hdrs = []) {
  const m = {};
  hdrs.forEach((h) => {
    const hl = h.toLowerCase().replace(/[\s_-]/g, "");
    APP_FIELDS.forEach((f) => {
      const fl = f.key.replace(/_/g, "");
      if (hl === fl || hl === f.label.toLowerCase().replace(/[\s/]/g, "")) {
        m[f.key] = h;
      }
    });
    const cleanSnake = h
      .toLowerCase()
      .trim()
      .replace(/[\s-]+/g, "_");
    if (BOOQABLE_AUTO[cleanSnake]) m[BOOQABLE_AUTO[cleanSnake]] = h;
    if (BOOQABLE_AUTO[h.toLowerCase()]) m[BOOQABLE_AUTO[h.toLowerCase()]] = h;
    if (BOOQABLE_AUTO[h]) m[BOOQABLE_AUTO[h]] = h;
    const os = BABIN_OS_AUTO[h.toLowerCase().trim()];
    if (os && !m[os]) m[os] = h;
    if (COPIES_HEADERS.has(hl) && !m.copies) m.copies = h;
    if (LINK_HEADERS.has(hl) && !m.qr_url) m.qr_url = h;
  });
  return m;
}

/**
 * Analyzes an import dataset against the existing inventory.
 * Enforces:
 * 1. Preservation of existing IDs and isPrinted status.
 * 2. Protection against overwriting valid values with empty cells.
 * 3. Detection of duplicates within the file itself.
 * 4. Transparent diffing: new vs update vs unchanged vs invalid.
 */
export function analyzeImport({ rawData = [], mapping = {}, existingItems = [] }) {
  // Index existing items by normalized SKU
  const existingMap = new Map();
  existingItems.forEach((item) => {
    const key = normalizeSku(item.sku);
    if (key) existingMap.set(key, item);
  });

  // An item with a serial number is one physical unit, so a row that asks for more than one copy of it is refused. The
  // serial is the row's, or the one the existing item keeps when the row leaves it blank.
  const serialCopiesRefusal = (row, rawSku, copies) => {
    if (!(copies > 1)) return null;
    const incomingSerial = mapping.serial_number ? String(row[mapping.serial_number] ?? "").trim() : "";
    const existing = existingMap.get(normalizeSku(rawSku));
    const serial = incomingSerial || String(existing?.serial_number ?? "").trim();
    return serializedCopiesError({ sku: rawSku, serial_number: serial }, copies);
  };

  // Only rows that will be imported count as duplicates. A row with no name, or with a bad copies cell or quantity, is reported
  // as invalid, so it cannot be the other half of a duplicate.
  const skuCountsInFile = new Map();
  rawData.forEach((row) => {
    const col = mapping.sku;
    const rawSku = col ? String(row[col] || "").trim() : "";
    const norm = normalizeSku(rawSku);
    const hasName = Boolean(mapping.name && String(row[mapping.name] ?? "").trim());
    const copiesCell = mapping.copies ? parseCopies(row[mapping.copies]) : { copies: null };
    const copiesOk = !copiesCell.error && !serialCopiesRefusal(row, rawSku, copiesCell.copies);
    const quantityOk = isWholeQuantity(
      normalizeQuantity(mapping.quantity && row[mapping.quantity] != null ? String(row[mapping.quantity]).trim() : "")
    );
    if (norm && hasName && copiesOk && quantityOk) {
      skuCountsInFile.set(norm, (skuCountsInFile.get(norm) || 0) + 1);
    }
  });

  // Rows with no SKU get a new SKU made by the app, unique against the library and every SKU in the file. A name
  // is never taken as an item's identity: a blank-SKU row is always a new item, so it cannot overwrite a library
  // item, take over its print history or change its identifiers. When its name is already in the library, the row
  // is shown as a possible match and left unticked, so importing the same sheet again adds nothing unless the
  // user ticks it. SKUs are made only for rows that pass every check, in file order, so a bad row never shifts
  // the SKU a later row gets.
  const nameKey = (name) =>
    String(name ?? "")
      .trim()
      .toLowerCase();
  const libraryByName = new Map();
  existingItems.forEach((item) => {
    const key = nameKey(item?.name);
    const sku = String(item?.sku ?? "").trim();
    if (!key || !sku) return;
    if (!libraryByName.has(key)) libraryByName.set(key, []);
    libraryByName.get(key).push(sku);
  });
  // Every SKU in use, and every unit code of an item with several units: the library's items, then the file's explicit
  // rows, then each made SKU as it is made. A made SKU must avoid all of them, and a made item needs its own unit codes
  // free too (unit 2 of CAM-FX3-01 is CAM-FX3-02). Codes are checked by number, so a stored quantity costs nothing.
  const taken = createUnitCodeRegistry(existingItems);
  // The units an explicit row gives its item: its quantity when that is a whole count, otherwise one.
  const rowUnits = (row) => {
    const quantity = normalizeQuantity(
      mapping.quantity && row[mapping.quantity] != null ? String(row[mapping.quantity]).trim() : ""
    );
    return isWholeQuantity(quantity) && quantity ? quantity : "1";
  };
  rawData.forEach((row) => {
    const sku = mapping.sku ? row[mapping.sku] : "";
    if (normalizeSku(sku)) taken.addItem({ sku, quantity: rowUnits(row) });
  });
  // One cursor for the whole file: each made SKU's number is remembered per base, so a file of many rows with
  // no SKU does not rescan from 01 for every row (the search was quadratic in the number of rows).
  const skuCursor = new Map();
  const makeRowSku = (row, quantity) => {
    const name = String(row[mapping.name] ?? "").trim();
    const category = mapping.category ? String(row[mapping.category] ?? "").trim() : "";
    const sku = makeSku({ name, category, quantity }, taken, skuCursor);
    taken.addItem({ sku, quantity });
    return sku;
  };

  const preparedRows = [];
  const invalidRows = [];
  const duplicateRows = [];
  // Rows that import, but not the change they ask for (a quantity the Library would refuse to lower).
  const warnings = [];
  const seenSkusInFile = new Set();

  let newCount = 0;
  let updateCount = 0;
  let unchangedCount = 0;
  let possibleMatchCount = 0;

  rawData.forEach((row, idx) => {
    const rowNum = idx + 1;
    const incoming = {};

    APP_FIELDS.forEach((f) => {
      const col = mapping[f.key];
      incoming[f.key] = col && row[col] != null ? String(row[col]).trim() : "";
    });
    incoming.quantity = normalizeQuantity(incoming.quantity);

    // Check required fields. A blank SKU is made only after the row passes its other checks.
    const missingName = !incoming.name;
    const copiesCell = mapping.copies ? parseCopies(row[mapping.copies]) : { copies: null };
    const serialError = copiesCell.error ? null : serialCopiesRefusal(row, incoming.sku, copiesCell.copies);
    const quantityError = isWholeQuantity(incoming.quantity)
      ? null
      : `Quantity "${incoming.quantity}" must be a whole number from 1 to ${MAX_IMPORT_COPIES}`;
    const skuGenerated = !incoming.sku && !missingName && !copiesCell.error && !serialError && !quantityError;
    // A made SKU has no number left when every number of its base is taken (a library item can store a quantity that
    // covers them all). The row is refused for that reason, and the rest of the file still imports.
    let skuError = null;
    if (skuGenerated) {
      try {
        incoming.sku = makeRowSku(row, incoming.quantity);
      } catch (err) {
        if (err?.code !== "NO_FREE_SKU") throw err;
        skuError = `${err.message}. Enter a SKU for this row.`;
      }
    }
    const rawSku = incoming.sku;
    const normSku = normalizeSku(rawSku);
    const possibleMatches = skuGenerated ? libraryByName.get(nameKey(incoming.name)) || [] : [];

    if (missingName || !rawSku || copiesCell.error || serialError || quantityError || skuError) {
      let errorMsg = `Row ${rowNum}: ${copiesCell.error || serialError || quantityError || skuError}`;
      if (!rawSku && !copiesCell.error && !serialError && !quantityError && !skuError) {
        errorMsg = `Row ${rowNum}: Missing SKU`;
      }
      if (missingName) errorMsg = `Row ${rowNum}: Missing Item Name`;
      const invalidEntry = {
        _rowNum: rowNum,
        _error: errorMsg,
        _changeType: "invalid",
        _selected: false,
        name: incoming.name || "[Unnamed Item]",
        sku: incoming.sku || `ITEM-${String(rowNum).padStart(3, "0")}`,
        category: incoming.category || "Other",
        raw: row,
      };
      invalidRows.push(invalidEntry);
      preparedRows.push(invalidEntry);
      return;
    }

    const isFirstOccurrence = !seenSkusInFile.has(normSku);
    seenSkusInFile.add(normSku);

    const isDuplicateInFile = (skuCountsInFile.get(normSku) || 0) > 1;
    if (isDuplicateInFile) {
      duplicateRows.push({ rowNum, sku: rawSku, isFirstOccurrence });
    }

    const existing = existingMap.get(normSku);

    if (!existing) {
      // BRAND NEW ITEM
      if (possibleMatches.length) {
        possibleMatchCount++;
      } else if (isFirstOccurrence) {
        newCount++;
      }
      const newItem = {
        id: uid(),
        ...incoming,
        category: incoming.category || getEquipmentType("Other", incoming.name),
        quantity: incoming.quantity || "1",
        qr_url: incoming.qr_url || "",
        isPrinted: false,
        _changeType: "new",
        _selected: isFirstOccurrence, // Default unselect subsequent duplicate rows
        _isDuplicateInFile: isDuplicateInFile,
        _isSubsequentDuplicate: !isFirstOccurrence,
        _fieldChanges: {},
        _rowNum: rowNum,
        _copies: copiesCell.copies,
        ...(skuGenerated ? { skuGenerated: true } : {}),
        // Same name as a library item: may be that item again, so it is only added when the user ticks it.
        ...(possibleMatches.length ? { _possibleMatchSkus: possibleMatches, _selected: false } : {}),
      };
      preparedRows.push(newItem);
    } else {
      // MATCHING EXISTING ITEM: Safe Merge
      const fieldChanges = {};
      let hasChanges = false;

      // Merged item preserves existing identity and flags
      const merged = {
        ...existing, // Keeps existing ID, isPrinted, and unmapped/custom attributes
        _changeType: "unchanged",
        _selected: isFirstOccurrence, // Default unselect subsequent duplicate rows
        _isDuplicateInFile: isDuplicateInFile,
        _isSubsequentDuplicate: !isFirstOccurrence,
        _rowNum: rowNum,
        _fieldChanges: {},
        _copies: copiesCell.copies,
      };

      APP_FIELDS.forEach((f) => {
        const key = f.key;
        const incomingVal = incoming[key];
        const existingVal = existing[key] != null ? String(existing[key]).trim() : "";

        // Only update if incoming is mapped and non-empty
        if (incomingVal !== "" && incomingVal !== existingVal) {
          fieldChanges[key] = { from: existingVal, to: incomingVal };
          merged[key] = incomingVal;
          hasChanges = true;
        }
      });

      // A lower quantity drops the units past it. The Library's rule decides (unitFieldsForCount): the change is refused
      // while a dropped unit holds a serial, and otherwise the unit fields move with it so no serial leaves the item.
      // A refused change keeps the existing quantity and the import result carries a warning.
      if (fieldChanges.quantity && Number(fieldChanges.quantity.to) < labelCountFor(existing)) {
        try {
          const fields = unitFieldsForCount(
            { ...existing, serial_number: merged.serial_number },
            Number(fieldChanges.quantity.to)
          );
          merged.units = fields.units;
          merged.unitsVersion = fields.unitsVersion;
          merged.serial_number = fields.serial_number;
        } catch (err) {
          const message = `Row ${rowNum}: quantity stays ${labelCountFor(existing)} for ${existing.sku}. ${err.message}`;
          delete fieldChanges.quantity;
          merged.quantity = existing.quantity;
          merged._warning = message;
          warnings.push({ rowNum, sku: existing.sku, message });
          hasChanges = Object.keys(fieldChanges).length > 0;
        }
      }

      if (hasChanges) {
        if (isFirstOccurrence) updateCount++;
        merged._changeType = "update";
        merged._fieldChanges = fieldChanges;
      } else if (isFirstOccurrence) {
        unchangedCount++;
      }

      preparedRows.push(merged);
    }
  });

  return {
    summary: {
      totalRows: rawData.length,
      newCount,
      updateCount,
      unchangedCount,
      duplicateInFileCount: duplicateRows.length,
      possibleMatchCount,
      invalidCount: invalidRows.length,
    },
    newItems: preparedRows.filter((r) => r._changeType === "new"),
    updatedItems: preparedRows.filter((r) => r._changeType === "update"),
    unchangedItems: preparedRows.filter((r) => r._changeType === "unchanged"),
    duplicateRows,
    invalidRows,
    warnings,
    preparedRows,
  };
}

/**
 * Performs an atomic merge of the validated import preview into existing items.
 * Order of existing items is preserved; new items are appended.
 */
// The rows the import adds: each selected row that is not invalid, and only the first selected row for each SKU. A later
// selected row with the same SKU is not added, so the counts and the filters must not count it either.
export function rowsToImport(preparedRows = []) {
  const seen = new Set();
  const picked = [];
  for (const row of preparedRows) {
    if (!row._selected || row._changeType === "invalid") continue;
    const key = normalizeSku(row.sku);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    picked.push(row);
  }
  return picked;
}

/**
 * The import rows with the QR link handled for the chosen link mode. A new row gets an empty link when its own link
 * is not used. An existing item keeps the link it already has: a changed or refused link never erases it.
 */
export function applyQrLinkMode(rows, { mode, validate }) {
  return rows.map((row) => {
    const isNew = row._changeType === "new";
    const incomingQrChanged = Boolean(row._fieldChanges?.qr_url);
    const savedQr = row._fieldChanges?.qr_url?.from ?? "";
    if (mode === "sku-only") {
      if (isNew) return { ...row, qr_url: "" };
      return incomingQrChanged ? { ...row, qr_url: savedQr } : row;
    }
    if (row.qr_url && (isNew || incomingQrChanged)) {
      const checked = validate(row.qr_url);
      if (checked.ok) return { ...row, qr_url: checked.url };
      return { ...row, qr_url: isNew ? "" : savedQr };
    }
    return row;
  });
}

/**
 * The selected rows whose QR link the import will not use, so the preview can name them before the import instead of
 * dropping the link quietly. A new row would import with no link; an existing item keeps the link it already has.
 * SKU-only mode leaves every link off on purpose, so it lists none.
 */
export function refusedQrLinks(rows, { mode, validate }) {
  if (mode === "sku-only") return [];
  const refused = [];
  for (const row of rows || []) {
    if (!row?._selected || row._changeType === "invalid") continue;
    const isNew = row._changeType === "new";
    if (!row.qr_url || !(isNew || row._fieldChanges?.qr_url)) continue;
    if (validate(row.qr_url).ok) continue;
    refused.push({ sku: String(row.sku || ""), name: String(row.name || ""), url: String(row.qr_url), isNew });
  }
  return refused;
}

export function mergeImportedItems({ existingItems = [], preparedRows = [] }) {
  const selected = rowsToImport(preparedRows);
  const selectedMap = new Map();

  selected.forEach((item) => {
    const key = normalizeSku(item.sku);
    // Keep first selected occurrence to prevent unexpected 'last row wins' collision
    if (key && !selectedMap.has(key)) {
      selectedMap.set(key, item);
    }
  });

  const result = [];
  const processedKeys = new Set();

  // 1. Update existing items in place
  existingItems.forEach((item) => {
    const key = normalizeSku(item.sku);
    if (selectedMap.has(key)) {
      const incoming = selectedMap.get(key);
      // Clean internal preview metadata
      const {
        _selected,
        _changeType,
        _isDuplicateInFile,
        _isSubsequentDuplicate,
        _fieldChanges,
        _rowNum,
        _copies,
        _possibleMatchSkus,
        _warning,
        ...cleanItem
      } = incoming;
      result.push(cleanItem);
      processedKeys.add(key);
    } else {
      result.push(item);
    }
  });

  // 2. Append new items
  selected.forEach((item) => {
    const key = normalizeSku(item.sku);
    if (key && !processedKeys.has(key)) {
      const {
        _selected,
        _changeType,
        _isDuplicateInFile,
        _isSubsequentDuplicate,
        _fieldChanges,
        _rowNum,
        _copies,
        _possibleMatchSkus,
        _warning,
        ...cleanItem
      } = item;
      result.push(cleanItem);
      processedKeys.add(key);
    }
  });

  return result;
}

import { uid, getEquipmentType } from "../config/tokens.js";

export const APP_FIELDS = [
  { key: "name", label: "Item Name", required: true },
  { key: "shortName", label: "Short Name", required: false },
  { key: "category", label: "Category", required: true },
  { key: "subcategory", label: "Subcategory", required: false },
  { key: "sku", label: "SKU / Item Code", required: true },
  { key: "quantity", label: "Quantity", required: false },
  { key: "serial_number", label: "Serial Number", required: false },
  { key: "cableLength", label: "Cable Length", required: false },
  { key: "qr_url", label: "QR URL", required: false },
  { key: "department", label: "Department", required: false },
  { key: "notes", label: "Notes", required: false },
  { key: "software_id", label: "Software ID", required: false },
  { key: "status", label: "Status", required: false },
];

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
  if (m) return String(parseInt(m[1].replace(/,/g, ""), 10) || 1);
  return /^\d/.test(raw) ? "1" : raw;
}

/**
 * Normalizes SKU for stable, case-insensitive comparison
 */
export function normalizeSku(sku) {
  if (sku == null) return "";
  return String(sku).trim().toUpperCase();
}

// Existing collisions must never be silently resolved by an import.
function skuCounts(items) {
  const counts = new Map();
  for (const item of items) {
    const key = normalizeSku(item.sku);
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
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
  const existingCounts = skuCounts(existingItems);
  existingItems.forEach((item) => {
    const key = normalizeSku(item.sku);
    if (key) existingMap.set(key, item);
  });

  const skuCountsInFile = new Map();
  rawData.forEach((row) => {
    const col = mapping.sku;
    const rawSku = col ? String(row[col] || "").trim() : "";
    const norm = normalizeSku(rawSku);
    if (norm) {
      skuCountsInFile.set(norm, (skuCountsInFile.get(norm) || 0) + 1);
    }
  });

  const preparedRows = [];
  const invalidRows = [];
  const duplicateRows = [];
  const seenSkusInFile = new Set();

  let newCount = 0;
  let updateCount = 0;
  let unchangedCount = 0;

  rawData.forEach((row, idx) => {
    const rowNum = idx + 1;
    const incoming = {};

    APP_FIELDS.forEach((f) => {
      const col = mapping[f.key];
      incoming[f.key] = col && row[col] != null ? String(row[col]).trim() : "";
    });
    incoming.quantity = normalizeQuantity(incoming.quantity);

    // Check required fields
    const missingName = !incoming.name;
    const rawSku = incoming.sku;
    const normSku = normalizeSku(rawSku);

    const ambiguous = (existingCounts.get(normSku) || 0) > 1;
    if (missingName || !rawSku || ambiguous) {
      const errorMsg = missingName
        ? `Row ${rowNum}: Missing Item Name`
        : !rawSku
          ? `Row ${rowNum}: Missing SKU`
          : `Row ${rowNum}: SKU ${rawSku} matches multiple existing items. Resolve the inventory conflict first.`;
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
      if (isFirstOccurrence) {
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

      if (hasChanges) {
        updateCount++;
        merged._changeType = "update";
        merged._fieldChanges = fieldChanges;
      } else {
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
      invalidCount: invalidRows.length,
    },
    newItems: preparedRows.filter((r) => r._changeType === "new"),
    updatedItems: preparedRows.filter((r) => r._changeType === "update"),
    unchangedItems: preparedRows.filter((r) => r._changeType === "unchanged"),
    duplicateRows,
    invalidRows,
    preparedRows,
  };
}

/**
 * Performs an atomic merge of the validated import preview into existing items.
 * Order of existing items is preserved; new items are appended.
 */
export function mergeImportedItems({ existingItems = [], preparedRows = [] }) {
  const selected = preparedRows.filter((r) => r._selected && r._changeType !== "invalid");
  const selectedMap = new Map();
  const existingCounts = skuCounts(existingItems);

  selected.forEach((item) => {
    const key = normalizeSku(item.sku);
    // Keep first selected occurrence to prevent unexpected 'last row wins' collision
    if (key && (existingCounts.get(key) || 0) <= 1 && !selectedMap.has(key)) {
      selectedMap.set(key, item);
    }
  });

  const result = [];
  const processedKeys = new Set();

  // 1. Update existing items in place
  existingItems.forEach((item) => {
    const key = normalizeSku(item.sku);
    if (key) processedKeys.add(key);
    if (selectedMap.has(key)) {
      const incoming = selectedMap.get(key);
      // A preview may have become stale since it was built. Never replace a different physical record.
      if (incoming._changeType === "new" || incoming.id !== item.id) {
        result.push(item);
        return;
      }
      // Apply only reviewed field changes. Keep newer print flags and unmapped metadata,
      // and leave the record untouched when a reviewed field changed after preview.
      const changes = Object.entries(incoming._fieldChanges || {});
      const allowedFields = new Set(APP_FIELDS.map((field) => field.key));
      const conflict = changes.some(
        ([field, change]) => !allowedFields.has(field) || String(item[field] ?? "").trim() !== change.from
      );
      if (conflict || incoming._changeType !== "update") {
        result.push(item);
        return;
      }
      result.push({ ...item, ...Object.fromEntries(changes.map(([field, change]) => [field, change.to])) });
    } else {
      result.push(item);
    }
  });

  // 2. Append new items
  selectedMap.forEach((item, key) => {
    if (!processedKeys.has(key) && item._changeType === "new") {
      const {
        _selected,
        _changeType,
        _isDuplicateInFile,
        _isSubsequentDuplicate,
        _fieldChanges,
        _rowNum,
        ...cleanItem
      } = item;
      result.push(cleanItem);
      processedKeys.add(key);
    }
  });

  return result;
}

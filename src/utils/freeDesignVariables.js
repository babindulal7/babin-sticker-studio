// ST-27: Variable token resolution, per-row CSV batch validation, sequence generator,
// and longest-value preview for Free Design bulk printing.

import Papa from "papaparse";

const TOKEN_RE = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

export function extractVariableTokens(doc) {
  const tokens = new Set();
  if (!doc || !Array.isArray(doc.layers)) return [];
  for (const l of doc.layers) {
    const sources = [l.text, l.payload, l.token].filter((v) => typeof v === "string");
    for (const src of sources) {
      let m;
      TOKEN_RE.lastIndex = 0;
      while ((m = TOKEN_RE.exec(src)) !== null) {
        tokens.add(m[1]);
      }
    }
  }
  return Array.from(tokens);
}

export function resolveTemplateString(str, row = {}, context = {}) {
  if (typeof str !== "string") return "";
  const merged = {
    date: context.date || new Date().toISOString().slice(0, 10),
    seq: context.seq != null ? String(context.seq) : "",
    ...row,
  };
  return str.replace(TOKEN_RE, (_match, key) => {
    const val = merged[key];
    return val === undefined || val === null ? "" : String(val);
  });
}

export function resolveDesignVariables(doc, row = {}, context = {}) {
  if (!doc) return doc;
  const layers = (doc.layers || []).map((l) => {
    const next = { ...l };
    if (typeof next.text === "string") next.text = resolveTemplateString(next.text, row, context);
    if (typeof next.payload === "string") next.payload = resolveTemplateString(next.payload, row, context);
    if (next.type === "icon" && (next.bindCategory || String(next.iconName || "").includes("{{"))) {
      next.iconName =
        resolveTemplateString(next.bindCategory ? "{{category}}" : next.iconName, row, context) || next.iconName;
    }
    return next;
  });
  return { ...doc, layers };
}

/**
 * Parses CSV text preserving leading zeros and Unicode (including Nepali/Devanagari).
 * Validates each row individually so invalid rows are isolated while valid rows proceed.
 */
export function parseVariableBatchCsv(csvText, { requiredFields = [] } = {}) {
  if (typeof csvText !== "string" || !csvText.trim()) {
    return { headers: [], validRows: [], rejectedRows: [] };
  }
  const parsed = Papa.parse(csvText, {
    header: true,
    skipEmptyLines: "greedy",
    dynamicTyping: false, // Preserve leading zeros like "0012"
  });

  const headers = Array.isArray(parsed.meta?.fields) ? parsed.meta.fields.filter(Boolean) : [];
  const validRows = [];
  const rejectedRows = [];

  (parsed.data || []).forEach((rawRow, idx) => {
    const rowNumber = idx + 2; // 1-based header is row 1
    const normalized = {};
    let hasValue = false;
    for (const h of headers) {
      const val = rawRow[h] == null ? "" : String(rawRow[h]).trim();
      if (val) hasValue = true;
      normalized[h] = val;
    }
    const copiesRaw = normalized.copies ?? normalized.qty ?? "1";
    const copies = Number(copiesRaw);
    const reasons = [];

    if (!hasValue) reasons.push("Row is empty.");
    if (!Number.isInteger(copies) || copies < 1 || copies > 500) {
      reasons.push(`Invalid copies value "${copiesRaw}" (must be integer 1–500).`);
    }
    for (const req of requiredFields) {
      if (!normalized[req]) reasons.push(`Missing required field "${req}".`);
    }

    if (reasons.length > 0) {
      rejectedRows.push({ rowNumber, row: normalized, reasons });
    } else {
      validRows.push({ rowNumber, row: normalized, copies });
    }
  });

  return { headers, validRows, rejectedRows };
}

/** Generates a padded sequence batch (e.g. A-01 through A-20) without creating equipment records. */
export function generateSequenceRows({
  prefix = "A-",
  suffix = "",
  start = 1,
  end = 10,
  pad = 2,
  copies = 1,
  field = "location",
} = {}) {
  const s = Math.max(0, Math.floor(Number(start) || 0));
  const e = Math.min(s + 500, Math.max(s, Math.floor(Number(end) || s)));
  const safePad = Math.max(0, Math.min(8, Math.floor(Number(pad) || 0)));
  const safeCopies = Math.max(1, Math.min(100, Math.floor(Number(copies) || 1)));
  const rows = [];
  for (let n = s; n <= e; n += 1) {
    const numStr = safePad > 0 ? String(n).padStart(safePad, "0") : String(n);
    const code = `${prefix}${numStr}${suffix}`;
    rows.push({
      rowNumber: rows.length + 1,
      copies: safeCopies,
      row: {
        [field]: code,
        seq: numStr,
        name: code,
        sku: code,
      },
    });
  }
  return rows;
}

/** Builds a synthetic sample row containing the longest value for each column to catch text clipping. */
export function findLongestRowSample(validRows = []) {
  const longest = {};
  for (const entry of validRows) {
    const r = entry.row || entry;
    for (const [k, v] of Object.entries(r)) {
      const s = String(v ?? "");
      if (!longest[k] || s.length > longest[k].length) {
        longest[k] = s;
      }
    }
  }
  return longest;
}

/**
 * ST-28: Maps existing Library equipment items into non-mutating variable batch rows
 * preserving SKU, direct product URLs, category, and per-unit serial overrides/copies.
 */
export function equipmentItemsToBatchRows(items = [], { serialOverrides = {}, copiesOverrides = {} } = {}) {
  const rows = [];
  for (const item of items) {
    if (!item) continue;
    const key = item.id || item.sku || item.name;
    const copies = Math.max(1, Math.min(200, Number(copiesOverrides[key]) || 1));
    const baseSerial =
      serialOverrides[key] !== undefined ? String(serialOverrides[key]) : String(item.serial_number || "");
    for (let c = 0; c < copies; c += 1) {
      const serial = copies > 1 && baseSerial ? `${baseSerial}-${String(c + 1).padStart(2, "0")}` : baseSerial;
      rows.push({
        name: String(item.name || ""),
        shortName: String(item.shortName || item.name || ""),
        sku: String(item.sku || ""),
        serial,
        category: String(item.category || "Other"),
        url: String(item.qr_url || ""),
        notes: String(item.notes || ""),
        _sourceItemId: item.id || null,
      });
    }
  }
  return rows;
}

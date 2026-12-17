// Legacy source is treated as untrusted data, never executed. The same old template ID
// has had several different physical sizes across releases. No automatic ID fallback.
import { TEMPLATES } from "../config/tokens.js";
import { normalizeSku } from "./importUtils.js";
import { appendLibraryBatch } from "./libraryBatch.js";
export const MAX_LEGACY_BYTES = 10 * 1024 * 1024;
const plain = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const clean = (x, n) => (typeof x === "string" ? x.trim().slice(0, n) : "");
const code = (x) =>
  typeof x === "string" && x.trim().length > 0 && x.trim().length <= 110 && !/[\x00-\x1f\x7f#]/.test(x);
const safeId = (x) => typeof x === "string" && /^[A-Za-z0-9_.:-]{1,100}$/.test(x) && !x.startsWith("os-unit:");
const own = (obj, key) => Object.hasOwn(obj, key);
function arrayValue(v, name) {
  if (typeof v === "string") v = JSON.parse(v);
  if (!Array.isArray(v) || v.length > 10000) throw Error(name + " must contain an array of at most 10,000 records.");
  return v;
}
export function readLegacyPayload(raw) {
  if (!plain(raw)) throw Error("Choose an old JSON storage export.");
  if (!own(raw, "br_items"))
    throw Error("This importer requires the legacy br_items key. Use the normal backup importer for current backups.");
  return {
    items: arrayValue(raw.br_items, "br_items"),
    queue: own(raw, "br_queue") ? arrayValue(raw.br_queue, "br_queue") : [],
  };
}
export function legacyTemplateIds(data) {
  return [
    ...new Set(
      [
        ...data.queue.map((q) => q?.templateId),
        ...data.items.flatMap((i) => (Array.isArray(i?.preferredStickerSizes) ? i.preferredStickerSizes : [])),
      ].filter((id) => typeof id === "string" && /^[a-zA-Z0-9_-]{1,32}$/.test(id))
    ),
  ].sort();
}
export function exactLegacyTemplate(mapping) {
  if (!plain(mapping) || typeof mapping.target !== "string" || !own(TEMPLATES, mapping.target)) return null;
  const t = TEMPLATES[mapping.target];
  // No rounding, rotation, or implicit reinterpretation. Only exact dimensions.
  return Number(mapping.w) === t.w && Number(mapping.h) === t.h ? t.id : null;
}
function hasOsIdentity(x) {
  return Boolean(x?.osUnitId || x?.osProductId || x?.osAssetTag || String(x?.id ?? "").startsWith("os-unit:"));
}
export function previewLegacyMigration({
  data,
  items = [],
  queue = [],
  mappings = {},
  includeQueue = false,
  settings = {},
}) {
  const nextItems = [...items],
    itemRows = [],
    queueRows = [],
    byLegacyId = new Map(),
    seenSku = new Set(),
    seenIds = new Set();
  const currentSku = new Map(items.map((i) => [normalizeSku(i.sku), i]));
  const currentIds = new Set(items.map((i) => i.id));
  const addRows = [];
  const mapTemplate = (id) => (typeof id === "string" && own(mappings, id) ? exactLegacyTemplate(mappings[id]) : null);
  const duplicates = new Map(),
    idCounts = new Map();
  for (const x of data.items) {
    if (plain(x) && code(x.sku)) {
      const k = normalizeSku(x.sku);
      duplicates.set(k, (duplicates.get(k) || 0) + 1);
    }
    if (plain(x) && safeId(x.id)) idCounts.set(x.id, (idCounts.get(x.id) || 0) + 1);
  }
  for (const [index, x] of data.items.entries()) {
    const sku = plain(x) ? clean(x.sku, 110) : "",
      name = plain(x) ? clean(x.name, 200) : "";
    const row = { index, sku, name, status: "held", reason: "" };
    itemRows.push(row);
    if (
      !plain(x) ||
      !code(x.sku) ||
      !name ||
      typeof x.name !== "string" ||
      x.name.trim().length > 200 ||
      !safeId(x.id) ||
      hasOsIdentity(x)
    ) {
      row.reason = "Invalid, missing, or authoritative equipment identity.";
      continue;
    }
    const k = normalizeSku(sku);
    if (duplicates.get(k) > 1 || idCounts.get(x.id) > 1 || seenSku.has(k) || seenIds.has(x.id)) {
      row.reason = "Duplicate legacy SKU or ID; resolve in original data.";
      continue;
    }
    seenSku.add(k);
    seenIds.add(x.id);
    if (currentSku.has(k)) {
      row.reason = "Existing SKU kept unchanged; no automatic link to legacy queue.";
      continue;
    }
    if (currentIds.has(x.id)) {
      row.reason = "Existing ID conflict; review manually.";
      continue;
    }
    const quantity = x.quantity == null || x.quantity === "" ? 1 : Number(x.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 500) {
      row.reason = "Invalid inventory quantity; review manually.";
      continue;
    }
    const category = clean(x.category, 100) || "Other";
    const item = {
      id: x.id,
      sku,
      name,
      category,
      quantity,
      isPrinted: false,
      needsReprint: x.needsReprint === true,
      legacyPrintedClaim: x.isPrinted === true,
    };
    for (const field of ["shortName", "notes", "contents", "serial_number"]) {
      const v = clean(x[field], 2000);
      if (v) item[field] = v;
    }
    const oldPrefs = Array.isArray(x.preferredStickerSizes) ? x.preferredStickerSizes : [];
    if (oldPrefs.length) {
      const mapped = oldPrefs.map(mapTemplate);
      if (mapped.every(Boolean)) item.preferredStickerSizes = [...new Set(mapped)];
      else row.preferenceWarning = "Some legacy preferred sizes lack exact verified mappings; preferences held.";
    }
    row.status = "ready";
    row.reason =
      x.isPrinted === true ? "Old printed flag retained as an unverified claim only." : "New local equipment.";
    nextItems.push(item);
    currentSku.set(k, item);
    currentIds.add(item.id);
    byLegacyId.set(x.id, item);
    addRows.push(item);
  }
  let nextQueue = [...queue];
  // Group all old rows by asset: never partially import a conflicting multi-size asset.
  const grouped = new Map();
  for (const [index, q] of data.queue.entries()) {
    const row = {
      index,
      sku: clean(q?.item?.sku, 110),
      templateId: clean(q?.templateId, 32),
      qty: q?.qty,
      status: "held",
      reason: "",
    };
    queueRows.push(row);
    if (!includeQueue) {
      row.reason = "Queue migration not enabled; original retained.";
      continue;
    }
    const item = byLegacyId.get(q?.itemId);
    if (
      !plain(q) ||
      !plain(q.item) ||
      !item ||
      q.item.id !== q.itemId ||
      q.item.sku !== item.sku ||
      hasOsIdentity(q.item)
    ) {
      row.reason = "Cannot link to a uniquely new local asset.";
      continue;
    }
    const bucket = grouped.get(item.id) || { item, rows: [], sizes: [], quantities: {}, bad: false };
    grouped.set(item.id, bucket);
    bucket.rows.push(row);
    const id = mapTemplate(q.templateId),
      qty = Number(q.qty);
    if (
      !id ||
      !Number.isInteger(qty) ||
      qty < 1 ||
      qty > 500 ||
      qty > 7 ||
      q.sequenceConfig?.enabled ||
      q.smart === true ||
      q.smartSize === true ||
      Number(q.warnVariant || 0) !== 0 ||
      bucket.sizes.includes(id)
    ) {
      bucket.bad = true;
      row.reason = "Unverified size, quantity, smart-size, numbering, warning variant, or duplicate target.";
      continue;
    }
    bucket.sizes.push(id);
    bucket.quantities[id] = qty;
  }
  for (const group of grouped.values()) {
    if (group.bad) {
      for (const row of group.rows) row.reason = row.reason || "Another line of this asset needs review.";
      continue;
    }
    try {
      const res = appendLibraryBatch(
        nextQueue,
        [{ item: group.item, sizes: group.sizes, quantities: group.quantities, mode: "copies" }],
        { theme: settings.defaultTheme || "light", codeType: settings.defaultCodeType || "qr" },
        nextItems
      );
      nextQueue = res.queue;
      for (const row of group.rows) {
        row.status = "ready";
        row.reason = "Exact size mapping; regenerated with current artwork and code rules.";
      }
    } catch (e) {
      for (const row of group.rows) row.reason = e.message;
    }
  }
  return {
    items: nextItems,
    queue: nextQueue,
    itemRows,
    queueRows,
    addedItems: addRows.length,
    addedLines: queueRows.filter((x) => x.status === "ready").length,
  };
}

// The one rule for the Import button and for save(): a reviewed new item or a ready queue line, with the review box ticked.
export function canImportLegacy(preview, ack) {
  return Boolean(preview && ack && (preview.addedItems || preview.addedLines));
}

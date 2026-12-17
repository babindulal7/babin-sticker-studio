// File handoff only: imported identifiers are not authenticated proof of inventory ownership.
import { validateOsTemplateHint } from "./sharedStickerTemplates.js";
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_BATCH = 500;
// History stores SKU + '#1' in a key limited to 120 characters.
export const MAX_ASSET_TAG_LENGTH = 118;
const key = (value) => (typeof value === "string" ? value.trim().toUpperCase() : "");
const exact = (value, field) => {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value !== value.trim() ||
    value.length > 512 ||
    /[\x00-\x1f\x7f]/.test(value)
  )
    throw new Error("Invalid " + field);
  return value;
};
const optional = (value) => (value == null || value === "" ? "" : exact(value, "optional label field"));
// An empty retirement date is no date: only a value that is present marks a unit as retired.
const present = (value) => value != null && String(value).trim() !== "";
export function previewOsFile(text, size) {
  if (
    typeof text !== "string" ||
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > MAX_FILE_BYTES ||
    new TextEncoder().encode(text).length > MAX_FILE_BYTES
  )
    throw new Error("Invalid or oversized file.");
  const data = JSON.parse(text);
  if (data?.schema !== "babin.unit-labels.v1" || !Array.isArray(data.units) || data.units.length > MAX_BATCH)
    throw new Error("Expected a Rental OS unit-label JSON file with at most 500 units.");
  const templateId = validateOsTemplateHint(data.template_hint);
  const ids = new Set(),
    tags = new Set(),
    productCodes = new Set(),
    labels = [];
  let skipped = 0;
  for (const row of data.units) {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("Invalid unit row.");
    const id = exact(row.unit_id, "unit ID"),
      productId = exact(row.product_id, "product ID"),
      tag = exact(row.asset_tag, "asset tag"),
      code = exact(row.asset_code, "product code");
    const status = exact(row.status, "status"),
      name = exact(row.name, "name"),
      category = exact(row.category, "category");
    if (ids.has(key(id)) || tags.has(key(tag)) || key(tag) === key(code))
      throw new Error("Duplicate or ambiguous physical-unit identity.");
    if (tag.length > MAX_ASSET_TAG_LENGTH)
      throw new Error("Asset tag exceeds the print history limit (118 characters).");
    ids.add(key(id));
    tags.add(key(tag));
    productCodes.add(key(code));
    if (key(status) === "RETIRED" || present(row.retired_at) || present(row.retiredAtAd)) {
      skipped++;
      continue;
    }
    labels.push({
      id: "os-unit:" + id,
      osUnitId: id,
      osProductId: productId,
      osAssetTag: tag,
      productCode: code,
      sku: tag,
      name,
      category,
      quantity: 1,
      serial_number: optional(row.serial_no),
      shortName: optional(row.short_name),
      ...(templateId ? { osTemplateHint: data.template_hint } : {}),
    });
  }
  for (const tag of tags)
    if (productCodes.has(tag)) throw new Error("A physical-unit tag matches a product code in this export.");
  return { labels, skipped, templateId };
}
export function isOsUnit(item) {
  return Boolean(
    item &&
    (String(item.id ?? "").startsWith("os-unit:") ||
      ["osUnitId", "osProductId", "osAssetTag", "productCode"].some(
        (k) => Object.prototype.hasOwnProperty.call(item, k) && item[k] != null
      ))
  );
}
export function validateOsQueue(queue, expanded) {
  const ids = new Set(),
    tags = new Map(),
    productCodes = new Set();
  for (const entry of queue) {
    const item = entry.item;
    if (!isOsUnit(item)) continue;
    const id = key(item.osUnitId),
      tag = key(item.sku);
    if (
      !id ||
      !tag ||
      item.sku.length > MAX_ASSET_TAG_LENGTH ||
      item.id !== "os-unit:" + item.osUnitId ||
      item.sku !== item.osAssetTag ||
      !key(item.osProductId) ||
      !key(item.productCode) ||
      tag === key(item.productCode) ||
      Number(entry.qty) !== 1 ||
      entry.sequenceConfig?.enabled ||
      (entry.copyOffset != null && entry.copyOffset !== 0) ||
      entry.numberedOverride === true ||
      ids.has(id) ||
      tags.has(tag)
    )
      throw new Error(
        "Conflicting OS label identity, copy count or sequence. Remove the affected queue entry and reimport."
      );
    ids.add(id);
    tags.set(tag, item);
    productCodes.add(key(item.productCode));
  }
  for (const tag of tags.keys())
    if (productCodes.has(tag)) throw new Error("A physical-unit tag matches a queued OS product code.");
  const counts = new Map();
  for (const entry of expanded ?? queue) {
    const tag = key(entry.item?.sku);
    if (tags.has(tag)) counts.set(tag, (counts.get(tag) || 0) + 1);
  }
  for (const tag of tags.keys())
    if (counts.get(tag) !== 1)
      throw new Error("Another queued label uses an OS asset tag. Reconcile the queue before printing.");
}
export function appendOsLabels(queue, labels, suggestTemplate, options = {}) {
  validateOsQueue(queue);
  const result = [...queue];
  // The queue is indexed once by asset id and by SKU, so each label finds its matches without rescanning the queue.
  const byId = new Map(),
    bySku = new Map();
  const put = (map, k, entry) => {
    if (map.has(k)) map.get(k).push(entry);
    else map.set(k, [entry]);
  };
  const indexEntry = (entry) => {
    const item = entry.item;
    put(byId, key(item?.osUnitId), entry);
    put(bySku, key(item?.sku), entry);
  };
  result.forEach(indexEntry);
  let added = 0,
    alreadyQueued = 0;
  for (const item of labels) {
    const preferred = validateOsTemplateHint(item.osTemplateHint);
    const matches = [...new Set([...(byId.get(key(item.osUnitId)) || []), ...(bySku.get(key(item.sku)) || [])])];
    if (matches.length) {
      if (
        matches.length !== 1 ||
        matches[0].item.osUnitId !== item.osUnitId ||
        matches[0].item.osProductId !== item.osProductId ||
        matches[0].item.sku !== item.sku ||
        matches[0].item.osAssetTag !== item.osAssetTag ||
        matches[0].item.productCode !== item.productCode
      )
        throw new Error("Existing queue contains a conflicting asset identity.");
      if (preferred && matches[0].templateId !== preferred)
        throw new Error("This unit is already queued with another template. Review or remove it before reimport.");
      alreadyQueued++;
      continue;
    }
    const templateId = preferred || suggestTemplate(item.category, item.name);
    if (!templateId) throw new Error("No compatible label template.");
    const entry = {
      item: { ...item },
      templateId,
      qty: 1,
      sequenceConfig: { enabled: false },
      options: { ...options },
    };
    result.push(entry);
    indexEntry(entry);
    added++;
  }
  validateOsQueue(result);
  return { queue: result, added, alreadyQueued };
}

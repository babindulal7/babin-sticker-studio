import { TEMPLATES, suggestTemplate, labelCountFor, CATEGORIES } from "../config/tokens.js";
import { isCustomTemplateId, parseCustomTemplate } from "./customTemplate.js";
import { isOsUnit, validateOsQueue } from "./osUnitImport.js";
import { appendMultiSizeQueue, validateSizeVariants } from "./multiSizeQueue.js";
import { expandQueue } from "./jobPlanner.js";
import { checkJobIdentities } from "./assetIdentity.js";
import { serializedCopiesError } from "./serialUnits.js";

// Checks if a size ID is a known template or a valid custom size (parsable and valid geometry).
export function isSizeId(id) {
  if (Object.hasOwn(TEMPLATES, id)) return true;
  if (!isCustomTemplateId(id)) return false;
  // Also validate that the custom size parses correctly and has valid geometry
  return parseCustomTemplate(id) !== null;
}
export function preferredSizes(item) {
  const ids = Array.isArray(item?.preferredStickerSizes)
    ? [...new Set(item.preferredStickerSizes.filter((id) => isSizeId(id)))]
    : [];
  return ids.length ? ids : [suggestTemplate(item?.category, item?.name)];
}
// Turns one size on or off in an item's saved sizes. The last size cannot be turned off, so a row
// always has something to queue. Rental OS units keep their authoritative sizes.
export function togglePreferredSize(item, templateId) {
  if (isOsUnit(item)) throw Error("Rental OS unit sizes must be changed in the authoritative source.");
  if (!isSizeId(templateId)) throw Error("Unknown sticker size.");
  const current = preferredSizes(item);
  if (!current.includes(templateId)) return [...current, templateId];
  return current.length > 1 ? current.filter((id) => id !== templateId) : current;
}
// Changes a row's custom preview geometry without losing its other sizes.
export function editCustomPreferredSize(item, oldId, newId) {
  if (isOsUnit(item)) throw Error("Rental OS unit sizes must be changed in the authoritative source.");
  const current = preferredSizes(item);
  if (oldId && (!isCustomTemplateId(oldId) || !current.includes(oldId)))
    throw Error("This custom size is no longer on the row.");
  if (newId && !parseCustomTemplate(newId)) throw Error("Choose valid custom dimensions.");
  if (newId && newId !== oldId && current.includes(newId)) throw Error("That custom size is already on this row.");
  const next = oldId
    ? newId
      ? current.map((id) => (id === oldId ? newId : id))
      : current.filter((id) => id !== oldId)
    : [...current, newId];
  if (!newId && !oldId) throw Error("Choose a custom size.");
  if (!next.length) throw Error("Keep at least one size. Choose another size first.");
  return next;
}
// What a row's "+ Queue" sends: every size the row shows, one label per unit owned in each size.
export function rowQueueRequest(item, sizes = preferredSizes(item)) {
  return { item, sizes, mode: sizes.length === 1 ? "inventory" : "inventory-copies" };
}
export function libraryCategories(items = []) {
  const known = CATEGORIES.filter((c) => c !== "All"),
    seen = new Set(known.map((c) => c.toLowerCase()));
  const extra = [];
  for (const item of items) {
    const c = typeof item?.category === "string" ? item.category.trim() : "";
    if (c && c.toLowerCase() !== "all" && !seen.has(c.toLowerCase())) {
      seen.add(c.toLowerCase());
      extra.push(c);
    }
  }
  return ["All", ...known, ...extra.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))];
}
export function normalizeBatchPreference(value) {
  const sizes = Array.isArray(value?.sizes) ? [...new Set(value.sizes.filter((id) => isSizeId(id)))] : [];
  const mode = ["copies", "inventory", "inventory-copies"].includes(value?.mode) ? value.mode : "copies";
  if (!sizes.length || (mode === "inventory" && sizes.length !== 1)) return null;
  const quantities = Object.fromEntries(sizes.map((id) => [id, Number(value?.quantities?.[id] ?? 1)]));
  if (Object.values(quantities).some((q) => !Number.isInteger(q) || q < 1 || q > 500)) return null;
  return { sizes, mode, quantities };
}
export function quickEditMetadata(item, patch) {
  if (isOsUnit(item)) throw Error("Rental OS unit metadata must be changed in the authoritative source.");
  const name = String(patch.name ?? "").trim(),
    category = String(patch.category ?? "").trim(),
    quantity = Number(patch.quantity);
  if (
    !name ||
    name.length > 200 ||
    !category ||
    category.length > 100 ||
    category.toLowerCase() === "all" ||
    /[\x00-\x1f\x7f]/.test(name + category) ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 500
  )
    throw Error("Enter a name, category and whole quantity (1–500).");
  return { ...item, name, category, quantity };
}
/**
 * The rules for a whole queue: its size, its size variants, its Rental OS lines and the identity of every label. Throws
 * on the first broken one and returns the warnings. A queue that breaks a rule still breaks it with more lines added, so
 * several additions can be checked once, at the end.
 */
export function checkLibraryQueue(queue, items = []) {
  const total = queue.reduce((n, e) => n + (Number(e.qty) || 1), 0);
  if (total > 10000) throw Error("This batch would exceed 10,000 queued labels. Print the existing batch first.");
  const sizeWarnings = validateSizeVariants(queue);
  validateOsQueue(queue);
  const expanded = expandQueue(queue, { maxLabels: Math.max(1, total) });
  validateOsQueue(queue, expanded);
  const identity = checkJobIdentities(expanded, items);
  if (identity.errors.length) throw Error(identity.errors[0]);
  return [...(sizeWarnings || []), ...(identity.warnings || [])];
}

// An atomic local batch: never partially queue or change an existing line on error. With `check: false` the caller adds
// more lines and must call checkLibraryQueue on the result before it is used.
export function appendLibraryBatch(queue, requests, options = {}, items = [], { check = true } = {}) {
  if (!Array.isArray(requests) || !requests.length) throw Error("Select equipment first.");
  let next = [...queue],
    added = 0;
  const warnings = [];
  const indexBySku = () => {
    const map = new Map();
    for (const entry of next) {
      const key = String(entry.item?.sku).trim().toUpperCase();
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(entry);
    }
    return map;
  };
  let bySku = indexBySku();
  const seen = new Set();
  for (const { item, sizes, mode = "copies", quantities = {} } of requests) {
    if (isOsUnit(item)) throw Error("Use Rental OS unit-label import for authoritative unit tags.");
    if (!item?.sku?.trim() || !item.id || seen.has(item.id)) throw Error("Missing or repeated equipment identity.");
    seen.add(item.id);
    if (
      !Array.isArray(sizes) ||
      !sizes.length ||
      new Set(sizes).size !== sizes.length ||
      sizes.some((id) => !isSizeId(id))
    )
      throw Error("Choose valid sticker sizes.");
    // Custom sizes are preview-only; refuse to queue them.
    if (sizes.some((id) => isCustomTemplateId(id)))
      throw Error("Custom sizes are preview-only for now. Choose a standard size.");
    if (!["copies", "inventory", "inventory-copies"].includes(mode)) throw Error("Choose a quantity mode.");
    if (mode === "inventory" && sizes.length !== 1)
      throw Error("Numbered inventory units require one size. For multiple sizes use same-asset copies.");
    const counts =
      mode === "inventory-copies" ? Object.fromEntries(sizes.map((id) => [id, labelCountFor(item)])) : quantities;
    if (sizes.length > 1) {
      const r = appendMultiSizeQueue(next, { item, templateIds: sizes, qtyBySize: counts, options });
      next = r.queue;
      bySku = indexBySku();
      added += r.added;
      continue;
    }
    const templateId = sizes[0],
      qty = mode === "inventory" ? labelCountFor(item) : counts[templateId];
    if (!Number.isInteger(qty) || qty < 1 || qty > 500) throw Error("Each selected size needs 1–500 labels.");
    const seq = { enabled: mode === "inventory" && qty > 1 };
    // A serialized item is one physical unit: several copies of it are refused. A numbered series is not copies.
    const refused = serializedCopiesError(item, qty, seq.enabled);
    if (refused) throw Error(refused);
    const skuKey = item.sku.trim().toUpperCase();
    const matches = bySku.get(skuKey) || [];
    if (matches.length) {
      const exactMatch = matches.some(
        (q) =>
          q.item?.id === item.id &&
          q.item?.sku === item.sku &&
          !q.sizeVariant &&
          q.templateId === templateId &&
          Number(q.qty) === qty &&
          Boolean(q.sequenceConfig?.enabled) === seq.enabled &&
          JSON.stringify(q.options ?? {}) === JSON.stringify(options)
      );
      if (exactMatch) {
        warnings.push(`${item.sku} is already queued with these settings.`);
        continue;
      }
      warnings.push(`${item.sku} already has another queued line; added as a separate print line.`);
    }
    const addedEntry = {
      item: { ...item },
      templateId,
      qty,
      sequenceConfig: seq,
      options: { ...options },
      ...(item.isPrinted ? { duplicateWarning: "Already printed" } : {}),
      ...(!seq.enabled && qty > 1 ? { copies: true } : {}),
    };
    next.push(addedEntry);
    if (!bySku.has(skuKey)) bySku.set(skuKey, []);
    bySku.get(skuKey).push(addedEntry);
    added += qty;
  }
  const combinedWarnings = [...new Set([...warnings, ...(check ? checkLibraryQueue(next, items) : [])])];
  return { queue: next, added, ...(combinedWarnings.length ? { warnings: combinedWarnings } : {}) };
}

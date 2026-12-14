// Stable, reserved copy-number ranges for independent physical stickers of the same SKU.
// Keep existing numeric history keys and exact printed SKU/QR values. Never use these for OS units.
import { TEMPLATES, makeSequencedSku } from "../config/tokens.js";
import { isOsUnit, validateOsQueue } from "./osUnitImport.js";
import { serializedCopiesError } from "./serialUnits.js";
// Append only: the original eleven ranges are persisted in job history.
const SLOTS = Object.freeze([
  "t1",
  "t1l",
  "t2",
  "t2x",
  "t2l",
  "tc",
  "t2m",
  "t3",
  "t4",
  "tp",
  "tq",
  "tsq",
  "tcr",
  "tov",
]);
const norm = (s) =>
  String(s ?? "")
    .trim()
    .toUpperCase();
const slot = (id) => {
  const index = SLOTS.indexOf(id);
  return index < 0 ? null : (index + 1) * 1000;
};
export const sizeCopyInfo = (copy) => {
  const offset = Math.floor((copy - 1) / 1000) * 1000,
    templateId = SLOTS[offset / 1000 - 1],
    ordinal = copy - offset;
  return templateId && Number.isInteger(copy) && ordinal >= 1 && ordinal <= 500 ? { templateId, ordinal } : null;
};
export function validateSizeVariants(queue) {
  // A legacy queue can hold one asset at two sizes without the multi-size flag. Its copies would share
  // physical identities, so it must be explicitly repaired (repairMixedSizeQueue) before it can print.
  const sizesByAsset = new Map();
  for (const e of queue) {
    // Numbered lines get their own generated identities, so only unnumbered lines can share a physical copy.
    if (!e || e.sizeVariant === true || isOsUnit(e.item) || e.sequenceConfig?.enabled || e.numberedOverride === true)
      continue;
    const tag = norm(e.item?.sku);
    if (!tag) continue;
    const sizes = sizesByAsset.get(tag) || new Set();
    sizes.add(e.templateId);
    sizesByAsset.set(tag, sizes);
  }
  // A body label with a hidden or prep tag is a deliberate pair, not a mixed-size mistake.
  const HIDDEN_TAGS = ["tp", "tq"];
  const isDeliberatePair = (sizes) => sizes.size === 2 && [...sizes].some((id) => HIDDEN_TAGS.includes(id));
  if ([...sizesByAsset.values()].some((sizes) => sizes.size > 1 && !isDeliberatePair(sizes)))
    throw Error("This queue has one asset at more than one size. Prepare the existing mixed sizes first.");
  const variants = queue.filter((e) => e?.sizeVariant === true);
  if (!variants.length) return;
  const variantTags = new Set();
  for (const e of variants) {
    const start = slot(e.templateId),
      count = Number(e.qty);
    if (
      isOsUnit(e.item) ||
      !norm(e.item?.sku) ||
      String(e.item.sku).trim().length > 114 ||
      start === null ||
      e.sequenceConfig?.enabled ||
      e.numberedOverride === true ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 500 ||
      !Number.isInteger(e.copyOffset) ||
      e.copyOffset < start ||
      e.copyOffset + count > start + 500
    )
      throw Error("Invalid multi-size label identity or quantity.");
    variantTags.add(norm(e.item.sku));
  }
  for (const e of queue) {
    if (e.sizeVariant === true) continue;
    const count = Math.min(500, Math.max(1, parseInt(e.qty, 10) || 1)),
      offset = Number.isInteger(e.copyOffset) && e.copyOffset > 0 ? e.copyOffset : 0;
    for (let i = 0; i < (e.sequenceConfig?.enabled ? count : 1); i++) {
      if (variantTags.has(norm(makeSequencedSku(e.item?.sku, e.sequenceConfig, i + offset))))
        throw Error(
          "A multi-size asset also has ordinary or numbered labels in the queue. Remove the conflicting line first."
        );
    }
  }
  // Distinct variants can share an asset code, never an overlapping physical copy range.
  const used = new Set();
  for (const e of variants)
    for (let i = 0; i < Number(e.qty); i++) {
      const key = JSON.stringify([norm(e.item.sku), e.copyOffset + i]);
      if (used.has(key)) throw Error("A multi-size sticker copy is already queued.");
      used.add(key);
    }
}
export function appendMultiSizeQueue(queue, { item, templateIds, qty = 1, qtyBySize = null, options = {} }) {
  if (isOsUnit(item)) throw Error("Rental OS unit labels keep one authoritative size per unit.");
  if (
    !Array.isArray(templateIds) ||
    new Set(templateIds).size !== templateIds.length ||
    templateIds.length < 2 ||
    templateIds.some((id) => !Object.hasOwn(TEMPLATES, id) || slot(id) === null) ||
    !Number.isInteger(qty) ||
    qty < 1 ||
    qty > 500
  )
    throw Error("Select at least two supported sizes and a valid quantity per size.");
  const next = [...queue],
    additions = [];
  for (const templateId of templateIds) {
    const count = qtyBySize === null ? qty : qtyBySize[templateId];
    if (!Number.isInteger(count) || count < 1 || count > 500) throw Error("Each selected size needs 1–500 copies.");
    // One size of a serialized item is one label; more of that size would be copies of it.
    const refused = serializedCopiesError(item, count);
    if (refused) throw Error(refused);
    const copyOffset = slot(templateId);
    const existing = next.find(
      (e) => norm(e.item?.sku) === norm(item.sku) && e.sizeVariant === true && e.templateId === templateId
    );
    if (existing) {
      if (
        existing.item?.id !== item.id ||
        existing.item?.sku !== item.sku ||
        existing.copyOffset !== copyOffset ||
        Number(existing.qty) !== count ||
        JSON.stringify(existing.options ?? {}) !== JSON.stringify(options)
      )
        throw Error(
          "This asset size is already queued with different settings. Remove that line before adding it again."
        );
      continue;
    }
    const entry = {
      item: { ...item },
      templateId,
      qty: count,
      sequenceConfig: { enabled: false },
      options: { ...options },
      sizeVariant: true,
      copyOffset,
      ...(count > 1 ? { copies: true } : {}),
    };
    next.push(entry);
    additions.push(entry);
  }
  validateSizeVariants(next);
  validateOsQueue(next);
  return {
    queue: next,
    added: additions.reduce((n, e) => n + e.qty, 0),
    sizesAdded: additions.length,
  };
}

// Explicit repair for old queues: only unnumbered standard labels of one exact local asset.
// No history is rewritten; the existing legacy alias guard still prevents printing a recorded copy again.
export function repairMixedSizeQueue(queue) {
  const groups = new Map();
  for (const e of queue) {
    const tag = norm(e.item?.sku);
    if (!tag) continue;
    const rows = groups.get(tag) || [];
    rows.push(e);
    groups.set(tag, rows);
  }
  const changed = new Map();
  for (const rows of groups.values()) {
    if (new Set(rows.map((e) => e.templateId)).size < 2 || !rows.some((e) => e.sizeVariant !== true)) continue;
    const first = rows[0].item;
    if (
      !first?.id ||
      rows.some(
        (e) =>
          isOsUnit(e.item) ||
          e.item?.id !== first.id ||
          e.item?.sku !== first.sku ||
          e.sequenceConfig?.enabled ||
          e.numberedOverride === true ||
          slot(e.templateId) === null ||
          (!e.sizeVariant && e.copyOffset != null && e.copyOffset !== 0) ||
          !Number.isInteger(Number(e.qty)) ||
          Number(e.qty) < 1 ||
          Number(e.qty) > 500
      ) ||
      new Set(rows.map((e) => e.templateId)).size !== rows.length
    )
      continue;
    for (const e of rows)
      if (e.sizeVariant !== true)
        changed.set(e, {
          ...e,
          sizeVariant: true,
          copyOffset: slot(e.templateId),
          ...(Number(e.qty) > 1 && e.copies === true ? { copies: true } : {}),
        });
  }
  const next = queue.map((e) => changed.get(e) || e);
  if (changed.size) {
    validateSizeVariants(next);
    validateOsQueue(next);
  }
  return { queue: next, changed: changed.size };
}

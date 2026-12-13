import { makeSequencedSku, parseSkuSeed } from "../config/tokens.js";
import { expandQueue, queueLabelCount, repeatIdentityMap } from "./jobPlanner.js";
import { checkJobIdentities } from "./assetIdentity.js";
import { historyKeyOfLabel, labelKeyOf, parseLabelKey, reprintEntriesFor } from "./jobHistory.js";
import { isOsUnit, validateOsQueue } from "./osUnitImport.js";
import { validateSizeVariants, sizeCopyInfo } from "./multiSizeQueue.js";
import { isSerialized, serializedCopiesError } from "./serialUnits.js";

export function labelsOfQueue(queue) {
  const count = queueLabelCount(queue);
  if (count > 10000) throw Error("Use smaller jobs to edit or select individual labels.");
  return expandQueue(queue, { maxLabels: Math.max(1, count) });
}
export const keyOfLabel = historyKeyOfLabel;
export function validateQueueIdentity(queue, items = []) {
  validateSizeVariants(queue);
  validateOsQueue(queue);
  const repeats = repeatIdentityMap(queue);
  if (repeats.errors.length) throw Error(repeats.errors[0]);
  const labels = labelsOfQueue(queue);
  validateOsQueue(queue, labels);
  const identity = checkJobIdentities(labels, items);
  if (identity.errors.length) throw Error(identity.errors[0]);
  const keys = labels.map(keyOfLabel);
  if (new Set(keys).size !== keys.length)
    throw Error("The queue has duplicate physical label keys. Resolve conflicting lines first.");
  return labels;
}
export function queueForSelectedKeys(queue, keys, items = []) {
  const labels = validateQueueIdentity(queue, items),
    valid = new Set(labels.map(keyOfLabel));
  if (!Array.isArray(keys) || !keys.length || new Set(keys).size !== keys.length || keys.some((k) => !valid.has(k)))
    throw Error("Select at least one valid sticker.");
  const selected = reprintEntriesFor(queue, keys);
  if (!selected.ok) throw Error(selected.errors[0]);
  const result = validateQueueIdentity(selected.entries, items);
  if (result.length !== keys.length || result.some((l) => !keys.includes(keyOfLabel(l))))
    throw Error("Selected label identity changed.");
  return selected.entries;
}
export function editableNumbering(entry) {
  return (
    !isOsUnit(entry?.item) &&
    !entry?.sizeVariant &&
    !entry?.copyOffset &&
    !entry?.historyOccurrence &&
    entry?.numberedOverride == null
  );
}
export function maxQueueQuantity(entry) {
  if (isOsUnit(entry.item) || entry.historyOccurrence) return 1;
  // A serialized item is one physical unit: its copies stay at one (a numbered series is not copies).
  if (isSerialized(entry.item) && !entry.sequenceConfig?.enabled) return 1;
  if (entry.sizeVariant) {
    const slot = sizeCopyInfo(Number(entry.copyOffset) + 1);
    return slot ? 501 - slot.ordinal : 0;
  }
  return 500;
}
export function queueQuantity(entry, qty) {
  const refused = serializedCopiesError(entry.item, qty, entry.sequenceConfig?.enabled);
  if (refused) throw Error(refused);
  if (!Number.isInteger(qty) || qty < 1 || qty > maxQueueQuantity(entry))
    throw Error("Choose a valid quantity for this label.");
  if (isOsUnit(entry.item) && qty !== Number(entry.qty)) throw Error("OS unit quantity is fixed.");
  return { ...entry, qty, ...(!entry.sequenceConfig?.enabled && qty > 1 ? { copies: true } : {}) };
}
export function editQueueNumbering(queue, index, input, items = [], historyView) {
  const entry = queue[index];
  if (!entry || !editableNumbering(entry)) throw Error("Only ordinary local queue entries can change numbering.");
  if (!historyView?.labels) throw Error("Wait for print history to load.");
  const hasHistory = (label) => {
    const key = labelKeyOf(label.sku, label.copyIndex + 1);
    return [...historyView.labels.keys()].some((saved) => {
      const { sku, copy } = parseLabelKey(saved);
      return labelKeyOf(sku, copy) === key;
    });
  };
  const old = labelsOfQueue([entry]);
  if (old.some(hasHistory))
    throw Error("This line has recorded print history. Remove it and create a new numbered job instead.");
  const seed = parseSkuSeed(entry.item?.sku);
  const prefix = seed?.prefix ?? (entry.item?.sku ? entry.item.sku + "-" : "SKU-");
  const start = Number(input.start),
    pad = Number(input.pad);
  if (
    input.enabled &&
    (!Number.isSafeInteger(start) || start < 1 || start > 999999 || !Number.isInteger(pad) || pad < 1 || pad > 8)
  )
    throw Error("Start must be 1–999999 and padding 1–8 digits.");
  const next = {
    ...entry,
    sequenceConfig: input.enabled ? { enabled: true, prefix, start, pad } : { enabled: false },
    copies: !input.enabled && Number(entry.qty) > 1,
  };
  const candidate = queue.map((q, i) => (i === index ? next : q));
  const changed = labelsOfQueue([next]);
  if (changed.some((l) => l.sku.length > 114 || hasHistory(l)))
    throw Error("Generated code is too long or already has recorded history.");
  validateQueueIdentity(candidate, items);
  return candidate;
}
export function sequenceRange(entry) {
  const seq = entry.sequenceConfig || { enabled: false },
    offset = entry.copyOffset || 0;
  return {
    first: makeSequencedSku(entry.item?.sku, seq, offset),
    last: makeSequencedSku(entry.item?.sku, seq, offset + Math.max(1, Number(entry.qty) || 1) - 1),
  };
}

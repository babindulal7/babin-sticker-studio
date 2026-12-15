// Asset identity checks for a print job.
//
// A label's code is its SKU, so a SKU must stand for exactly one physical thing:
// - Two items in the library must not share a SKU.
// - Numbering units (CAM-FX3-01, -02, ...) must not produce a code another item already uses.
// - The same SKU on the same label size twice in one job is flagged as a warning (it still
//   prints), unless the queue line says these are deliberate copies (several labels for one unit,
//   or a reprint).
// The same SKU on different sizes is fine: a body label and a hidden tag for one camera.
//
// Numbered units that are not in the library yet are new codes. The rental system will not know
// them until they are added there, so they get a warning, never a silent pass.

import { labelCountFor, layoutTemplate, makeSequencedSku } from "../config/tokens.js";
import { normalizeSku } from "./importUtils.js";
import { csvSafeText } from "./csvSafety.js";

/** Library items by normalised SKU. Several items under one key means a clash. */
export function buildAssetIndex(items = []) {
  const index = new Map();
  items.forEach((item) => {
    const key = normalizeSku(item?.sku);
    if (!key) return;
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(item);
  });
  return index;
}

/** SKUs used by more than one library item: [{ sku, items }]. */
export function libraryClashes(items = []) {
  return [...buildAssetIndex(items).entries()]
    .filter(([, list]) => list.length > 1)
    .map(([sku, list]) => ({ sku, items: list }));
}

/** First and last code of each numbered queue line, for the preview. */
export function sequencePreview(labels = []) {
  const byEntry = new Map();
  labels.forEach((label) => {
    if (!label.numbered) return;
    const row = byEntry.get(label.entryIndex) || {
      entryIndex: label.entryIndex,
      name: label.item?.name || "",
      first: label.sku,
      last: label.sku,
      count: 0,
    };
    row.last = label.sku;
    row.count += 1;
    byEntry.set(label.entryIndex, row);
  });
  return [...byEntry.values()];
}

/**
 * labels: from expandQueue (each has sku, templateId, entryIndex, copyIndex, numbered, item, copies).
 * items: the library.
 * Returns { errors, warnings, duplicates, collisions, newCodes, clashes, manualClashes, sequences }.
 */
export function checkJobIdentities(labels = [], items = []) {
  const errors = [];
  const warnings = [];
  const index = buildAssetIndex(items);

  // 1. Library clashes among the SKUs this job prints.
  const jobKeys = new Set(labels.map((l) => normalizeSku(l.sku)));
  const clashes = libraryClashes(items).filter((c) => jobKeys.has(c.sku));
  clashes.forEach((c) => {
    warnings.push(
      `SKU ${c.sku} is used by ${c.items.length} items in the library (${c.items.map((i) => `"${i.name}"`).join(", ")}). Scans may be ambiguous; review the inventory when convenient.`
    );
  });

  // 2. Numbered units whose code belongs to a different library item.
  const collisions = [];
  const newCodes = [];
  const manualTaken = [];
  const manualOwners = new Map(index);
  for (const item of items) {
    const count = Math.min(labelCountFor(item), 500);
    if (count <= 1) continue;
    for (let i = 0; i < count; i++) {
      const key = normalizeSku(makeSequencedSku(item.sku, { enabled: true }, i));
      if (key && !manualOwners.has(key)) manualOwners.set(key, [item]);
    }
  }
  for (const label of labels) {
    if (label.item?.manual === true) continue;
    const key = normalizeSku(label.sku);
    if (key && !manualOwners.has(key)) manualOwners.set(key, [label.item || {}]);
  }
  labels.forEach((label) => {
    // A manual label (rack, shelf, case) is never gear: its code must not be any Library SKU, numbered or not,
    // and a new manual code is not a rental-system asset, so it gets no "add it to the rental system" warning.
    if (label.item?.manual === true) {
      const owner = (manualOwners.get(normalizeSku(label.sku)) || [])[0];
      if (owner) manualTaken.push({ sku: label.sku, owner: owner.name || "" });
      return;
    }
    if (!label.numbered) return;
    const owners = index.get(normalizeSku(label.sku)) || [];
    // The item being numbered owns its own codes; any other owner is a clash.
    const isBase = (o) =>
      (label.baseId != null && o.id === label.baseId) || normalizeSku(o.sku) === normalizeSku(label.baseSku);
    const foreign = owners.filter((o) => !isBase(o));
    if (foreign.length) {
      collisions.push({
        sku: label.sku,
        item: label.item?.name || "",
        owner: foreign[0].name || "",
      });
    } else if (!owners.length) {
      newCodes.push(label.sku);
    }
  });
  collisions.forEach((c) => {
    warnings.push(
      `Numbering "${c.item}" makes ${c.sku}, which is already the SKU of "${c.owner}". Scans may identify the other item; review the numbering if unintended.`
    );
  });
  const manualSeen = new Set();
  manualTaken.forEach((c) => {
    const key = normalizeSku(c.sku);
    if (manualSeen.has(key)) return;
    manualSeen.add(key);
    warnings.push(
      `The manual label code ${c.sku} is already the SKU of "${c.owner}". Scans may identify equipment rather than this manual label.`
    );
  });
  if (newCodes.length) {
    const sample = newCodes.slice(0, 4).join(", ");
    warnings.push(
      `${newCodes.length} numbered ${newCodes.length === 1 ? "code is" : "codes are"} new (${sample}${newCodes.length > 4 ? ", ..." : ""}). Add them to the rental system so scans there find them.`
    );
  }

  // 3. The same SKU on the same size more than once, without the line saying copies.
  const groups = new Map();
  labels.forEach((label) => {
    const key = `${normalizeSku(label.sku)}|${label.templateId}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(label);
  });
  const duplicates = [];
  groups.forEach((list) => {
    if (list.length < 2) return;
    const deliberate = list.every((l) => l.copies === true);
    if (deliberate) return;
    const t = layoutTemplate(list[0].templateId);
    duplicates.push({
      sku: list[0].sku,
      templateId: t.id,
      size: `${t.w} x ${t.h} mm`,
      count: list.length,
      entryIndexes: [...new Set(list.map((l) => l.entryIndex))],
    });
  });
  // A warning, not an error: the job still prints. Mark the line as copies to clear it.
  duplicates.forEach((d) => {
    warnings.push(
      `${d.sku} will print ${d.count} times on ${d.size}. If these are deliberate copies, mark them as copies; otherwise remove the extra.`
    );
  });

  return {
    errors,
    warnings,
    duplicates,
    collisions,
    newCodes,
    clashes,
    manualClashes: manualTaken.filter(
      (c, i) => manualTaken.findIndex((d) => normalizeSku(d.sku) === normalizeSku(c.sku)) === i
    ),
    sequences: sequencePreview(labels),
  };
}

/** Duplicate report as CSV text: one row per problem. */
export function identityReportCsv(identity) {
  const rows = [["problem", "sku", "detail"]];
  identity.clashes.forEach((c) => rows.push(["library clash", c.sku, c.items.map((i) => i.name).join(" / ")]));
  identity.collisions.forEach((c) => rows.push(["numbering collision", c.sku, `${c.item} vs ${c.owner}`]));
  identity.duplicates.forEach((d) => rows.push(["duplicate in job", d.sku, `${d.count} x ${d.size}`]));
  identity.newCodes.forEach((sku) => rows.push(["new code", sku, "not in library"]));
  (identity.manualClashes || []).forEach((c) => rows.push(["manual label uses a library SKU", c.sku, c.owner]));
  // Names come from the library, so each cell is checked against formula starts before it is quoted.
  return rows.map((r) => r.map((c) => `"${csvSafeText(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
}

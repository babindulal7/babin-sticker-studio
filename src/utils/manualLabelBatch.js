// ST-C03 / roadmap fixture FX-1: batch manual labels from pasted spreadsheet rows.
//
// The operator copies a table out of Excel or Sheets (header row first) and pastes it. Each row becomes one manual
// label line: label text, code, optional corner word and optional copies. It is the same manual label the Designer makes
// one at a time (manualLabels.js), so the same rules hold for every row:
// - nothing is added to the Library and no equipment identity is minted;
// - a code may not be a Library SKU, so a scan can never mistake the label for gear;
// - codes stay the text that was pasted, so 0007 keeps its zeros;
// - every row is checked, and the batch is queued whole or not at all, so a bad row is reported, never skipped.
// Plain data and functions, so the rules can be tested on their own.

import { parsePastedRows } from "./importRows.js";
import { normalizeSku, parseCopies } from "./importUtils.js";
import { manualLabelItem, manualLabelProblems, MANUAL_LIMITS } from "./manualLabels.js";
import { addToQueue } from "./queueAdd.js";

/** The most labels one pasted batch may queue: the same cap as one manual label line. */
export const MANUAL_BATCH_LABEL_LIMIT = MANUAL_LIMITS.labels;

/** The most rows one pasted batch may hold. */
export const MANUAL_BATCH_ROW_LIMIT = 200;

// The columns a batch reads, with the header names each one is found under (compared without case, spaces, _ or -).
export const MANUAL_BATCH_FIELDS = Object.freeze([
  { key: "title", label: "Label text", required: true, headers: ["labeltext", "text", "label", "title", "name"] },
  { key: "code", label: "Code", required: true, headers: ["code", "sku", "id", "labelcode"] },
  { key: "badge", label: "Corner word", required: false, headers: ["cornerword", "corner", "badge", "tag"] },
  {
    key: "copies",
    label: "Copies",
    required: false,
    headers: ["copies", "copy", "qty", "quantity", "count", "printcopies", "copiestoprint"],
  },
]);

const headerKey = (header) =>
  String(header ?? "")
    .toLowerCase()
    .replace(/[\s_-]+/g, "");

/** Which pasted column feeds each field: { title, code, badge, copies }, with a missing column left out. */
export function mapManualBatchHeaders(headers = []) {
  const mapping = {};
  const used = new Set();
  for (const field of MANUAL_BATCH_FIELDS) {
    for (const name of field.headers) {
      const header = headers.find((h) => !used.has(h) && headerKey(h) === name);
      if (header) {
        mapping[field.key] = header;
        used.add(header);
        break;
      }
    }
  }
  return mapping;
}

/**
 * Reads pasted text into checked label lines. Returns { error } when the text cannot be read as a table, or
 * { mapping, lines, total, blocked } where each line is { row, title, code, badge, copies, problems } (row counts from 1
 * for the first data row), total is the labels the valid lines print, and blocked lists reasons the whole batch cannot be
 * queued (a missing column, too many rows or labels, or any row with a problem).
 * items: the Library, whose SKUs a manual code must not reuse.
 */
export function prepareManualBatch(text, { items = [] } = {}) {
  const parsed = parsePastedRows(text);
  if (parsed.error) return { error: parsed.error };
  const mapping = mapManualBatchHeaders(parsed.headers);
  const missing = MANUAL_BATCH_FIELDS.filter((f) => f.required && !mapping[f.key]);
  if (missing.length) {
    const names = missing.map((f) => `"${f.label}"`).join(" and ");
    return {
      error: `The header row needs a ${names} column. Found: ${parsed.headers.join(", ")}.`,
    };
  }

  const cell = (row, key) => (mapping[key] ? String(row?.[mapping[key]] ?? "") : "");
  const firstRowForCode = new Map();
  const lines = parsed.rows.map((raw, index) => {
    const row = index + 1;
    const fields = { title: cell(raw, "title"), code: cell(raw, "code"), badge: cell(raw, "badge") };
    const problems = [];
    const copiesCell = parseCopies(cell(raw, "copies"));
    if (copiesCell.error) problems.push(copiesCell.error);
    const copies = copiesCell.copies ?? null;
    problems.push(...manualLabelProblems(fields, { qty: copies ?? 1, items }));
    const key = normalizeSku(fields.code);
    if (key) {
      if (firstRowForCode.has(key)) {
        problems.push(
          `Code ${fields.code.trim()} is already on row ${firstRowForCode.get(key)}. Give each row its own code.`
        );
      } else {
        firstRowForCode.set(key, row);
      }
    }
    return {
      row,
      title: fields.title.trim(),
      code: fields.code.trim(),
      badge: fields.badge.trim(),
      copies,
      problems,
    };
  });

  const valid = lines.filter((line) => line.problems.length === 0);
  const total = valid.reduce((sum, line) => sum + line.copies, 0);
  const blocked = [];
  const badRows = lines.length - valid.length;
  if (badRows) blocked.push(`Fix ${badRows === 1 ? "the row" : `the ${badRows} rows`} marked below before queuing.`);
  if (lines.length > MANUAL_BATCH_ROW_LIMIT)
    blocked.push(`Paste at most ${MANUAL_BATCH_ROW_LIMIT} rows at once; this has ${lines.length}.`);
  if (total > MANUAL_BATCH_LABEL_LIMIT)
    blocked.push(`These rows make ${total} labels, and one batch holds at most ${MANUAL_BATCH_LABEL_LIMIT}.`);
  return { mapping, lines, total, blocked };
}

/**
 * Adds every line of a prepared batch to the queue as un-numbered manual label copies, in pasted order, on one size
 * and with one set of options. Returns { queue, added } with queue a new array. Throws a plain message when the batch
 * cannot be queued, and then the queue passed in is left as it was: the batch joins whole or not at all.
 */
export function queueManualBatch(queue = [], batch, { templateId, options } = {}) {
  if (!batch || batch.error) throw Error(batch?.error || "Paste the rows first.");
  if (batch.blocked.length) throw Error(batch.blocked.join(" "));
  if (!batch.lines.length) throw Error("The pasted text has no rows.");
  let next = queue;
  let added = 0;
  for (const line of batch.lines) {
    const item = manualLabelItem({ title: line.title, code: line.code, badge: line.badge });
    const result = addToQueue(next, {
      item,
      templateId,
      count: line.copies,
      sequenceConfig: { enabled: false },
      options,
    });
    next = result.queue;
    added += result.added;
  }
  return { queue: next, added };
}

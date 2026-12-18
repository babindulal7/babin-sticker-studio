// The print queue can be listed in a review order without reordering the queue itself: the sheet
// packs in the order the operator built, and each row keeps the index of its queue entry so the
// quantity and remove controls always act on the right line.
import { layoutTemplate } from "../config/tokens.js";

export const QUEUE_SORT_KEYS = ["queue", "name", "sku", "template", "size", "qty"];

// layoutTemplate knows custom and Free Design sizes; an unknown legacy id still falls back the usual way.
const templateOf = (entry) => layoutTemplate(entry.templateId);

const textOf = (entry, key) => {
  if (key === "name") return entry.item?.name || "";
  if (key === "sku") return entry.item?.sku || "";
  if (key === "template") return templateOf(entry).name || "";
  return "";
};

const compareText = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });

/**
 * Sort queue entries for display.
 * @param {Array<object>} queue The print queue, in packing order.
 * @param {{ key?: string, dir?: "asc" | "desc" }} [sort]
 * @returns {Array<{ entry: object, idx: number }>} Rows with their original queue index.
 */
export function sortQueueEntries(queue, sort = {}) {
  const key = QUEUE_SORT_KEYS.includes(sort.key) ? sort.key : "queue";
  const indexed = queue.map((entry, idx) => ({ entry, idx }));
  if (key === "queue") return indexed;
  const dir = sort.dir === "desc" ? -1 : 1;

  return indexed.sort((a, b) => {
    let cmp;
    if (key === "qty") {
      cmp = (parseInt(a.entry.qty, 10) || 1) - (parseInt(b.entry.qty, 10) || 1);
    } else if (key === "size") {
      const ta = templateOf(a.entry);
      const tb = templateOf(b.entry);
      cmp = ta.w - tb.w || ta.h - tb.h;
    } else {
      cmp = compareText(textOf(a.entry, key), textOf(b.entry, key));
    }
    return cmp !== 0 ? cmp * dir : a.idx - b.idx;
  });
}

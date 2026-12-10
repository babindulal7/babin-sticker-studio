import { TEMPLATES } from "../config/tokens.js";
import { isOsUnit } from "./osUnitImport.js";
import { appendLibraryBatch } from "./libraryBatch.js";
// Explicit policy for ordinary rectangular property labels only.
// Never substitute a cable, checklist, hidden-property or warning template.
const LADDER = Object.freeze(["t4", "t3", "t2m", "t2x", "t2", "t1l", "t1"]);
export function smartSizeChoices(base) {
  const at = LADDER.indexOf(base);
  if (at < 0) return [];
  const choices = [base];
  for (const id of LADDER.slice(at + 1)) {
    const previous = TEMPLATES[choices[choices.length - 1]],
      next = TEMPLATES[id];
    if (next.w <= previous.w && next.h <= previous.h) choices.push(id);
  }
  return choices;
}
export function smartSizePlan({ item, base, quantity, numbered = false, multiple = false }) {
  if (!item?.id || !item?.sku || isOsUnit(item)) throw Error("Smart sizes are for identified local assets only.");
  if (numbered || multiple) throw Error("Choose same-SKU copies and one starting size.");
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 500)
    throw Error("Choose a total quantity of 1–500 copies.");
  const choices = smartSizeChoices(base).slice(0, 3);
  if (choices.length < 2) throw Error("Choose an ordinary starting size with a smaller supported preset.");
  let remaining = quantity;
  const rows = [];
  for (let i = 0; i < choices.length && remaining > 0; i++) {
    const qty = i === choices.length - 1 ? remaining : Math.min(7, remaining);
    rows.push({ templateId: choices[i], qty, w: TEMPLATES[choices[i]].w, h: TEMPLATES[choices[i]].h });
    remaining -= qty;
  }
  return rows;
}
export function smartReviewKey({ item, base, quantity, options, numbered = false, multiple = false }, rows) {
  return JSON.stringify([
    item.id,
    item.sku,
    item.name,
    item.category,
    base,
    quantity,
    numbered,
    multiple,
    options,
    rows,
  ]);
}
export function appendReviewedSmartQueue(queue, request, reviewedKey, items) {
  const rows = smartSizePlan(request);
  if (reviewedKey !== smartReviewKey(request, rows))
    throw Error("Review the current exact size breakdown before queuing.");
  return appendLibraryBatch(
    queue,
    [
      {
        item: request.item,
        sizes: rows.map((row) => row.templateId),
        quantities: Object.fromEntries(rows.map((row) => [row.templateId, row.qty])),
        mode: "copies",
      },
    ],
    request.options,
    items
  );
}

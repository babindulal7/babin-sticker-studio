// Queues the copies that a spreadsheet import gives each row. The lines go through the Library's batch rules, so the
// queue gains every line or none, and a line already queued with the same copies is not doubled.
import { appendLibraryLooks, librarySizes } from "./libraryLooks.js";
import { isOsUnit } from "./osUnitImport.js";
import { normalizeSku } from "./importUtils.js";

// The most labels one batch may queue. the Library batch enforces the same limit on the whole queue.
const QUEUE_LABEL_LIMIT = 10000;

/**
 * The preview rows whose copies go to the print queue: selected, valid rows that have a copies value, one per SKU. As the
 * inventory merge does, the first selected row for a SKU is the one that counts.
 */
export function copiesRowsToQueue(preparedRows = []) {
  const seen = new Set();
  const rows = [];
  for (const row of preparedRows) {
    if (!row._selected || row._changeType === "invalid" || row._copies == null) continue;
    const key = normalizeSku(row.sku);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(row);
  }
  return rows;
}

/** The labels the rows will print: their copies added together. */
export function copiesLabelTotal(rows = []) {
  return rows.reduce((total, row) => total + row._copies, 0);
}

/**
 * Adds each row's copies to the print queue, at the item's first size, in its category's look (`designFor`, see
 * libraryDesign) or the saved theme and code type (`settings`), so the lines match the ones the Library makes. Returns { queue, added }, with queue a new array.
 * Throws a plain message when the batch cannot be queued, and then the queue passed in is left as it was.
 * `items` is the library after the import, so every row finds its item.
 */
export function queueImportedCopies(queue = [], preparedRows = [], items = [], settings = {}, designFor = () => null) {
  const rows = copiesRowsToQueue(preparedRows);
  const total = copiesLabelTotal(rows);
  if (total > QUEUE_LABEL_LIMIT) {
    throw Error(
      `The copies add ${total} labels, and one batch holds at most ${QUEUE_LABEL_LIMIT}. Lower the copies, or untick the copies option.`
    );
  }
  // Nothing to queue: the library is not read at all, as before.
  if (!rows.length) return { queue, added: 0 };
  // One index of the library by SKU, so each row finds its item without scanning the library. The first item with a
  // SKU wins, as with a find. An empty entry is skipped rather than read.
  const itemsBySku = new Map();
  for (const candidate of items) {
    if (!candidate) continue;
    const key = normalizeSku(candidate.sku);
    if (!itemsBySku.has(key)) itemsBySku.set(key, candidate);
  }
  const requests = rows.map((row) => {
    const item = itemsBySku.get(normalizeSku(row.sku));
    if (!item) throw Error(`${row.sku} is not in the library after the import.`);
    if (isOsUnit(item)) {
      throw Error(
        `${item.sku} is a Rental OS unit, and its labels come from the OS import. Untick the copies option or remove this row.`
      );
    }
    const templateId = librarySizes(item, designFor(item))[0];
    return { item, sizes: [templateId], mode: "copies", quantities: { [templateId]: row._copies } };
  });
  if (!requests.length) return { queue, added: 0 };
  return appendLibraryLooks(queue, requests, { settings, items, designFor });
}

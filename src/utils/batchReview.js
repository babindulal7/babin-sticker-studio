// The check before a batch is queued: which design each selected product gets, and whether the queue accepts it. Pure, so
// the screen shows exactly what the queue will hold.
import { batchKey } from "./designerBatch.js";
import { appendDesignerDrafts, sharedDesign } from "./designerDrafts.js";
import { categoryDraft } from "./categoryDesigns.js";
import { qrScanProblems } from "./qrCheck.js";

/**
 * The design of every selected product and where it comes from:
 *   screen    the product being designed, as the form holds it
 *   own       the product's saved design
 *   category  the look saved for its category
 *   shared    the look on screen, with the product's own copies and web address
 * With `sameForAll` every other product gets the look on screen. Nothing is saved: `drafts` is only read.
 * @returns {{ item: object, key: string, draft: object, source: "screen"|"own"|"category"|"shared" }[]}
 */
export function batchRows({ selected, drafts, current, currentKey, categoryDesigns = null, sameForAll = false }) {
  return selected.map((item) => {
    const key = batchKey(item);
    if (key === currentKey) return { item, key, draft: current, source: "screen" };
    const own = drafts.get(key);
    if (!sameForAll && own) return { item, key, draft: own, source: "own" };
    const look = sameForAll ? null : categoryDraft(categoryDesigns, item);
    if (look) return { item, key, draft: look, source: "category" };
    return { item, key, draft: sharedDesign(current, own), source: "shared" };
  });
}

/**
 * The rows with the labels each adds, the reason it cannot be queued (`problem`), and whether the queue already holds it
 * with this design (`already`), and why its QR code may not scan (`codeProblems`). Every row is tried on the queue as it grows, so a row that clashes with one before it is
 * named, and a refused row does not stop the rest.
 */
export function checkRows({ queue, rows, items, settings = null }) {
  let next = queue;
  return rows.map((row) => {
    const labels = row.draft.quantity * row.draft.sizes.length;
    const codeProblems = qrScanProblems({ item: row.item, draft: row.draft, settings });
    try {
      const result = appendDesignerDrafts(next, [row.item], new Map([[row.key, row.draft]]), items);
      next = result.queue;
      return { ...row, labels, codeProblems, problem: null, already: result.added === 0 };
    } catch (error) {
      return {
        ...row,
        labels,
        codeProblems,
        problem: error.message || "This product cannot be queued.",
        already: false,
      };
    }
  });
}

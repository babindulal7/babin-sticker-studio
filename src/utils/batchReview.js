// A batch in the Designer: the look its products share, and the check before they are queued. Pure, so the screen shows
// exactly what the queue will hold.
import { suggestTemplate } from "../config/tokens.js";
import { batchKey } from "./designerBatch.js";
import { appendDesignerDrafts, sharedDesign } from "./designerDrafts.js";
import { categoryDraft } from "./categoryDesigns.js";
import { checkLibraryQueue } from "./libraryBatch.js";
import { designProblems } from "./qrCheck.js";

const suggestedSize = (item) => suggestTemplate(item.category, item.name);

/**
 * The look one product gives to the rest of its batch. A size left at the suggestion is not part of it: every product
 * then keeps its own suggested size, so a cable does not get a camera's sticker. A size chosen by hand, several sizes, or
 * a custom layer layout (which belongs to its size) is shared as it is.
 */
export function lookOf(item, draft) {
  const { editableArtwork, editableArtworkBySize } = draft.options;
  const custom = editableArtwork != null || Object.keys(editableArtworkBySize ?? {}).length > 0;
  return {
    key: batchKey(item),
    name: item.name,
    draft,
    suggested: !custom && draft.sizes.length === 1 && draft.sizes[0] === suggestedSize(item),
  };
}

/** A look as `item` wears it: never another product's web address, and with the item's own copies. */
export function wearLook(look, item, own = null) {
  const draft = sharedDesign(look.draft, own);
  return look.suggested ? { ...draft, sizes: [suggestedSize(item)] } : draft;
}

/**
 * The design of every selected product and where it comes from:
 *   screen    the product being designed, as the form holds it
 *   own       the product's saved design
 *   category  the look saved for its category
 *   look      the product that sets the batch's look, while another one is on screen
 *   shared    the batch's look
 * With `sameForAll` every other product gets exactly the sizes and look on screen. Nothing is saved: `drafts` is only
 * read. `look` is what lookOf gave for the product that sets the look.
 */
export function batchRows({ selected, drafts, current, currentKey, look, categoryDesigns = null, sameForAll = false }) {
  return selected.map((item) => {
    const key = batchKey(item);
    const row = { item, key, lookName: null };
    if (key === currentKey) return { ...row, draft: current, source: "screen" };
    const own = drafts.get(key);
    if (sameForAll) return { ...row, draft: sharedDesign(current, own), source: "shared" };
    if (own) return { ...row, draft: own, source: "own" };
    const category = categoryDraft(categoryDesigns, item);
    if (category) return { ...row, draft: category, source: "category" };
    return {
      ...row,
      draft: wearLook(look, item),
      source: key === look.key ? "look" : "shared",
      lookName: look.key === currentKey ? null : look.name,
    };
  });
}

// Adds the rows to the queue and checks it once. When a rule of the whole queue is broken, the group is halved until the
// row that breaks it is alone, so only that one is refused.
function addRows(queue, rows, items) {
  let next = queue;
  const results = rows.map((row) => {
    try {
      const result = appendDesignerDrafts(next, [row.item], new Map([[row.key, row.draft]]), items, { check: false });
      next = result.queue;
      return { labels: result.added, already: result.added === 0, problem: null };
    } catch (error) {
      return { labels: 0, already: false, problem: error.message || "This product cannot be queued." };
    }
  });
  if (next === queue) return { queue, results };
  try {
    checkLibraryQueue(next, items);
    return { queue: next, results };
  } catch (error) {
    if (rows.length === 1) return { queue, results: [{ labels: 0, already: false, problem: error.message }] };
    const half = Math.ceil(rows.length / 2);
    const first = addRows(queue, rows.slice(0, half), items);
    const second = addRows(first.queue, rows.slice(half), items);
    return { queue: second.queue, results: [...first.results, ...second.results] };
  }
}

/**
 * Checks a group of rows against the queue and hands on the queue with them in it, so a large batch can be checked group
 * by group. Each row gets the labels it adds, the reason it cannot be queued (`problem`), whether the queue already holds
 * it with this design (`already`), and why its QR code may not scan (`codeProblems`). A refused row does not stop the
 * rest. A design that would stop the print job is refused here, before it can hold up the others.
 * @returns {{ rows: object[], queue: object[] }}
 */
export function checkRows({ queue, rows, items, settings = null }) {
  const designs = rows.map((row) => designProblems({ item: row.item, draft: row.draft, settings }));
  const fine = rows.filter((_, i) => !designs[i].blocking.length);
  const added = addRows(queue, fine, items);
  const results = new Map(fine.map((row, i) => [row, added.results[i]]));
  return {
    queue: added.queue,
    rows: rows.map((row, i) => ({
      ...row,
      codeProblems: designs[i].scan,
      ...(results.get(row) ?? { labels: 0, already: false, problem: designs[i].blocking.join(" ") }),
    })),
  };
}

// The Library items opened together in the Designer, kept in Library order.

// The key the Library uses to tell items apart: the id when there is one, otherwise the SKU.
export function batchKey(item) {
  return item.id || item.sku;
}

/**
 * The Library items whose key is in the selection, in Library order, each at most once.
 * It reads the whole Library, not the filtered view. The Library drops a selected item from its selection once a
 * filter hides it, so selectedKeys is always the Library's current selection.
 */
export function batchFromSelection(items, selectedKeys) {
  const seen = new Set();
  const batch = [];
  for (const item of items) {
    const key = batchKey(item);
    if (!selectedKeys.has(key) || seen.has(key)) continue;
    seen.add(key);
    batch.push(item);
  }
  return batch;
}

/** Append selected records once, keeping prior selection and order. Does not mutate inventory or queue. */
export function appendDesignerBatch(existing, incoming) {
  const seen = new Set();
  return [...existing, ...incoming].filter((item) => {
    if (!item) return false;
    const key = batchKey(item);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

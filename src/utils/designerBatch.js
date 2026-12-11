// The Library items opened together in the Designer, kept in Library order.

// The key the Library uses to tell items apart: the id when there is one, otherwise the SKU.
export function batchKey(item) {
  return item.id || item.sku;
}

/**
 * The Library items whose key is in the selection, in Library order, each at most once.
 * It reads the whole Library, not the filtered view, so changing the filter after selecting
 * never drops a selected item, matching the Library's own bulk actions.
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

// Adding a label line to the print queue.

/**
 * Returns { queue, added }: the new queue (the old one is not changed) and how many labels it gained.
 *
 * A line that matches one already queued is merged into it. wholeSet means "make sure every unit of this
 * item is queued" (the Library's queue buttons): numbered labels then top the line up to that count, as
 * adding the counts would number units that do not exist.
 */
export function addToQueue(queue, { item, templateId, count, sequenceConfig, options, wholeSet = false }) {
  // Asking for several un-numbered labels at once means copies of one label, on purpose.
  const copies = !sequenceConfig.enabled && count > 1;
  const index = queue.findIndex(
    (q) =>
      (q.item?.sku === item.sku || (item.id != null && q.item?.id === item.id)) &&
      q.sizeVariant !== true &&
      q.templateId === templateId &&
      JSON.stringify(q.options) === JSON.stringify(options) &&
      JSON.stringify(q.sequenceConfig || { enabled: false }) === JSON.stringify(sequenceConfig)
  );
  if (index < 0) {
    const entry = { item, templateId, qty: count, sequenceConfig, options, ...(copies ? { copies } : {}) };
    return { queue: [...queue, entry], added: count };
  }
  const queued = parseInt(queue[index].qty, 10) || 1;
  const qty = wholeSet && sequenceConfig.enabled ? Math.max(queued, count) : queued + count;
  if (qty === queued) return { queue, added: 0 };
  return {
    queue: queue.map((q, i) => (i === index ? { ...q, qty, copies: Boolean(q.copies || copies) } : q)),
    added: qty - queued,
  };
}

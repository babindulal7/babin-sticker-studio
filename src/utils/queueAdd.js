// Adding a label line to the print queue.
import { serializedCopiesError } from "./serialUnits.js";
import { isCustomTemplateId } from "./customTemplate.js";
import { artworkTemplateSupported, artworkItemSupported, snapshotArtwork } from "./layoutArtwork.js";

/**
 * Returns { queue, added }: the new queue (the old one is not changed) and how many labels it gained.
 *
 * A line that matches one already queued is merged into it. wholeSet means "make sure every unit of this
 * item is queued" (the Library's queue buttons): numbered labels then top the line up to that count, as
 * adding the counts would number units that do not exist.
 */
export function addToQueue(queue, { item, templateId, count, sequenceConfig, options, wholeSet = false }) {
  // Custom labels are preview-only until their output is approved; a queue line would block the whole job.
  if (isCustomTemplateId(templateId)) throw Error("Custom sizes are preview-only for now. Choose a standard size.");
  if (options?.editableArtwork != null) {
    if (
      !artworkTemplateSupported(templateId) ||
      !artworkItemSupported(item) ||
      sequenceConfig.enabled ||
      options.codeType !== "qr"
    ) {
      throw Error("Editable artwork currently supports ordinary, non-numbered equipment QR labels in supported sizes.");
    }
    options = { ...options, editableArtwork: snapshotArtwork(options.editableArtwork) };
  }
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
    const refused = serializedCopiesError(item, count, sequenceConfig.enabled);
    if (refused) throw Error(refused);
    const entry = { item, templateId, qty: count, sequenceConfig, options, ...(copies ? { copies } : {}) };
    return { queue: [...queue, entry], added: count };
  }
  const queued = parseInt(queue[index].qty, 10) || 1;
  const qty = wholeSet && sequenceConfig.enabled ? Math.max(queued, count) : queued + count;
  if (qty === queued) return { queue, added: 0 };
  // Adding to a line that is already queued can make copies too: the total is what the line would print.
  const refused = serializedCopiesError(item, qty, sequenceConfig.enabled);
  if (refused) throw Error(refused);
  return {
    queue: queue.map((q, i) => (i === index ? { ...q, qty, copies: Boolean(q.copies || copies) } : q)),
    added: qty - queued,
  };
}

/**
 * The options a queue line carries when nothing else is chosen: the saved theme and code type. Every path that queues
 * from the Library, the batch or the spreadsheet import builds them here, in this key order, because addToQueue and
 * appendLibraryBatch compare options as JSON. A line made by one path must match the same settings made by another.
 */
export function defaultQueueOptions(settings = {}) {
  return { theme: settings.defaultTheme || "light", codeType: settings.defaultCodeType || "qr" };
}

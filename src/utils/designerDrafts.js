import { TEMPLATES } from "../config/tokens.js";
import { batchKey } from "./designerBatch.js";
import { appendLibraryBatch } from "./libraryBatch.js";
import { isOsUnit } from "./osUnitImport.js";

/** Batch drafts store appearance, not asset identity. Apply never copies a custom public URL or numbering. */
export function sharedDesign(draft, previous = null) {
  const options = { ...draft.options };
  if (options.qrConfig) {
    const qrConfig = options.qrConfig;
    options.qrConfig = {
      ...qrConfig,
      mode: qrConfig.mode === "sku-only" ? "sku-only" : "dual-purpose",
      customUrl: "",
    };
  }
  return {
    sizes: [...draft.sizes],
    quantity: previous?.quantity ?? 1,
    options,
    numbered: false,
    smart: false,
  };
}

/** All-or-nothing queue update using the existing identity and serialized-item validation. */
export function appendDesignerDrafts(queue, selected, drafts, items) {
  if (!selected.length) throw Error("Select products first.");
  let next = queue;
  let added = 0;
  for (const selectedItem of selected) {
    const live = items.find((item) => batchKey(item) === batchKey(selectedItem) && item.sku === selectedItem.sku);
    if (!live || live.manual || isOsUnit(live)) throw Error("Review the selected equipment identity before queuing.");
    const draft = drafts.get(batchKey(live));
    if (!draft) throw Error(`Save or apply a design for ${live.name} first.`);
    if (draft.numbered || draft.smart)
      throw Error(`${live.name}: queue numbered or reviewed smart-size designs individually.`);
    if (!draft.sizes?.length || draft.sizes.some((id) => !Object.hasOwn(TEMPLATES, id))) {
      throw Error("Choose approved printable sizes.");
    }
    if (!Number.isInteger(draft.quantity) || draft.quantity < 1 || draft.quantity > 500) {
      throw Error("Choose 1–500 copies per selected size.");
    }
    const result = appendLibraryBatch(
      next,
      [
        {
          item: live,
          sizes: draft.sizes,
          quantities: Object.fromEntries(draft.sizes.map((id) => [id, draft.quantity])),
          mode: "copies",
        },
      ],
      draft.options,
      items
    );
    next = result.queue;
    added += result.added;
  }
  return { queue: next, added };
}

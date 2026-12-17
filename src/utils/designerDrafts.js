import { TEMPLATES } from "../config/tokens.js";
import { batchKey } from "./designerBatch.js";
import { artworkItemSupported, artworkTemplateSupported, snapshotArtwork } from "./layoutArtwork.js";
import { appendLibraryBatch, checkLibraryQueue } from "./libraryBatch.js";
import { isOsUnit } from "./osUnitImport.js";

function cloneArtworkBySize(bySize) {
  if (!bySize || typeof bySize !== "object") return undefined;
  const out = {};
  for (const [id, elements] of Object.entries(bySize)) {
    if (artworkTemplateSupported(id) && elements != null) out[id] = snapshotArtwork(elements);
  }
  return Object.keys(out).length ? out : undefined;
}

/** The options one size of a design is queued with: its own artwork when the size and code allow it. */
export function resolveSizeOptions(baseOptions, templateId, item) {
  const { editableArtworkBySize, editableArtwork, ...rest } = baseOptions || {};
  const canArtwork =
    artworkTemplateSupported(templateId) && artworkItemSupported(item) && (rest.codeType ?? "qr") === "qr";
  if (!canArtwork) return rest;
  const raw = editableArtworkBySize?.[templateId] ?? editableArtwork;
  if (!raw) return rest;
  return { ...rest, editableArtwork: snapshotArtwork(raw) };
}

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
  if (options.editableArtwork != null) {
    options.editableArtwork = snapshotArtwork(options.editableArtwork);
  }
  if (options.editableArtworkBySize != null) {
    const cloned = cloneArtworkBySize(options.editableArtworkBySize);
    if (cloned) options.editableArtworkBySize = cloned;
    else delete options.editableArtworkBySize;
  }
  return {
    sizes: [...draft.sizes],
    quantity: previous?.quantity ?? 1,
    options,
    numbered: false,
    smart: false,
  };
}

/**
 * All-or-nothing queue update using the existing identity and serialized-item validation. The whole queue is checked once,
 * after the last product; with `check: false` the caller does that (checkLibraryQueue).
 */
export function appendDesignerDrafts(queue, selected, drafts, items, { check = true } = {}) {
  if (!selected.length) throw Error("Select products first.");
  let next = queue;
  let added = 0;
  for (const selectedItem of selected) {
    const live = items.find((item) => batchKey(item) === batchKey(selectedItem) && item.sku === selectedItem.sku);
    if (live && isOsUnit(live)) {
      throw Error(`${live.name}: labels of Rental OS units are added from the Rental OS import.`);
    }
    if (!live || live.manual) throw Error("Review the selected equipment identity before queuing.");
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
    const hasPerSizeArtwork =
      draft.sizes.length > 1 &&
      draft.options?.editableArtworkBySize &&
      Object.keys(draft.options.editableArtworkBySize).length > 0;
    if (hasPerSizeArtwork) {
      for (const sizeId of draft.sizes) {
        const result = appendLibraryBatch(
          next,
          [
            {
              item: live,
              sizes: [sizeId],
              quantities: { [sizeId]: draft.quantity },
              mode: "copies",
            },
          ],
          resolveSizeOptions(draft.options, sizeId, live),
          items,
          { check: false }
        );
        next = result.queue;
        added += result.added;
      }
    } else {
      const options =
        draft.sizes.length === 1
          ? resolveSizeOptions(draft.options, draft.sizes[0], live)
          : (() => {
              const { editableArtworkBySize: _ignored, ...rest } = draft.options || {};
              return rest;
            })();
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
        options,
        items,
        { check: false }
      );
      next = result.queue;
      added += result.added;
    }
  }
  if (check) checkLibraryQueue(next, items);
  return { queue: next, added };
}

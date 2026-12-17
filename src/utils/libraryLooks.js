// The look a product prints in when it is queued outside the Designer: the Library's queue buttons, Quick Search and the
// import's copies. They all ask here, so a product gets one sticker whichever way it is added, and adding it twice finds
// the line already queued.
import { TEMPLATES, labelCountFor, suggestTemplate } from "../config/tokens.js";
import { categoryDraft, categoryLook } from "./categoryDesigns.js";
import { batchKey } from "./designerBatch.js";
import { resolveSizeOptions } from "./designerDrafts.js";
import { appendLibraryBatch, checkLibraryQueue, isSizeId, preferredSizes } from "./libraryBatch.js";
import { isOsUnit } from "./osUnitImport.js";
import { designProblems } from "./qrCheck.js";
import { defaultQueueOptions } from "./queueAdd.js";

/**
 * The design of a product whose category has a look: its own saved design first, else the look, as in the Designer. Null
 * when its category has no look, and the product is then queued with the saved defaults.
 */
export function libraryDesign(item, { categoryDesigns = null, drafts = null } = {}) {
  if (!item || isOsUnit(item) || !categoryLook(categoryDesigns, item)) return null;
  return drafts?.get(batchKey(item)) ?? categoryDraft(categoryDesigns, item);
}

/** The sizes a product is queued in: the ones chosen on its Library row, else its design's, else the suggested one. */
export function librarySizes(item, design = null) {
  const chosen = Array.isArray(item?.preferredStickerSizes) && item.preferredStickerSizes.some(isSizeId);
  return !chosen && design?.sizes?.length ? [...design.sizes] : preferredSizes(item);
}

/** The one size that Quick Search adds and the import preview opens on: the suggested one, unless there is a design. */
export function firstLibrarySize(item, design = null) {
  const suggested = suggestTemplate(item.category, item.name);
  if (!design) return suggested;
  return librarySizes(item, design).find((id) => Object.hasOwn(TEMPLATES, id)) ?? suggested;
}

/** A design as StickerRender draws it at one size. Nothing is checked here: a preview never refuses to draw. */
export function designPreview(item, templateId, design) {
  if (!design) return null;
  const { theme, codeType, logoPlacement, fontScale, qrConfig, editableArtwork } = resolveSizeOptions(
    design.options,
    templateId,
    item
  );
  return {
    theme,
    codeType,
    logoPlacement,
    fontScale,
    qrConfig: codeType === "qr" ? (qrConfig ?? null) : null,
    editableArtwork: editableArtwork ?? null,
  };
}

/**
 * The options of one queue line. A custom layer layout belongs to one size and cannot be numbered, so numbered labels
 * keep the look's colours, code and text in the standard layout, as the Designer does. Throws when the layout would stop
 * the print job.
 */
export function libraryOptions({ item, templateId, design = null, settings = {}, numbered = false }) {
  if (!design) return defaultQueueOptions(settings);
  const options = resolveSizeOptions(design.options, templateId, item);
  if (numbered) delete options.editableArtwork;
  if (options.editableArtwork) {
    const { blocking } = designProblems({ item, draft: { sizes: [templateId], options: design.options }, settings });
    if (blocking.length) throw Error(`${item.name}: ${blocking.join(" ")} Change it in the Designer.`);
  }
  return options;
}

/**
 * Adds Library requests to the queue, each product in its own design. All or nothing: it throws, and the queue passed in
 * is left as it was, when one of them cannot be queued. `designFor` gives a product's libraryDesign.
 */
export function appendLibraryLooks(queue, requests, { settings = {}, items = [], designFor }) {
  const designs = Array.isArray(requests) ? requests.map(({ item }) => designFor(item)) : [];
  if (!designs.some(Boolean)) return appendLibraryBatch(queue, requests, defaultQueueOptions(settings), items);
  const ids = requests.map(({ item }) => item?.id);
  if (new Set(ids).size !== ids.length) throw Error("Missing or repeated equipment identity.");
  let next = queue;
  let added = 0;
  const warnings = [];
  const add = (request, options) => {
    const result = appendLibraryBatch(next, [request], options, items, { check: false });
    next = result.queue;
    added += result.added;
    warnings.push(...(result.warnings ?? []));
  };
  requests.forEach((request, i) => {
    const { item, sizes, mode } = request;
    const line = { item, design: designs[i], settings };
    const bySize = (sizes ?? []).map((templateId) => [
      templateId,
      libraryOptions({ ...line, templateId, numbered: mode === "inventory" && labelCountFor(item) > 1 }),
    ]);
    // Sizes with a layout of their own need a line each, as a batch from the Designer makes them.
    if (bySize.length < 2 || !bySize.some(([, options]) => options.editableArtwork)) {
      add(request, bySize[0]?.[1] ?? defaultQueueOptions(settings));
      return;
    }
    for (const [templateId, options] of bySize) {
      const count = mode === "inventory-copies" ? labelCountFor(item) : request.quantities?.[templateId];
      add({ item, sizes: [templateId], mode: "copies", quantities: { [templateId]: count } }, options);
    }
  });
  const combined = [...new Set([...warnings, ...checkLibraryQueue(next, items)])];
  return { queue: next, added, ...(combined.length ? { warnings: combined } : {}) };
}

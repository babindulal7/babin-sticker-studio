// Category looks: the sizes and appearance a new sticker of a category starts with, in the Designer and when the
// Library queues it (libraryLooks.js). They are kept on their own and not in the settings, because the print history hashes the settings to tell one job from the next.
import { getEquipmentType, suggestTemplate } from "../config/tokens.js";
import { sharedDesign } from "./designerDrafts.js";
import { designSignature, storableDesign } from "./productDesignStore.js";

const VERSION = 1;
const MAX_LOOKS = 100;
const CABLE_TEMPLATE = "tc";

export const EMPTY_CATEGORY_DESIGNS = Object.freeze({ version: VERSION, looks: Object.freeze({}) });

const fail = () => {
  throw Error("Invalid or unsupported saved category looks.");
};
const isPlainObject = (v) => v != null && typeof v === "object" && !Array.isArray(v);
const validName = (v) => v.length > 0 && v.length <= 60;

/** The category a product's look is kept under. Cables have their own suggested size, so they have their own look. */
export function designCategory(item) {
  if (suggestTemplate(item?.category, item?.name) === CABLE_TEMPLATE) return "Cable";
  return getEquipmentType(item?.category, item?.name);
}

// The part of a design a category keeps: no copies, no numbering, and no product's own web address.
function cleanLook(design) {
  if (!isPlainObject(design) || !Array.isArray(design.sizes)) return fail();
  const draft = storableDesign(sharedDesign({ sizes: design.sizes, options: design.options ?? {} }));
  return draft ? { sizes: draft.sizes, options: draft.options } : fail();
}

/** The saved looks, cleaned. Throws on a value this version does not know, so it is never overwritten by mistake. */
export function readCategoryDesigns(raw) {
  if (raw == null) return EMPTY_CATEGORY_DESIGNS;
  if (!isPlainObject(raw) || raw.version !== VERSION || !isPlainObject(raw.looks)) return fail();
  const entries = Object.entries(raw.looks);
  if (entries.length > MAX_LOOKS || entries.some(([name]) => !validName(name))) return fail();
  return { version: VERSION, looks: Object.fromEntries(entries.map(([name, look]) => [name, cleanLook(look)])) };
}

/** The looks with one category's look set to `design`, or removed when `design` is null. */
export function withCategoryLook(store, category, design) {
  const looks = { ...(store?.looks ?? {}) };
  if (design == null) delete looks[category];
  else looks[category] = cleanLook(design);
  return { version: VERSION, looks };
}

/** The look saved for this product's category, or null. */
export function categoryLook(store, item) {
  const category = item ? designCategory(item) : null;
  return category && Object.hasOwn(store?.looks ?? {}, category) ? store.looks[category] : null;
}

/** The design a product with no saved design starts with, or null when its category has no look. */
export function categoryDraft(store, item) {
  const look = categoryLook(store, item);
  return look ? sharedDesign(look) : null;
}

/** True when a saved look is exactly this design's sizes and appearance. */
export function sameLook(look, design) {
  const form = (d) => designSignature({ ...cleanLook(d), quantity: 1 });
  try {
    return form(look) === form(design);
  } catch {
    return false;
  }
}

/** A backup's looks joined with this computer's: the backup's look wins, and looks only this computer has stay. */
export function mergeCategoryDesigns(local, incoming) {
  return readCategoryDesigns({
    version: VERSION,
    looks: { ...readCategoryDesigns(local).looks, ...readCategoryDesigns(incoming).looks },
  });
}

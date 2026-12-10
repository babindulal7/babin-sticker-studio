import catalog from "../config/sharedStickerTemplates.v1.json" with { type: "json" };
import { TEMPLATES } from "../config/tokens.js";

export const STICKER_TEMPLATE_CATALOG = catalog.schema;

/** No arbitrary geometry supplied by the file is ever applied to the renderer. */
export function validateOsTemplateHint(hint) {
  if (hint == null) return null;
  if (
    typeof hint !== "object" ||
    Array.isArray(hint) ||
    hint.catalog !== STICKER_TEMPLATE_CATALOG ||
    Object.keys(hint).sort().join(",") !== "catalog,height_mm,id,width_mm"
  ) {
    throw new Error("Unsupported sticker template catalog. Update both apps or export without a template preference.");
  }
  const known = catalog.templates.find((t) => t.selectable_for_os && t.id === hint.id);
  const local = known && TEMPLATES[known.id];
  if (
    !local ||
    hint.width_mm !== known.width_mm ||
    hint.height_mm !== known.height_mm ||
    local.w !== known.width_mm ||
    local.h !== known.height_mm ||
    local.bleed !== known.bleed_mm ||
    local.safe !== known.safe_inset_mm
  ) {
    throw new Error("Sticker template size or version does not match. Review the export; no labels added.");
  }
  return known.id;
}

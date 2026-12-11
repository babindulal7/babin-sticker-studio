// What the designer's live preview draws: the record itself, or a sample that tests the label's text room. A sample
// is a copy of the record, never a change to it. Plain data and functions, so it can be tested on its own; the DOM
// check that finds text cut short on a drawn label is in textFit.js.

import { emWidth } from "../config/fonts.js";

export const PREVIEW_SAMPLES = [
  { id: "record", label: "This record" },
  { id: "longest", label: "Longest name in the library" },
  { id: "widest", label: "Widest characters" },
  { id: "missing", label: "Missing fields" },
];

const PRINTABLE = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i));

/** The printable ASCII characters that are widest in the sticker font, widest first. */
export function widestGlyphs(count = 6) {
  return PRINTABLE.slice()
    .sort((a, b) => emWidth(b) - emWidth(a) || a.localeCompare(b))
    .slice(0, count);
}

/**
 * The item the preview draws for a sample. "longest" copies the longest name in the library, with its short name, so
 * the label shows what that real record would print. "widest" uses the widest characters of the font, in a name and a
 * code. "missing" blanks the optional fields, so the label shows its own fallbacks. "record" (and any other id) is the
 * record itself, unchanged.
 */
export function previewSampleItem(sample, item, items = []) {
  if (!item) return item;
  if (sample === "longest") {
    const longest = (Array.isArray(items) ? items : []).reduce(
      (best, cur) => (String(cur?.name ?? "").length > String(best?.name ?? "").length ? cur : best),
      null
    );
    if (!longest) return item;
    return { ...item, name: longest.name, shortName: longest.shortName ?? "" };
  }
  if (sample === "widest") {
    const word = widestGlyphs(6).join("");
    return {
      ...item,
      name: `${word} ${word} ${word} ${word}`,
      shortName: "",
      sku: `${word}-${word}-${word}`,
      serial_number: "",
      cableLength: "",
    };
  }
  if (sample === "missing") {
    return { ...item, name: "", shortName: "", serial_number: "", cableLength: "", category: "" };
  }
  return item;
}

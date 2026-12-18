// Automatic SKUs for items that come without one, in the shop's own style: a category code, a model taken
// from the name, and a running number, like CAM-FX3-01, LEN-2470-01 or GRP-CSTAND-01.
//
// Rules:
// - A SKU that is already there (from the spreadsheet or typed in) is never changed. Only blank SKUs are made.
// - A made SKU is unique: it never matches another item's SKU, upper or lower case, nor one made earlier in
//   the same batch.
// - An item with several units owns a code per unit (CAM-FX3-01 with three units owns 01, 02 and 03), so a made SKU
//   for such an item needs all of its unit codes free too, and no made SKU may be one of them.
// - It stays short, so the barcode stays wide enough to scan: the model part is at most 6 characters.
import { getEquipmentType, labelCountFor, makeSequencedSku } from "../config/tokens.js";
// Same rule as importUtils normalizeSku (kept here so the two files do not import each other).
const normalizeSku = (sku) => (sku == null ? "" : String(sku).trim().toUpperCase());

// Category codes, matching the prefixes already used in the Booqable export.
const TYPE_CODES = {
  Camera: "CAM",
  Lens: "LEN",
  Lighting: "LGT",
  Grip: "GRP",
  Audio: "AUD",
  Wireless: "VID",
  Monitor: "MON",
  "Battery / Power": "PWR",
  Accessories: "ACC",
};

// Words that say what kind of thing an item is, not which model: never used as the model part.
const GENERIC_WORDS = new Set(
  (
    "THE AND WITH FOR OF A AN KIT SET BODY CAMERA LENS LENSES LIGHT LIGHTS STAND MOUNT CABLE CABLES BATTERY BATTERIES " +
    "CHARGER MONITOR WIRELESS VIDEO AUDIO MIC MICROPHONE TRIPOD FILTER CARD READER CASE BAG PLATE ADAPTER HEAD " +
    "ACCESSORY ACCESSORIES COMBO PRO PLUS MINI MAX NEW ONLY NO"
  ).split(" ")
);

const MAX_MODEL = 6;

/** The category code for an item: CAM, LEN, LGT, GRP, AUD, VID, MON, BAT, PWR, CBL, FIL, MED or ACC. */
export function skuCategoryCode(category = "", name = "") {
  const raw = `${category} ${name}`.toLowerCase();
  if (/\b(cable|cables|cord|lead|hdmi|xlr|bnc|sdi|usb-?c|d-?tap)\b/.test(raw)) return "CBL";
  if (/\b(filter|filters|nd|polari[sz]er|cpl|matte[ -]?box)\b/.test(raw)) return "FIL";
  if (/\bmonitor\b/.test(raw)) return "MON";
  if (/\b(cfexpress|cfast|sd card|ssd|memory card|card reader|media)\b/.test(raw)) return "MED";
  const type = getEquipmentType(category, name);
  if (type === "Battery / Power" && /batter/.test(raw)) return "BAT";
  return TYPE_CODES[type] || "ACC";
}

/** The model part of a SKU, from an item name: "Sony FX3 Camera Body" gives FX3, "Sigma 24-70 F2.8" gives 2470. */
export function skuModelCode(name = "") {
  const words = String(name)
    .toUpperCase()
    .split(/[\s/,()+&]+/)
    .map((w) => w.replace(/[^A-Z0-9]/g, ""))
    .filter(Boolean);
  // A word with a number in it is almost always the model (FX3, A7S3, 2470, AM200D, RS4, 10X10). A bare number
  // after a name word belongs to it: "DJI RS 4 Pro" gives RS4, "Blade 5 Pro" gives BLADE5.
  const i = words.findIndex((w) => /\d/.test(w) && !GENERIC_WORDS.has(w));
  if (i >= 0) {
    const prev = words[i - 1];
    const joined = /^\d+$/.test(words[i]) && prev && /^[A-Z]+$/.test(prev) && !GENERIC_WORDS.has(prev);
    return (joined ? prev + words[i] : words[i]).slice(0, MAX_MODEL);
  }
  const word = words.find((w) => w.length >= 2 && !GENERIC_WORDS.has(w));
  return word ? word.slice(0, MAX_MODEL) : "";
}

/** Every SKU in use, normalised the way the app compares them. */
export function takenSkus(items = []) {
  const taken = new Set();
  for (const item of items) {
    const key = normalizeSku(item?.sku);
    if (key) taken.add(key);
  }
  return taken;
}

// The most unit codes a made SKU is checked against. An import row has at most 500 units (its quantity limit), so an
// import never hits this cap; it only stops a stored quantity passed here from making the check slow.
const MAX_CHECKED_UNITS = 500;

/**
 * A new SKU for an item, unique against `taken` (anything with has(normalised SKU): a Set, or a unit code registry).
 * The number counts up from 01 (001 when there is no model part) until the SKU is free. An item with several units
 * (`quantity`) needs all of its unit codes free as well. The new SKU is not added to `taken`.
 */
export function makeSku({ name = "", category = "", quantity = 1 } = {}, taken = new Set(), cursors = null) {
  const model = skuModelCode(name);
  const base = [skuCategoryCode(category, name), model].filter(Boolean).join("-");
  const width = model ? 2 : 3;
  const units = Math.min(labelCountFor({ quantity }), MAX_CHECKED_UNITS);
  const start = cursors?.get(base) ?? 1;
  for (let n = start; n < 100000; n++) {
    const sku = `${base}-${String(n).padStart(width, "0")}`;
    if (isFree(sku, units, taken)) {
      cursors?.set(base, n + 1);
      return sku;
    }
  }
  // Every number of this base is taken, and a batch's taken SKUs only grow, so later calls for the base fail at once.
  cursors?.set(base, 100000);
  const error = new Error(`No free SKU left for ${base}`);
  error.code = "NO_FREE_SKU";
  throw error;
}

// A made SKU is free when no SKU is taken and, for an item with several units, none of its unit codes is taken.
function isFree(sku, units, taken) {
  if (taken.has(normalizeSku(sku))) return false;
  if (units <= 1) return true;
  for (let unit = 0; unit < units; unit++) {
    if (taken.has(normalizeSku(makeSequencedSku(sku, { enabled: true }, unit)))) return false;
  }
  return true;
}

/**
 * Fills in a SKU for each item that has none, in order, and returns new item objects (the input is not
 * changed). Items that already have a SKU are returned as they are. A made SKU is marked skuGenerated.
 * `existingItems` are other items whose SKUs must not be reused.
 */
export function fillMissingSkus(items = [], existingItems = []) {
  const taken = takenSkus([...existingItems, ...items]);
  const cursors = new Map();
  return items.map((item) => {
    if (normalizeSku(item?.sku)) return item;
    const sku = makeSku(item, taken, cursors);
    taken.add(normalizeSku(sku));
    return { ...item, sku, skuGenerated: true };
  });
}

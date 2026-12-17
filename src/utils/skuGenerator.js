// Automatic SKUs for items that come without one, in the shop's own style: a category code, a model taken
// from the name, and a running number, like CAM-FX3-01, LEN-2470-01 or GRP-CSTAND-01.
//
// Rules:
// - A SKU that is already there (from the spreadsheet or typed in) is never changed. Only blank SKUs are made.
// - A made SKU is unique: it never matches another item's SKU, upper or lower case, nor one made earlier in
//   the same batch.
// - It stays short, so the barcode stays wide enough to scan: the model part is at most 6 characters.
import { getEquipmentType } from "../config/tokens.js";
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

// The base of a made SKU ("CAM-FX3") and the width of its number: two digits after a model, three without.
function skuPattern({ name = "", category = "" } = {}) {
  const model = skuModelCode(name);
  const base = [skuCategoryCode(category, name), model].filter(Boolean).join("-");
  return { base, width: model ? 2 : 3 };
}

// The first free SKU for `base` whose number is at least `from`, with that number.
function freeSkuFrom(base, width, taken, from) {
  for (let n = from; n < 100000; n++) {
    const sku = `${base}-${String(n).padStart(width, "0")}`;
    if (!taken.has(normalizeSku(sku))) return { sku, n };
  }
  throw new Error(`No free SKU left for ${base}`);
}

/**
 * A new SKU for an item, unique against `taken` (a Set of normalised SKUs). The number counts up from 01
 * (001 when there is no model part) until the SKU is free. The new SKU is not added to `taken`.
 *
 * `cursor` (optional Map, one per batch) makes a long batch cheap. It keeps, for each base, the number the last
 * call returned, and the next search starts at that number. Every number below it was taken when it was found,
 * and taken SKUs are not freed within a batch. Starting at that number rather than after it also means a SKU
 * the caller did not add to `taken` comes back again, as it does with no cursor.
 */
export function makeSku(item = {}, taken = new Set(), cursor = null) {
  const { base, width } = skuPattern(item);
  const { sku, n } = freeSkuFrom(base, width, taken, cursor?.get(base) ?? 1);
  cursor?.set(base, n);
  return sku;
}

/**
 * Fills in a SKU for each item that has none, in order, and returns new item objects (the input is not
 * changed). Items that already have a SKU are returned as they are. A made SKU is marked skuGenerated.
 * `existingItems` are other items whose SKUs must not be reused.
 */
export function fillMissingSkus(items = [], existingItems = []) {
  const taken = takenSkus([...existingItems, ...items]);
  const cursor = new Map();
  return items.map((item) => {
    if (normalizeSku(item?.sku)) return item;
    const sku = makeSku(item, taken, cursor);
    taken.add(normalizeSku(sku));
    return { ...item, sku, skuGenerated: true };
  });
}

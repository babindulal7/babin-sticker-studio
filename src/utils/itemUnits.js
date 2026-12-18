// Physical units of an equipment line. An item owns `quantity` units, one numbered label each (CAM-FX3-01, -02, -03).
// Each unit can carry its own serial number.
//
// Storage:
// - One unit: the serial stays in `serial_number`, as it always has, so labels, import and backups read it unchanged.
//   `units[0]` holds only the unit's id.
// - Several units: each unit's serial is in `units[i].serial`. `serial_number` is then only an older serial that no unit
//   has taken yet ("unassigned"). It is cleared once a unit holds that same serial.
// - Units past the quantity exist only when they still hold a serial, so no serial is dropped by a quantity change.
//   Such extra units are not printed until the quantity covers them again.
//
// Rental OS units are authoritative and are never rewritten here.

import { labelCountFor, makeSequencedSku } from "../config/tokens.js";
import { isOsUnit } from "./osUnitImport.js";

// A serial that was never set (undefined) and one cleared to "" both mean no serial, so neither is a change.
export function serialUnchanged(before, after) {
  return (before ?? "") === (after ?? "");
}

export const UNITS_VERSION = 1;
export const SERIAL_MAX_LENGTH = 60;
export const QUANTITY_MAX = 500;

const CONTROL = /[\x00-\x1f\x7f]/;
const clean = (value) => String(value ?? "").trim();
const sameSerial = (a, b) => a.toLowerCase() === b.toLowerCase();

/** The SKU of one unit, as its label prints it: the item's SKU for one unit, numbered from it for several. */
export function unitSkuFor(item, ordinal) {
  const sku = clean(item?.sku);
  if (labelCountFor(item) <= 1) return sku;
  return makeSequencedSku(sku, { enabled: true }, ordinal - 1);
}

// The id of the unit at `index`: its stored id, or a stable fallback when it has none.
function unitIdAt(item, unit, index) {
  return typeof unit.id === "string" && unit.id ? unit.id : `${item?.id || item?.sku || "item"}-u${index + 1}`;
}

/**
 * The units of an item as the editor and table see them, in order. Stored ids are kept; a unit without one gets a
 * stable fallback id. `extra` marks a unit past the quantity that still holds a serial.
 */
export function unitsOf(item) {
  const count = labelCountFor(item);
  const stored = Array.isArray(item?.units) ? item.units : [];
  let total = count;
  stored.forEach((unit, index) => {
    if (index + 1 > total && clean(unit?.serial)) total = index + 1;
  });
  return Array.from({ length: total }, (_, index) => {
    const unit = stored[index] && typeof stored[index] === "object" ? stored[index] : {};
    const serial = index === 0 && count === 1 ? clean(item?.serial_number) : clean(unit.serial);
    return {
      id: unitIdAt(item, unit, index),
      ordinal: index + 1,
      sku: unitSkuFor(item, index + 1),
      serial,
      extra: index >= count,
    };
  });
}

/** How many units of the item have a serial, out of the quantity, and whether an older serial is still unassigned. */
export function serialSummary(item) {
  const count = labelCountFor(item);
  const units = unitsOf(item).slice(0, count);
  const filled = units.filter((unit) => unit.serial).length;
  const unassigned = count > 1 && clean(item?.serial_number) ? clean(item.serial_number) : "";
  return { filled, total: count, unassigned };
}

// A unit code ends in its number, and the part before the number is the code's prefix (CAM-FX3- for CAM-FX3-02).
const TRAILING_NUMBER = /^(.*?)(\d+)$/;
const codeKey = (sku) => (sku == null ? "" : String(sku).trim().toUpperCase());

// The highest unit number that can hold a code: the quantity, or past it a stored unit that still holds a serial.
function unitsCovered(item) {
  const count = labelCountFor(item);
  const stored = Array.isArray(item?.units) ? item.units : [];
  for (let index = stored.length - 1; index >= count; index--) {
    if (clean(stored[index]?.serial)) return index + 1;
  }
  return count;
}

/**
 * The SKUs in use, and the unit codes of items with several units, for checking a made SKU. The codes are not listed.
 * An item with several units is kept as its SKU, the number of its first code and how many units it covers. A candidate
 * is checked by its trailing number against the item that owns that number, so a stored quantity of any size costs the
 * same as a small one. `has(sku)` says whether a SKU or a unit code is in use; `add(sku)` and `addItem(item)` add one.
 */
export function createUnitCodeRegistry(items = []) {
  const exact = new Set();
  const families = new Map(); // upper-case prefix -> [{ item, start, covered }]
  const registry = {
    add(sku) {
      const key = codeKey(sku);
      if (key) exact.add(key);
      return registry;
    },
    addItem(item) {
      registry.add(item?.sku);
      if (labelCountFor(item) > 1) {
        const first = TRAILING_NUMBER.exec(unitSkuFor(item, 1));
        if (first) {
          const prefix = first[1].toUpperCase();
          if (!families.has(prefix)) families.set(prefix, []);
          families.get(prefix).push({ item, start: Number(first[2]), covered: unitsCovered(item) });
        }
      }
      return registry;
    },
    has(sku) {
      const key = codeKey(sku);
      if (exact.has(key)) return true;
      const match = TRAILING_NUMBER.exec(key);
      const owners = match ? families.get(match[1]) : undefined;
      if (!owners) return false;
      const number = Number(match[2]);
      return owners.some(({ item, start, covered }) => {
        const ordinal = number - start + 1;
        return ordinal >= 1 && ordinal <= covered && codeKey(unitSkuFor(item, ordinal)) === key;
      });
    },
  };
  items.forEach((item) => registry.addItem(item));
  return registry;
}

function serialProblem(serial) {
  if (serial.length > SERIAL_MAX_LENGTH) return `A serial number can be at most ${SERIAL_MAX_LENGTH} characters.`;
  if (CONTROL.test(serial)) return "A serial number cannot contain control characters.";
  return null;
}

/**
 * The item fields that hold these unit rows ([{ id, serial }], one per unit, in order), validated. Throws an Error with
 * the first problem. `item` supplies the quantity and any older unassigned serial.
 */
export function unitFieldsFor(item, rows) {
  const count = labelCountFor(item);
  if (!Array.isArray(rows) || rows.length < count) throw Error("Every unit needs a row.");
  const serials = rows.map((row) => clean(row.serial));
  serials.forEach((serial, index) => {
    const problem = serialProblem(serial);
    if (problem) throw Error(`Unit ${index + 1}: ${problem}`);
  });
  for (let i = 0; i < serials.length; i++) {
    if (!serials[i]) continue;
    for (let j = 0; j < i; j++) {
      if (serials[j] && sameSerial(serials[i], serials[j])) {
        throw Error(`Serial ${serials[i]} is on unit ${j + 1} and unit ${i + 1}. Each unit needs its own serial.`);
      }
    }
  }
  const legacy = count > 1 ? clean(item?.serial_number) : "";
  const units = rows.map((row, index) =>
    index === 0 && count === 1 ? { id: row.id } : { id: row.id, serial: serials[index] }
  );
  const serialNumber =
    count === 1 ? serials[0] : legacy && !serials.some((serial) => serial && sameSerial(serial, legacy)) ? legacy : "";
  return { quantity: count, units, unitsVersion: UNITS_VERSION, serial_number: serialNumber };
}

/**
 * The unit fields for changing the item to `n` units. Lowering the quantity needs the serials of the units being
 * dropped cleared first. Raising it adds blank units. Throws an Error when the change would lose or mix a serial.
 */
export function unitFieldsForCount(item, n) {
  if (!Number.isInteger(n) || n < 1 || n > QUANTITY_MAX) throw Error("Enter a whole quantity from 1 to 500.");
  const before = labelCountFor(item);
  const stored = Array.isArray(item?.units) ? item.units : [];
  let rows;
  if (n < before) {
    // Lowering keeps the first n units and drops the rest. Only a stored unit can hold a serial, so the units past n are
    // checked in `units` and just the n kept ones are built: a stored quantity of any size costs what n costs.
    const held = stored.findIndex((unit, index) => index >= n && clean(unit?.serial));
    if (held >= 0) throw Error(`Clear the serial on unit ${held + 1} before lowering the quantity.`);
    rows = Array.from({ length: n }, (_, index) => {
      const unit = stored[index] && typeof stored[index] === "object" ? stored[index] : {};
      return { id: unitIdAt(item, unit, index), serial: clean(unit.serial) };
    });
  } else {
    rows = unitsOf(item).map(({ id, serial }) => ({ id, serial }));
    for (let index = rows.length; index < n; index++) rows.push({ id: unitIdAt(item, {}, index), serial: "" });
  }
  if (n === 1 && before > 1) {
    // Back to one unit: an older unassigned serial becomes that unit's serial, unless unit 1 already has another.
    const legacy = clean(item?.serial_number);
    if (legacy) {
      const first = clean(rows[0].serial);
      if (first && !sameSerial(first, legacy)) {
        throw Error(`Unit 1 has serial ${first}. Clear the unassigned serial ${legacy} first.`);
      }
      rows[0] = { ...rows[0], serial: legacy };
    }
  }
  return unitFieldsFor({ ...item, quantity: n }, rows);
}

/** Puts pasted serials in order on the unit rows, one per line. Blank lines leave a unit without a serial. */
export function serialsFromPaste(rows, text) {
  const lines = String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n");
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  if (lines.length > rows.length) {
    throw Error(`${lines.length} serials pasted for ${rows.length} units. Raise the quantity or remove lines.`);
  }
  return rows.map((row, index) => (index < lines.length ? { ...row, serial: lines[index] } : row));
}

/**
 * Why the item's SKU cannot become `rawSku`, or null when it can. Checks against every other item and their unit SKUs,
 * and refuses while the item has queued labels, since those would print the old identity.
 */
export function skuChangeError(items, item, rawSku, queue = []) {
  const sku = clean(rawSku);
  if (!sku) return "Enter a SKU.";
  if (sku.length > 60) return "A SKU can be at most 60 characters.";
  if (CONTROL.test(sku)) return "A SKU cannot contain control characters.";
  if (labelCountFor(item) > QUANTITY_MAX) return "Enter a whole quantity from 1 to 500.";
  const key = sku.toUpperCase();
  const own = item.id || item.sku;
  const wanted =
    labelCountFor(item) > 1
      ? Array.from({ length: labelCountFor(item) }, (_, i) => makeSequencedSku(sku, { enabled: true }, i))
      : [sku];
  for (const other of items) {
    if ((other.id || other.sku) === own) continue;
    const taken = [other.sku, ...unitsOf(other).map((unit) => unit.sku)].map((s) => clean(s).toUpperCase());
    const clash = wanted.find((w) => taken.includes(w.toUpperCase()));
    if (clash || taken.includes(key)) {
      return `${clash ?? sku} is already used by ${other.name || other.sku}.`;
    }
  }
  const queued = queue.some((entry) => (entry?.item?.id || entry?.item?.sku) === own);
  if (queued)
    return "Remove this equipment's queued labels before changing its SKU, so no queued label prints the old SKU.";
  return null;
}

/**
 * The item with its units in the current shape. Safe to run on every load: an item already in shape comes back unchanged.
 * An item that cannot be normalised (duplicate serials stored by an older build) is returned as it was, not rewritten.
 */
export function normalizeItemUnits(item) {
  if (!item || typeof item !== "object" || isOsUnit(item)) return item;
  try {
    return { ...item, ...unitFieldsFor(item, unitsOf(item)) };
  } catch {
    return item;
  }
}

export function normalizeItemsUnits(items) {
  return Array.isArray(items) ? items.map(normalizeItemUnits) : items;
}

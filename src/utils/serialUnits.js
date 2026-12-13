// An item with a serial number is one physical unit. Its label prints the serial ("S/N ..."), so a copy of that label would
// put one unit's serial on two stickers. So copies above 1 of such an item are refused, wherever a queue line gets its
// quantity: the queue, the Library batch, the Designer, the spreadsheet import and Print Now.
//
// A numbered series is not copies. Each numbered label stands for a different unit, and the serial is left off numbered
// labels (unitItem in tokens.js), so it is never repeated. Numbered series keep their own rules.

/** Whether the item has a serial number, so it is one physical unit. */
export function isSerialized(item) {
  return String(item?.serial_number ?? "").trim() !== "";
}

/**
 * The reason to refuse `qty` labels of `item` as copies, or null when they are allowed. `numbered` is true for a numbered
 * series, which is never copies.
 */
export function serializedCopiesError(item, qty, numbered = false) {
  if (numbered || !isSerialized(item) || !(Number(qty) > 1)) return null;
  const name = String(item?.sku ?? "").trim() || "This item";
  return `${name} has a serial number, so it prints one label. Set its copies to 1.`;
}

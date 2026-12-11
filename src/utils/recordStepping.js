// Steps through a list of records, such as the equipment the designer lists, one record at a time.
// Records are matched by id, or by SKU when they have no id. The helpers only read the list, so the
// order on screen is the order they step through.

export function recordKey(record) {
  return record?.id || record?.sku;
}

function indexOfRecord(records, current) {
  const key = recordKey(current);
  if (key === undefined || key === null || key === "") return -1;
  return records.findIndex((record) => recordKey(record) === key);
}

// The record one step away from the current record, or null when the step would leave the list.
// When the current record is not in the list, a step forward gives the first record and a step back
// gives the last one. A step is 1 (forward) or -1 (back).
export function neighbourRecord(records, current, step) {
  if (!Array.isArray(records) || records.length === 0 || (step !== 1 && step !== -1)) return null;
  const index = indexOfRecord(records, current);
  if (index === -1) return step === 1 ? records[0] : records[records.length - 1];
  const target = index + step;
  return target >= 0 && target < records.length ? records[target] : null;
}

// "2 of 5" for the current record in the list, or "" when it is not in the list.
export function recordPosition(records, current) {
  if (!Array.isArray(records)) return "";
  const index = indexOfRecord(records, current);
  return index === -1 ? "" : `${index + 1} of ${records.length}`;
}

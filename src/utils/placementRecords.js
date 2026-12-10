import { placementAdvice, AVOID_ZONES } from "./placementGuide.js";
export const MAX_PHOTO_CHARS = 240000;
export const PLACEMENT_CHANGED = "babin-placement-changed";
export const placementKey = (item) => JSON.stringify([String(item?.id ?? ""), item?.sku ?? ""]);
const text = (v, max) => typeof v === "string" && v.length <= max && !/[\x00-\x1f\x7f]/.test(v);
const range = (n, min, max) => typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
export function cleanPlacementRecord(r) {
  if (
    !r ||
    !text(r.itemId, 256) ||
    !r.itemId ||
    !text(r.sku, 118) ||
    !r.sku ||
    r.sku !== r.sku.trim() ||
    !text(r.note, 500) ||
    !["flat", "curved", "tiny", "case"].includes(r.surface) ||
    !range(r.widthMm, 0.01, 2000) ||
    !range(r.heightMm, 0.01, 2000) ||
    !Array.isArray(r.avoid) ||
    r.avoid.some((z) => !AVOID_ZONES.includes(z)) ||
    !text(r.updatedAt, 40) ||
    !Number.isFinite(Date.parse(r.updatedAt))
  )
    throw Error("Invalid placement guide.");
  if (
    r.photo !== null &&
    (typeof r.photo !== "string" ||
      r.photo.length > MAX_PHOTO_CHARS ||
      !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(r.photo))
  )
    throw Error("Invalid placement photo.");
  if (r.marker !== null && (!r.photo || !r.marker || !range(r.marker.x, 0, 100) || !range(r.marker.y, 0, 100)))
    throw Error("Invalid placement marker.");
  const advice = placementAdvice(r);
  if (r.choice === "candidate" && !advice.ok)
    throw Error("Protected or unsuitable surface cannot be saved as a candidate.");
  if (r.choice === "alternative" && (!advice.alternative || !r.note.trim()))
    throw Error("Describe a safer alternative.");
  if (!["candidate", "alternative"].includes(r.choice)) throw Error("Choose a placement decision.");
  return {
    itemId: r.itemId,
    sku: r.sku,
    surface: r.surface,
    widthMm: r.widthMm,
    heightMm: r.heightMm,
    avoid: [...new Set(r.avoid)],
    choice: r.choice,
    note: r.note,
    photo: r.photo,
    marker: r.marker === null ? null : { x: r.marker.x, y: r.marker.y },
    updatedAt: r.updatedAt,
  };
}
const key = (r) => placementKey({ id: r.itemId, sku: r.sku });
export function readPlacementStore(raw) {
  if (raw == null) return { version: 1, records: [] };
  if (
    raw.version !== 1 ||
    !Array.isArray(raw.records) ||
    raw.records.length > 200 ||
    JSON.stringify(raw).length > 2000000
  )
    throw Error("Placement storage is invalid, too large or newer than this app.");
  const records = raw.records.map(cleanPlacementRecord);
  if (new Set(records.map(key)).size !== records.length) throw Error("Duplicate placement identity.");
  return { version: 1, records };
}
export function putPlacementRecord(raw, record, expected = null) {
  const local = readPlacementStore(raw),
    next = cleanPlacementRecord(record),
    old = local.records.find((r) => key(r) === key(next)) || null;
  if (JSON.stringify(old) !== JSON.stringify(expected)) throw Error("Guide changed. Reopen it before saving.");
  return readPlacementStore({
    version: 1,
    records: [...local.records.filter((r) => key(r) !== key(next)), next],
  });
}
export function mergePlacementStores(local, incoming) {
  const a = readPlacementStore(local),
    b = readPlacementStore(incoming),
    keys = new Set(a.records.map(key));
  return readPlacementStore({
    version: 1,
    records: [...a.records, ...b.records.filter((r) => !keys.has(key(r)))],
  });
}

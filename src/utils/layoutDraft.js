// ST-18 draft geometry, not a production template/export format. Code footprint includes a reserved quiet zone.
const TYPES = ["logo", "name", "sku", "code", "caption"];
const TEXT_TYPES = ["name", "sku", "caption"];
export const DRAFT_TEXT_DEFAULTS = Object.freeze({
  name: "Equipment name",
  sku: "ASSET-01",
  caption: "Property of Babin Rentals",
});
const ALIGNMENTS = ["left", "center", "right"];
function validTextStyle(e) {
  if (!TEXT_TYPES.includes(e.id)) return e.text === undefined && e.fontMm === undefined && e.align === undefined;
  return (
    (e.text === undefined ||
      (typeof e.text === "string" && e.text.length <= 80 && !/[\u0000-\u001f\u007f]/.test(e.text))) &&
    (e.fontMm === undefined || (Number.isFinite(e.fontMm) && e.fontMm >= 1.8 && e.fontMm <= 5)) &&
    (e.align === undefined || ALIGNMENTS.includes(e.align))
  );
}
export function draftText(e) {
  return e.text ?? DRAFT_TEXT_DEFAULTS[e.id] ?? "";
}
/** Real equipment previews bind identity fields; saved sample text never replaces an asset's name or SKU. */
export function boundDraftText(element, item = null) {
  if (item && element.id === "name") return String(item.name ?? "").trim();
  if (item && element.id === "sku") return String(item.sku ?? "").trim();
  return draftText(element);
}
export function editDraftText(elements, id, updates) {
  if (!validateLayoutDraft(elements) || !TEXT_TYPES.includes(id) || !updates || typeof updates !== "object")
    return { ok: false, elements };
  if (Object.keys(updates).some((key) => !["text", "fontMm", "align"].includes(key))) return { ok: false, elements };
  const element = elements.find((e) => e.id === id);
  if (!element || element.locked) return { ok: false, elements };
  const next = elements.map((e) => (e.id === id ? { ...e, ...updates } : e));
  return validateLayoutDraft(next) ? { ok: true, elements: next } : { ok: false, elements };
}
export const DEFAULT_LAYOUT_DRAFT = Object.freeze(
  [
    { id: "logo", x: 4, y: 4, w: 15, h: 10, locked: false },
    { id: "name", x: 21, y: 4, w: 24, h: 7, locked: false },
    { id: "sku", x: 21, y: 12, w: 24, h: 6, locked: false },
    { id: "caption", x: 4, y: 21, w: 41, h: 5, locked: false },
    { id: "code", x: 48, y: 5, w: 19, h: 19, locked: true },
  ].map(Object.freeze)
);
export const DRAFT_SIZE = Object.freeze({ w: 70, h: 30 });
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export function validateLayoutDraft(elements) {
  if (
    !Array.isArray(elements) ||
    elements.length !== TYPES.length ||
    new Set(elements.map((e) => e?.id)).size !== TYPES.length
  )
    return false;
  if (
    !elements.every(
      (e) =>
        e &&
        TYPES.includes(e.id) &&
        [e.x, e.y, e.w, e.h].every(Number.isFinite) &&
        e.w > 0 &&
        e.h > 0 &&
        e.x >= 2 &&
        e.y >= 2 &&
        e.x + e.w <= 68 &&
        e.y + e.h <= 28 &&
        typeof e.locked === "boolean" &&
        validTextStyle(e)
    )
  )
    return false;
  const code = elements.find((e) => e.id === "code");
  if (!code || !code.locked || code.w < 19 || code.h < 19) return false;
  return elements.every((e, i) => elements.slice(i + 1).every((other) => !overlap(e, other)));
}
export function moveDraftElement(elements, id, x, y) {
  if (!validateLayoutDraft(elements) || !Number.isFinite(x) || !Number.isFinite(y)) return { ok: false, elements };
  const target = elements.find((e) => e.id === id);
  if (!target || target.locked) return { ok: false, elements };
  const next = elements.map((e) => (e.id === id ? { ...e, x: Math.round(x * 2) / 2, y: Math.round(y * 2) / 2 } : e));
  return validateLayoutDraft(next) ? { ok: true, elements: next } : { ok: false, elements };
}
/** Deliberate code-area editing keeps the protected footprint locked, square and at least 19 mm. */
export function adjustDraftCode(elements, { x, y, side } = {}) {
  if (!validateLayoutDraft(elements)) return { ok: false, elements };
  const code = elements.find((element) => element.id === "code");
  const dimensions = [x ?? code.x, y ?? code.y, side ?? Math.min(code.w, code.h)];
  if (!dimensions.every(Number.isFinite)) return { ok: false, elements };
  const [nextX, nextY, nextSide] = dimensions.map((value) => Math.round(value * 2) / 2);
  const next = elements.map((element) =>
    element.id === "code" ? { ...element, x: nextX, y: nextY, w: nextSide, h: nextSide } : element
  );
  return validateLayoutDraft(next) ? { ok: true, elements: next } : { ok: false, elements };
}
export function setDraftLock(elements, id, locked) {
  if (
    !validateLayoutDraft(elements) ||
    id === "code" ||
    typeof locked !== "boolean" ||
    !elements.some((e) => e.id === id)
  )
    return { ok: false, elements };
  return { ok: true, elements: elements.map((e) => (e.id === id ? { ...e, locked } : e)) };
}

/** Resize a draft layer on the same half-mm grid, with the same safe-area and overlap rules as movement. */
export function resizeDraftElement(elements, id, w, h) {
  if (!validateLayoutDraft(elements) || !Number.isFinite(w) || !Number.isFinite(h)) {
    return { ok: false, elements };
  }
  const target = elements.find((e) => e.id === id);
  if (!target || target.locked || id === "code" || w < 2 || h < 2) return { ok: false, elements };
  const next = elements.map((e) => (e.id === id ? { ...e, w: Math.round(w * 2) / 2, h: Math.round(h * 2) / 2 } : e));
  return validateLayoutDraft(next) ? { ok: true, elements: next } : { ok: false, elements };
}

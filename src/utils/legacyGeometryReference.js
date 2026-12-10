// Verified by read-only extraction of Sticker(1).rar / Sticker/BabinRentals-StickerApp.jsx,
// lines 44–53. Source SHA-256: eb592f6ec4f5f167d3f8497743f05b7892b8ea01539982422036b343ed0ffd3b.
// Historical geometry, NOT production templates. Old IDs must never be silently reinterpreted.
const rows = [
  ["t1", "Micro Sticker", 32, 10, 1, 1],
  ["t1l", "45 x 15 Sticker + Logo", 45, 15, 1.2, 1.4],
  ["t2", "Small Sticker", 35, 18, 1.2, 1.5],
  ["t2l", "45 x 25 Sticker + Logo", 45, 25, 1.4, 1.8],
  ["tc", "Cable Wrap Sticker", 98, 15, 1.2, 1.6],
  ["t2m", "Medium Sticker", 60, 22, 1.6, 2],
  ["t3", "Main Standard Sticker", 70, 30, 2, 2.5],
  ["t4", "Large Sticker", 100, 45, 3, 4],
];

export const LEGACY_GEOMETRY = Object.freeze(Object.fromEntries(
  rows.map(([oldId, name, w, h, bleed, safe]) => [oldId, Object.freeze({ oldId, name, w, h, bleed, safe })])
));

export const LEGACY_PROOF_CANDIDATES = Object.freeze([
  LEGACY_GEOMETRY.t2,
  LEGACY_GEOMETRY.t2m,
]);

export function legacyGeometryFor(oldId) {
  return typeof oldId === "string" && Object.hasOwn(LEGACY_GEOMETRY, oldId)
    ? { ...LEGACY_GEOMETRY[oldId] }
    : null;
}

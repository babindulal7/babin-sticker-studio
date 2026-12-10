// Advice only; the operator must confirm manufacturer-safe placement on the actual item.
export const AVOID_ZONES = [
  "vent",
  "contact",
  "serial_plate",
  "control",
  "moving_part",
  "safety_label",
  "lens_surface",
  "heat_sink",
];
const SURFACES = new Set(["flat", "curved", "tiny", "case"]);
export function placementAdvice({ surface, avoid = [], widthMm, heightMm } = {}) {
  if (
    !SURFACES.has(surface) ||
    !Array.isArray(avoid) ||
    avoid.some((zone) => !AVOID_ZONES.includes(zone)) ||
    !Number.isFinite(widthMm) ||
    !Number.isFinite(heightMm) ||
    widthMm <= 0 ||
    heightMm <= 0
  ) {
    return {
      ok: false,
      message: "Enter a valid surface and measured clear area.",
      alternative: null,
    };
  }
  if (avoid.length)
    return {
      ok: false,
      message: "Do not cover a protected area.",
      alternative: "Choose another clear, manufacturer-approved surface or the protective case.",
    };
  if (surface === "curved" || surface === "tiny")
    return {
      ok: false,
      message: "Flat sticker adhesion and scan reliability are uncertain.",
      alternative: "Use a manufacturer-approved clear flat area or a case label; test scan before application.",
    };
  if (widthMm < 32 || heightMm < 10)
    return {
      ok: false,
      message: "Clear area is smaller than the smallest standard label.",
      alternative: "Choose a larger clear surface or use a case label.",
    };
  const sizes = [
    [100, 45],
    [70, 30],
    [51, 25],
    [45, 15],
    [32, 10],
  ];
  const fit = sizes.find(([w, h]) => w <= widthMm && h <= heightMm);
  return {
    ok: true,
    message: "Candidate area fits an existing label size. Confirm clearance, adhesion and scan before application.",
    sizeMm: fit,
    alternative: null,
  };
}

// Custom label sizes: validated millimetre dimensions, the shapes (rectangle, rounded rectangle and
// cable flag), safe areas and the smallest code a size can print. Plain data and plain functions, no
// screen code, so it can be tested on its own. TEMPLATES stay as they are: custom sizes reach the
// nesting, PDF, SVG/PLT and preview code in a later change.

import { codeQuietZoneMm, labelPadMm, QR_FRAME_MM } from "../config/tokens.js";
import { LABEL_LENGTH_LIMIT_MM, ROLL_WIDTH_LIMIT_MM } from "./mediaProfiles.js";
import { minQrModuleMm, qrVersionFor } from "./jobPlanner.js";

export const CUSTOM_SHAPES = ["rect", "rounded", "cable"];

// The largest code version the planner prints. qrVersionFor reports 11 when the text does not fit.
const MAX_QR_VERSION = 10;
const EPS = 1e-6;

// A millimetre value from a number or from typed text. Blank, other text and infinite values give null.
export function parseMm(raw) {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw === "string" && /^\s*-?(\d+(\.\d*)?|\.\d+)\s*$/.test(raw)) return Number(raw);
  return null;
}

const inRange = (v, [min, max]) => v >= min && v <= max;
const rangeText = ([min, max]) => `from ${min} to ${max} mm`;

// Checks a size before anything uses it. Width and height take the die-cut roll limits from
// mediaProfiles.js. Only a rounded rectangle has a corner radius, and it can be at most half the
// shorter side. Returns { ok, errors, size }, where size holds the numbers when ok.
export function validateCustomSize(input) {
  const raw = input ?? {};
  const shape = raw.shape ?? "rect";
  const errors = [];
  if (!CUSTOM_SHAPES.includes(shape)) errors.push("Shape must be a rectangle, a rounded rectangle or a cable flag.");

  const w = parseMm(raw.w);
  const h = parseMm(raw.h);
  if (w === null) errors.push("Width must be a number of mm.");
  else if (!inRange(w, ROLL_WIDTH_LIMIT_MM)) errors.push(`Width must be ${rangeText(ROLL_WIDTH_LIMIT_MM)}.`);
  if (h === null) errors.push("Height must be a number of mm.");
  else if (!inRange(h, LABEL_LENGTH_LIMIT_MM)) errors.push(`Height must be ${rangeText(LABEL_LENGTH_LIMIT_MM)}.`);

  const blank = raw.radius === undefined || raw.radius === null || raw.radius === "";
  const radius = blank ? 0 : parseMm(raw.radius);
  if (radius === null) errors.push("Corner radius must be a number of mm.");
  else if (shape === "rounded") {
    if (radius <= 0) errors.push("A rounded rectangle needs a corner radius above 0 mm.");
    else if (w !== null && h !== null && radius > Math.min(w, h) / 2 + EPS) {
      errors.push(`Corner radius must be at most ${Math.min(w, h) / 2} mm, half the shorter side.`);
    }
  } else if (radius !== 0) errors.push("Only a rounded rectangle can have rounded corners.");

  if (errors.length) return { ok: false, errors, size: null };
  return { ok: true, errors, size: { shape, w, h, radius } };
}

// Outside size (mm) of a code's box on a custom label, following qrOuterMm for a template. A cable
// flag keeps the cable rule: 3 mm less than its height.
export function customQrOuterMm({ w, h, shape = "rect", hasContents = false }) {
  if (shape === "cable") return Math.max(0, h - 3);
  const inner = h - labelPadMm({ h }, hasContents) * 2;
  return Math.max(0, Math.min(inner, w * (h <= 25 && w <= 45 ? 0.38 : 0.44)));
}

// Width (mm) of the code's squares: the box less its white margin and thin frame, as qrSizeMm works it
// out for a template. The micro tag (t1) has no frame and keeps its own rule, so it is not reproduced.
export function customQrSizeMm({ w, h, shape = "rect", theme = "light", hasContents = false }) {
  const outer = customQrOuterMm({ w, h, shape, hasContents });
  if (!outer) return 0;
  const inset = theme !== "dark" ? codeQuietZoneMm("warning", h) + QR_FRAME_MM : codeQuietZoneMm(theme, h);
  return Math.max(0, outer - inset * 2);
}

// Default inset (mm) of the safe guide from each edge, by label height. Each band is at least the safe
// guide of every template in it, so a custom label never allows content closer to the cut.
export const SAFE_INSET_BANDS_MM = [
  { maxH: 10, inset: 1 },
  { maxH: 19, inset: 1.6 },
  { maxH: 30, inset: 2.5 },
  { maxH: 45, inset: 4 },
];

export function defaultSafeInsetMm(h) {
  const band = SAFE_INSET_BANDS_MM.find((b) => h <= b.maxH);
  return band ? band.inset : SAFE_INSET_BANDS_MM[SAFE_INSET_BANDS_MM.length - 1].inset;
}

// The safe area: the rectangle inside the safe guide. On a rounded label the corner keeps its centre
// and loses the inset from its radius, so the radius drops by the inset and never goes below 0.
export function safeAreaMm({ w, h, shape = "rect", radius = 0 }) {
  const inset = defaultSafeInsetMm(h);
  return {
    inset,
    x: inset,
    y: inset,
    w: Math.max(0, w - inset * 2),
    h: Math.max(0, h - inset * 2),
    radius: shape === "rounded" ? Math.max(0, radius - inset) : 0,
  };
}

// Whether a code of this text prints large enough at this size. Each square of the code (a module) must
// be at least the minimum for its paper (minQrModuleMm), and a roll uses its own, stricter minimum that
// follows the roll's print resolution when it is known (dpi). Pass the real code text:
// its length sets the code's version and so its number of squares. Call this on a size that has passed
// validateCustomSize.
export function codeSizeCheck({
  w,
  h,
  shape = "rect",
  theme = "light",
  hasContents = false,
  text = "",
  paperSize = "A4",
  dpi = null,
}) {
  const qrMm = customQrSizeMm({ w, h, shape, theme, hasContents });
  const version = qrVersionFor(text);
  const moduleMm = qrMm / (17 + 4 * version);
  const minModuleMm = minQrModuleMm({ roll: paperSize === "Roll", dpi });
  const warnings = [];
  if (qrMm <= 0) warnings.push("There is no room for a code at this size.");
  else if (moduleMm < minModuleMm - EPS) {
    warnings.push(
      `Each square of the code would print ${moduleMm.toFixed(3)} mm wide, below the ${minModuleMm} mm minimum. Use a larger label or a shorter code.`
    );
  }
  if (version > MAX_QR_VERSION)
    warnings.push("This code holds more text than the largest code size. Use a shorter code.");
  return { qrMm, version, moduleMm, minModuleMm, ok: warnings.length === 0, warnings };
}

// The read-only geometry proof draws rectangles and rounded rectangles only. A cable flag can be
// validated and measured here, but it has no proof yet, so the preview says so instead of failing.
export const PROOF_SHAPES = ["rect", "rounded"];
export function geometryProofSupports(shape) {
  return PROOF_SHAPES.includes(shape);
}

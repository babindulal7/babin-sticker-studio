// How big a label's QR and barcode really come out, and how much white sits around them.
//
// A scanner finds a code by its blank border (the quiet zone). Without one, a frame line, a label edge or the
// text beside the code reads as part of it and the scan fails. The zones here are counted in the code's own
// squares or bars (modules), because that is how scanners measure them:
// - QR: 4 modules on labels 25 mm and taller (the QR standard), 2 on smaller labels, where 4 would make the
//   squares too small to print. The 2-module zone is a deliberate, nonstandard compromise: ISO/IEC 18004 asks
//   for 4. Most phone and handheld scanners read 2, but that is not guaranteed. The decode tests here only show
//   that the drawn code is correct and unclipped; whether a printed small label scans on Babin's own scanners
//   is a separate check done with the printed test sheet in the printer test kit.
// - Code 128: 10 modules at each end (the barcode standard).
import QRCode from "qrcode";
import JsBarcode from "jsbarcode";
import {
  codeQuietZoneMm,
  labelPadMm,
  layoutTemplate,
  QR_FRAME_MM,
  qrOuterMm,
  qrSizeMm,
  resolveCodeType,
} from "../config/tokens.js";

export const QR_ERROR_LEVEL = "M";
export const QR_QUIET_MODULES = { large: 4, small: 2 };
export const BARCODE_QUIET_MODULES = 10;
// Narrowest bar that scans reliably on a sheet printer (7.5 mil). On a thermal roll a bar must be at least
// two printer dots wide, or the printer rounds bars to uneven widths.
export const MIN_BAR_MM_SHEET = 0.19;
export function minBarMm({ roll = false, dpi = 203 } = {}) {
  if (!roll) return MIN_BAR_MM_SHEET;
  const d = Number.isFinite(dpi) && dpi > 0 ? dpi : 203;
  return Math.round((2 * 25.4 * 1000) / d) / 1000;
}
// Labels print at 96 px per mm-inch: BarcodeSvg's bar width is in these px.
const ARTWORK_PX_PER_MM = 96 / 25.4;

// The micro label draws its QR without a panel. The white label around it is its border: 0.9 mm to the edge.
const MICRO_EDGE_MM = 0.9;

/** Squares across the QR for this text, as QrCodeSvg draws it. null when the text cannot be encoded. */
export function qrModuleCount(text, errorCorrectionLevel = QR_ERROR_LEVEL) {
  const value = String(text ?? "");
  if (!value) return null;
  const ec = ["L", "M", "Q", "H"].includes(errorCorrectionLevel) ? errorCorrectionLevel : QR_ERROR_LEVEL;
  try {
    return QRCode.create(value, { errorCorrectionLevel: ec }).modules.size;
  } catch {
    return null;
  }
}

/** Quiet zone a label of this height should keep around its QR, in modules. */
export function qrQuietTarget(labelHeightMm) {
  return labelHeightMm >= 25 ? QR_QUIET_MODULES.large : QR_QUIET_MODULES.small;
}

/**
 * Blank modules to draw around the code inside its box, so the white around the squares (the box's own white
 * gap plus this margin) reaches `target` modules. Each added module makes the squares a little smaller, so the
 * smallest margin that reaches the target is used.
 */
export function qrMarginModules({ drawMm, gapMm = 0, modules, target }) {
  if (!(drawMm > 0) || !(modules > 0) || !(target > 0)) return 0;
  for (let m = 0; m < target; m++) {
    const moduleMm = drawMm / (modules + 2 * m);
    if (gapMm + m * moduleMm >= target * moduleMm - 1e-9) return m;
  }
  return target;
}

// White (mm) between the code's box edge and its squares, before any margin is added, as StickerRender draws it.
export function qrGapMm(t, theme) {
  const framed = theme !== "dark" && t.id !== "t1";
  if (framed) return codeQuietZoneMm("warning", t.h);
  if (theme === "dark") return codeQuietZoneMm("dark", t.h);
  return t.id === "t1" ? MICRO_EDGE_MM : codeQuietZoneMm(theme, t.h);
}

/**
 * The QR on a label: squares across, margin drawn inside the box, the size of one square and the quiet zone
 * around the squares (both in mm and in modules). null when the label has no QR or the text cannot be encoded.
 */
export function labelQrGeometry(
  templateId,
  text,
  {
    theme = "light",
    hasContents = false,
    errorCorrectionLevel = QR_ERROR_LEVEL,
    legacy = false,
    outerMm = null,
    paperSize = "A4",
    rollDpi = null,
  } = {}
) {
  if (!legacy && outerMm == null) {
    const adaptive = sideLogoQrGeometry(templateId, text, { theme, errorCorrectionLevel, paperSize, rollDpi });
    if (adaptive) return adaptive;
  }
  const t = layoutTemplate(templateId);
  if (!t) return null;
  const framed = theme !== "dark" && t.id !== "t1";
  const inset = framed ? codeQuietZoneMm("warning", t.h) + QR_FRAME_MM : codeQuietZoneMm(theme, t.h);
  const drawMm = outerMm != null ? Math.max(0, outerMm - inset * 2) : qrSizeMm(templateId, { theme, hasContents });
  const modules = qrModuleCount(text, errorCorrectionLevel);
  if (!drawMm || !modules) return null;
  const gapMm = qrGapMm(t, theme);
  const target = qrQuietTarget(t.h);
  const marginModules = qrMarginModules({ drawMm, gapMm, modules, target });
  const moduleMm = drawMm / (modules + 2 * marginModules);
  const quietMm = gapMm + marginModules * moduleMm;
  return {
    modules,
    marginModules,
    moduleMm,
    quietMm,
    quietModules: quietMm / moduleMm,
    targetQuietModules: target,
  };
}

// First approved three-column layout: ordinary rectangular equipment labels.
export const SIDE_LOGO_TEMPLATE_IDS = Object.freeze(["t2x", "t2l", "t2m", "t3"]);

/**
 * Keep the right-hand code near a quarter of the label width when the payload permits it.
 * Expand to the smallest available scan-safe square instead of blindly shrinking a dense URL.
 * Geometry is shared by the renderer and QR printability panel.
 */
export function sideLogoQrGeometry(templateId, payload, options = {}) {
  if (!SIDE_LOGO_TEMPLATE_IDS.includes(templateId)) return null;
  const { theme = "light", errorCorrectionLevel = QR_ERROR_LEVEL, paperSize = "A4", rollDpi = 203 } = options;
  const t = layoutTemplate(templateId);
  const modules = qrModuleCount(payload, errorCorrectionLevel);
  if (!modules) return null;
  const targetQuietModules = qrQuietTarget(t.h);
  const gapMm = qrGapMm(t, theme);
  const inset = gapMm + (theme === "dark" ? 0 : QR_FRAME_MM);
  const dpi = Number.isFinite(rollDpi) && rollDpi > 0 ? rollDpi : 203;
  const minModuleMm = paperSize === "Roll" ? Math.round((3 * 25.4 * 1000) / dpi) / 1000 : 0.25;
  const maxOuterMm = qrOuterMm(templateId);
  const preferred = Math.min(maxOuterMm, t.w * 0.25);
  const measure = (outerMm) => {
    const drawMm = Math.max(0, outerMm - 2 * inset);
    const marginModules = qrMarginModules({ drawMm, gapMm, modules, target: targetQuietModules });
    const moduleMm = drawMm / (modules + marginModules * 2);
    const quietModules = moduleMm > 0 ? (gapMm + marginModules * moduleMm) / moduleMm : 0;
    return { outerMm, drawMm, modules, marginModules, moduleMm, quietModules, targetQuietModules, minModuleMm };
  };
  const safe = (geometry) =>
    geometry.moduleMm >= minModuleMm - 1e-6 && geometry.quietModules >= targetQuietModules - 1e-6;
  const first = measure(preferred);
  if (safe(first)) return { ...first, safe: true };
  for (let width = preferred + 0.25; width < maxOuterMm; width += 0.25) {
    const geometry = measure(width);
    if (safe(geometry)) return { ...geometry, safe: true };
  }
  const last = measure(maxOuterMm);
  return { ...last, safe: safe(last) };
}

/** The value a barcode holds: printable ASCII only, as Code 128 set B carries it. */
export function barcodeValue(value) {
  return String(value ?? "")
    .trim()
    .replace(/[^\x20-\x7E]/g, "");
}

/** Bars and spaces (modules) in the Code 128 symbol for this text, without its quiet zones. */
export function code128Modules(text) {
  const value = barcodeValue(text);
  if (!value) return null;
  try {
    const target = {};
    JsBarcode(target, value, { format: "CODE128", margin: 0, displayValue: false });
    return target.encodings.map((e) => e.data).join("").length;
  } catch {
    return null;
  }
}

/**
 * Width (mm) StickerRender gives a barcode on this label, and the bar width (px at 96 dpi) it draws with.
 * Keep in step with StickerRender: the cable flag puts it in one end panel, the 45 x 15 tag beside the
 * logo, Flight Case labels (45 mm and taller) in the top row at 60% of the text width, every other label
 * in the text column.
 */
export function labelBarcodeSlot(templateId, { hasContents = false, logoHidden = false } = {}) {
  const t = layoutTemplate(templateId);
  if (!t) return null;
  if (t.id === "tc") return { widthMm: (t.w - 14 - 3) / 2, barPx: 1 };
  const textW = t.w - labelPadMm(t, hasContents) * 2;
  if (t.id === "t1l") return { widthMm: textW - (logoHidden ? 0 : 13 + 1.2), barPx: 1 };
  if (t.h >= 45) return { widthMm: textW * 0.6, barPx: 1 };
  return { widthMm: textW, barPx: 1.2 };
}

/**
 * The barcode on a label: total modules with both quiet zones, the printed width of one bar, and the quiet
 * zone at each end in mm. A barcode is drawn at its own width and only ever shrunk to fit its space.
 */
export function labelBarcodeGeometry(templateId, text, opts = {}) {
  const slot = labelBarcodeSlot(templateId, opts);
  const symbol = code128Modules(text);
  if (!slot || !symbol) return null;
  const modules = symbol + 2 * BARCODE_QUIET_MODULES;
  const naturalBarMm = slot.barPx / ARTWORK_PX_PER_MM;
  const barMm = Math.min(naturalBarMm, slot.widthMm / modules);
  return {
    modules,
    barMm,
    widthMm: barMm * modules,
    quietMm: barMm * BARCODE_QUIET_MODULES,
  };
}

// The thinnest barcode bar the app prints: two dots on a 203 dpi thermal roll (0.25 mm). Thinner bars warned
// and then failed on the shop's USB scanner in the 13 Dec printer test, so one rule for every printer.
export const SCANNABLE_BAR_MM = minBarMm({ roll: true, dpi: 203 });

/**
 * The code a label really prints. Settings and label size decide first (resolveCodeType). A barcode whose
 * bars would come out thinner than SCANNABLE_BAR_MM, because the SKU is long or the label is small, prints a
 * QR code instead, so no label leaves the printer with a barcode that cannot scan. The 32 x 10 mm micro label
 * (t1) has no barcode layout at all, so a barcode asked for there prints a QR code too.
 */
export function labelCodeType({ templateId, requested, settings, sku, hasContents = false, logoHidden = false }) {
  const code = resolveCodeType({ templateId, requested, settings });
  if (code !== "barcode") return code;
  if (layoutTemplate(templateId).id === "t1") return "qr";
  // Code 128 carries printable ASCII only. A SKU with anything else (accents, an en dash, Greek) would be
  // printed as a barcode of a different value, the SKU with those characters dropped, so it prints a QR code
  // instead. An empty SKU has nothing to encode, so it gets a QR code too rather than an empty barcode.
  const text = String(sku ?? "").trim();
  if (!text || barcodeValue(text) !== text) return "qr";
  return barcodeTooThin(templateId, sku, { hasContents, logoHidden }) ? "qr" : code;
}

/** True when this SKU's barcode on this label would have bars thinner than SCANNABLE_BAR_MM. */
export function barcodeTooThin(templateId, sku, opts = {}) {
  const bar = labelBarcodeGeometry(templateId, sku, opts);
  return Boolean(bar) && bar.barMm < SCANNABLE_BAR_MM - 1e-9;
}

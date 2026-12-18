// The QR and Code 128 symbols a Free Design draws, and the checks that keep them scannable.
//
// This file imports neither tokens.ts nor codeGeometry.js: tokens.ts imports the Free Design print adapter, which
// imports freeDesignDoc.js, which imports this file. The two constants below match codeGeometry.js.
import QRCode from "qrcode";
import JsBarcode from "jsbarcode";

/** Code 128 needs 10 blank modules at each end (same as codeGeometry BARCODE_QUIET_MODULES). */
export const FREE_BARCODE_QUIET_MODULES = 10;
/** Narrowest bar that scans reliably on a sheet printer, 7.5 mil (same as codeGeometry MIN_BAR_MM_SHEET). */
export const FREE_MIN_BAR_MM = 0.19;

/** The text a Code 128 barcode can carry: printable ASCII, as set B holds it. */
export function freeBarcodeValue(value) {
  return String(value ?? "")
    .trim()
    .replace(/[^\x20-\x7E]/g, "");
}

const barCache = new Map();

/** The Code 128 module pattern ("1" bar, "0" space) for a value, without quiet zones, or null. */
export function code128Pattern(value) {
  const text = freeBarcodeValue(value);
  if (!text) return null;
  if (barCache.has(text)) return barCache.get(text);
  let pattern;
  try {
    const target = {};
    JsBarcode(target, text, { format: "CODE128", margin: 0, displayValue: false });
    pattern = target.encodings.map((e) => e.data).join("") || null;
  } catch {
    pattern = null;
  }
  if (barCache.size > 500) barCache.delete(barCache.keys().next().value);
  barCache.set(text, pattern);
  return pattern;
}

/**
 * How a barcode layer comes out: its value, bar pattern and module width in mm, with its quiet zone inside the
 * layer box. Null when there is nothing to encode.
 */
export function freeBarcodeGeometry(layer) {
  const value = freeBarcodeValue(layer?.payload);
  const pattern = code128Pattern(value);
  if (!pattern) return null;
  const widthMm = Number(layer?.widthMm) || 0;
  const moduleMm = widthMm / (pattern.length + FREE_BARCODE_QUIET_MODULES * 2);
  return { value, pattern, moduleMm, quietMm: moduleMm * FREE_BARCODE_QUIET_MODULES };
}

/** The width a barcode layer needs for bars at least FREE_MIN_BAR_MM wide, in mm (rounded up to 0.5 mm). */
export function freeBarcodeMinWidthMm(layer) {
  const pattern = code128Pattern(layer?.payload);
  if (!pattern) return null;
  return Math.ceil((pattern.length + FREE_BARCODE_QUIET_MODULES * 2) * FREE_MIN_BAR_MM * 2) / 2;
}

const qrCache = new Map();

/** The QR module matrix for a payload, or null when there is nothing to encode or it does not fit a QR code. */
export function qrModulesFor(payload, ecc = "M") {
  const text = String(payload ?? "");
  if (!text.trim()) return null;
  const key = `${ecc}::${text}`;
  if (qrCache.has(key)) return qrCache.get(key);
  let entry;
  try {
    const qr = QRCode.create(text, { errorCorrectionLevel: ecc });
    entry = { size: qr.modules.size, data: qr.modules.data };
  } catch {
    entry = null;
  }
  if (qrCache.size > 200) qrCache.delete(qrCache.keys().next().value);
  qrCache.set(key, entry);
  return entry;
}

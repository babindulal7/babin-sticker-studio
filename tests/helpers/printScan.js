// A stand-in for a printer and a hand scanner, for tests only.
//
// The printer: a code is drawn into a grey-scale bitmap at a real printer resolution (203 dpi for a
// thermal roll, 300 dpi for a sheet), at the size it prints on the label. Each pixel is dark when the
// centre of that pixel falls inside a dark bar or square, the way a printer rounds edges to its dots.
// A white quiet zone goes round the code, then the label's own paper (white, yellow or black).
//
// The scanners: two widely used open-source readers, dev only. jsQR reads QR codes and ZXing
// (@zxing/library) reads Code 128 barcodes. Each finds the code in the picture on its own and decodes it,
// so neither shares anything with the app's code or the in-house decoder in src/utils/codeDecode.js.
// ZXing reads QR codes too, but its finder misses about 1 in 40 perfectly sharp computer-drawn QR codes
// that phones and jsQR read, which would make these tests fail at random on new SKUs.
import jsQR from "jsqr";
import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
} from "@zxing/library";

export const ROLL_DPI = 203;
export const SHEET_DPI = 300;

// How bright each label paper scans (0 black, 255 white). Yellow reads light grey to a red-light scanner.
export const PAPER_LUMINANCE = { light: 255, warning: 190, dark: 0 };

/**
 * Prints a code into a bitmap.
 * isDark(xMm, yMm) answers for a point inside the code's own box (wMm by hMm).
 * Returns { luminances, width, height } in pixels.
 */
export function printBitmap({ wMm, hMm, isDark, dpi, quietMm, paperMm = 2, paper = 255 }) {
  const pxPerMm = dpi / 25.4;
  const totalW = wMm + 2 * (quietMm + paperMm);
  const totalH = hMm + 2 * (quietMm + paperMm);
  const width = Math.round(totalW * pxPerMm);
  const height = Math.round(totalH * pxPerMm);
  const luminances = new Uint8ClampedArray(width * height);
  for (let py = 0; py < height; py++) {
    const yMm = (py + 0.5) / pxPerMm - paperMm;
    for (let px = 0; px < width; px++) {
      const xMm = (px + 0.5) / pxPerMm - paperMm;
      let value;
      if (xMm < 0 || yMm < 0 || xMm >= totalW - 2 * paperMm || yMm >= totalH - 2 * paperMm) value = paper;
      else {
        const cx = xMm - quietMm;
        const cy = yMm - quietMm;
        const inside = cx >= 0 && cy >= 0 && cx < wMm && cy < hMm;
        value = inside && isDark(cx, cy) ? 0 : 255;
      }
      luminances[py * width + px] = value;
    }
  }
  return { luminances, width, height };
}

/** Reads one code from a bitmap: jsQR for "QR_CODE", ZXing for "CODE_128". Returns { text, format } or null. */
export function scanBitmap({ luminances, width, height }, format) {
  if (format === "QR_CODE") {
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < luminances.length; i++) {
      rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = luminances[i];
      rgba[i * 4 + 3] = 255;
    }
    const found = jsQR(rgba, width, height);
    return found ? { text: found.data, format } : null;
  }
  const reader = new MultiFormatReader();
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat[format]]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  reader.setHints(hints);
  try {
    const result = reader.decode(
      new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(luminances, width, height)))
    );
    return { text: result.getText(), format };
  } catch {
    return null;
  }
}

/**
 * The dark squares of a QrCodeSvg drawing (its viewBox and its path of one-unit squares), so it can be
 * printed. Only the drawing is read here; nothing is decoded.
 */
export function qrSquaresFromSvg(svgMarkup) {
  const box = svgMarkup.match(/viewBox="0 0 (\d+) (\d+)"/);
  const path = svgMarkup.match(/<path d="([^"]*)"/);
  if (!box || !path) throw new Error("Not a QR drawing");
  const units = Number(box[1]);
  const dark = new Set();
  for (const m of path[1].matchAll(/M(\d+),(\d+)h1v1h-1z/g)) dark.add(`${m[1]},${m[2]}`);
  return { units, dark };
}

/** Prints a QR drawing with squares moduleMm wide and scans it. */
export function printAndScanQr(svgMarkup, { moduleMm, dpi, quietMm, paper = 255 }) {
  const { units, dark } = qrSquaresFromSvg(svgMarkup);
  const sizeMm = units * moduleMm;
  const bitmap = printBitmap({
    wMm: sizeMm,
    hMm: sizeMm,
    isDark: (x, y) => dark.has(`${Math.floor(x / moduleMm)},${Math.floor(y / moduleMm)}`),
    dpi,
    quietMm,
    paper,
  });
  return scanBitmap(bitmap, "QR_CODE");
}

/** The dark bars of a JsBarcode SVG drawing: [{ x, w }] in drawing units, shifted by its group's translate. */
export function barsFromSvg(svgMarkup) {
  const shift = Number(svgMarkup.match(/translate\(([\d.]+),/)?.[1] ?? 0);
  const bars = [];
  const group = svgMarkup.slice(svgMarkup.indexOf("<g"));
  for (const m of group.matchAll(/<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/g)) {
    bars.push({ x: shift + Number(m[1]), w: Number(m[2]) });
  }
  const totalUnits = Number(svgMarkup.match(/viewBox="0 0 ([\d.]+) /)?.[1] ?? 0);
  return { bars, totalUnits };
}

/** Prints a Code 128 drawing at unitMm per drawing unit, heightMm tall, and scans it. */
export function printAndScanBarcode(svgMarkup, { unitMm, heightMm, dpi, quietMm = 0, paper = 255 }) {
  const { bars, totalUnits } = barsFromSvg(svgMarkup);
  const bitmap = printBitmap({
    wMm: totalUnits * unitMm,
    hMm: heightMm,
    isDark: (x) => {
      const u = x / unitMm;
      return bars.some((b) => u >= b.x && u < b.x + b.w);
    },
    dpi,
    quietMm,
    paper,
  });
  return scanBitmap(bitmap, "CODE_128");
}

// Print-and-cut for a desktop vinyl cutter that takes HP-GL (.plt) files, such as the red
// 14-inch cutters with Power, Pause, Setup and Test keys.
//
// The sheet carries four crosshair marks. On the cutter you move the blade over the
// ORIGIN mark with the arrow keys and set it as the origin; the cut file measures every
// label from that mark. The labels sit inside the four marks, so every cut moves
// forward from the origin and never behind it.
//
// All page sizes are in mm, measured from the page's top-left corner.

export const MARK_INSET_MM = 10; // mark centre from each page edge
export const MARK_RADIUS_MM = 3;
export const CUT_MARGIN_MM = 11; // labels (with their bleed) stay inside the marks
export const CUT_BLEED_MM = 1; // background printed past the cut line on coloured labels
export const CUT_GAP_MM = 2; // between labels, so two bleeds just meet
const CORNER_CLEAR_MM = 15; // mark arms reach 4 mm past the centre, plus the bleed
const FOOTER_BAND_MM = 18; // ruler and short note along the bottom edge
const UNITS_PER_MM = 40; // HP-GL plotter units
export const MAX_CUT_BLEED_MM = 2;
export const MAX_CUT_GAP_MM = 10;

const clampMm = (value, fallback, min, max) => {
  const n = parseFloat(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/**
 * Bleed, gap and margin for a cutter sheet, from Settings. The gap is never less than two bleeds,
 * so one label's bleed cannot print onto its neighbour, and a wider bleed moves the labels in from
 * the marks by the extra.
 */
export function cutterSpacing(settings = {}) {
  const bleed = clampMm(settings.cutterBleedMm, CUT_BLEED_MM, 0, MAX_CUT_BLEED_MM);
  const gap = Math.max(clampMm(settings.cutterGapMm, CUT_GAP_MM, 0, MAX_CUT_GAP_MM), bleed * 2);
  const margin = CUT_MARGIN_MM + Math.max(0, bleed - CUT_BLEED_MM);
  return { bleed, gap, margin };
}

export const ORIGIN_CORNERS = {
  "bottom-right": "Bottom right (top edge goes into the cutter first, cutter origin on the right)",
  "bottom-left": "Bottom left (top edge goes in first, cutter origin on the left)",
  "top-left": "Top left (bottom edge goes in first, cutter origin on the right)",
  "top-right": "Top right (bottom edge goes in first, cutter origin on the left)",
};

export function markCentres(pageW, pageH) {
  const i = MARK_INSET_MM;
  return {
    "top-left": { x: i, y: i },
    "top-right": { x: pageW - i, y: i },
    "bottom-left": { x: i, y: pageH - i },
    "bottom-right": { x: pageW - i, y: pageH - i },
  };
}

/** Areas labels must leave free: the four corner marks and the ruler band. */
export function cutterKeepClear(pageW, pageH, bleedMm = CUT_BLEED_MM) {
  // A wider bleed reaches further toward the marks, so the corners grow by the extra.
  const c = CORNER_CLEAR_MM + Math.max(0, bleedMm - CUT_BLEED_MM);
  return [
    { x: 0, y: 0, w: c, h: c },
    { x: pageW - c, y: 0, w: c, h: c },
    { x: 0, y: pageH - c, w: c, h: c },
    { x: pageW - c, y: pageH - c, w: c, h: c },
    { x: 0, y: pageH - FOOTER_BAND_MM, w: pageW, h: FOOTER_BAND_MM },
  ];
}

/** Corner radius of a label's cut, matching the printed sticker. */
export function labelRadiusMm(templateId, labelH) {
  return templateId === "tc" ? 0 : Math.min(2, labelH * 0.12);
}

/**
 * Closed cut path round one placed label, in page mm, clockwise from the middle of the
 * top edge, ending with a short overcut past the start so the cut closes cleanly.
 * placed: { x, y, w, h } footprint on the page; radius in mm.
 */
export function labelCutPath({ x, y, w, h }, radius = 0, overcutMm = 1) {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const pts = [];
  const arc = (cx, cy, from, to) => {
    const steps = 6;
    for (let s = 0; s <= steps; s++) {
      const a = from + ((to - from) * s) / steps;
      pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
  };
  const P = Math.PI;
  pts.push({ x: x + w / 2, y });
  if (r > 0) {
    arc(x + w - r, y + r, -P / 2, 0);
    arc(x + w - r, y + h - r, 0, P / 2);
    arc(x + r, y + h - r, P / 2, P);
    arc(x + r, y + r, P, (3 * P) / 2);
  } else {
    pts.push({ x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }, { x, y });
  }
  pts.push({ x: x + w / 2, y });
  if (overcutMm > 0) pts.push({ x: Math.min(x + w / 2 + overcutMm, x + w - r), y });
  return pts;
}

/** Converts a page point to cutter units, measured from the chosen origin mark. */
export function toCutterUnits(pt, origin, corner) {
  const dx = pt.x - origin.x; // to the right on the page
  const dy = pt.y - origin.y; // down the page
  let X;
  let Y;
  if (corner === "bottom-right") [X, Y] = [-dy, -dx];
  else if (corner === "bottom-left") [X, Y] = [-dy, dx];
  else if (corner === "top-left") [X, Y] = [dy, dx];
  else [X, Y] = [dy, -dx]; // top-right
  return { X: Math.round(X * UNITS_PER_MM) || 0, Y: Math.round(Y * UNITS_PER_MM) || 0 }; // no -0
}

/** Cut paths for one sheet, ordered so the paper feeds one way with little back and forth. */
export function sheetCutPaths(page, { pageW, pageH, corner = "bottom-right" }) {
  const origin = markCentres(pageW, pageH)[corner];
  return page.items
    .map((p) => {
      const path = labelCutPath(p, labelRadiusMm(p.templateId, p.labelH ?? p.h));
      const units = path.map((pt) => toCutterUnits(pt, origin, corner));
      return { units, startX: units[0].X, startY: units[0].Y };
    })
    .sort((a, b) => a.startX - b.startX || a.startY - b.startY);
}

/** HP-GL cut file for one sheet. */
export function buildSheetHpgl(page, opts) {
  const paths = sheetCutPaths(page, opts);
  const out = ["IN;", "PA;", "PU0,0;"];
  paths.forEach(({ units }) => {
    const [first, ...rest] = units;
    out.push(`PU${first.X},${first.Y};`);
    out.push(`PD${rest.map((u) => `${u.X},${u.Y}`).join(",")};`);
  });
  out.push("PU0,0;");
  return out.join("\n") + "\n";
}

/**
 * Small test file: from the origin it cuts a 5 mm line along the cutter's X direction and
 * a 5 mm line along its Y direction, both inside the origin mark's corner. If the setting
 * matches the cutter, the cuts lie over the printed X and Y arms of the ORIGIN mark.
 */
export function buildAlignmentTestHpgl() {
  const L = 5 * UNITS_PER_MM;
  return ["IN;", "PA;", "PU0,0;", `PD${L},0;`, "PU0,0;", `PD0,${L};`, "PU0,0;"].join("\n") + "\n";
}

/** Page point for the end of the X or Y arm drawn on the ORIGIN mark. */
export function originArms(pageW, pageH, corner, lengthMm = 5) {
  const o = markCentres(pageW, pageH)[corner];
  const up = corner.startsWith("bottom") ? -1 : 1; // cutter X runs into the page
  const side = corner.endsWith("right") ? -1 : 1; // cutter Y runs across the page
  return {
    origin: o,
    xEnd: { x: o.x, y: o.y + up * lengthMm },
    yEnd: { x: o.x + side * lengthMm, y: o.y },
  };
}

const f = (n) => Number(n.toFixed(3));

/** SVG cut file for one sheet (page size in mm): cut lines plus the four marks on their own layer. */
export function buildSheetCutSvg(page, { pageW, pageH }) {
  const paths = page.items
    .map((p) => {
      const pts = labelCutPath(p, labelRadiusMm(p.templateId, p.labelH ?? p.h), 0);
      return `<path d="M${pts.map((pt) => `${f(pt.x)},${f(pt.y)}`).join(" L")} Z" />`;
    })
    .join("\n    ");
  const marks = Object.values(markCentres(pageW, pageH))
    .map(
      (m) =>
        `<circle cx="${m.x}" cy="${m.y}" r="${MARK_RADIUS_MM}" />` +
        `<path d="M${m.x - 4},${m.y} L${m.x + 4},${m.y} M${m.x},${m.y - 4} L${m.x},${m.y + 4}" />`
    )
    .join("\n    ");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${pageW}mm" height="${pageH}mm" viewBox="0 0 ${pageW} ${pageH}">
  <g id="registration-marks" fill="none" stroke="#000000" stroke-width="0.3">
    ${marks}
  </g>
  <g id="cut-lines" fill="none" stroke="#FF0000" stroke-width="0.2">
    ${paths}
  </g>
</svg>
`;
}

/** Saves text as a file download in the browser. */
export function downloadTextFile(filename, text, mime = "text/plain") {
  if (typeof document === "undefined") return false;
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

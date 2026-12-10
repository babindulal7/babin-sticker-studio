// Printer calibration test sheet: rulers, edge marks and a known square, drawn in black at exact
// mm positions. Print it at 100% (Actual size), measure it, and type the numbers into the wizard.

import { buildPrintDocumentHtml, escapeHtml } from "./printUtils.js";

const INK = "#000000";
const A4_EDGE_MM = 10; // reference marks sit this far in from each paper edge
const ROLL_EDGE_MM = 4;
const CHECK_DISTANCES = [1, 2, 3, 4, 5, 6]; // printable-area boxes: outer side this far from the edge

/**
 * Where things are drawn on the test sheet, so the wizard knows what each ruler should measure.
 * kind: "a4" | "letter" | "thermal".
 */
export function calibrationSheetLayout(paperDims, kind = "a4") {
  const W = paperDims.w;
  const H = paperDims.h;
  if (kind === "thermal") {
    const e = ROLL_EDGE_MM;
    const step = (room) => (room >= 10 ? 10 : 5);
    const fit = (room) => (room >= 5 ? Math.floor(room / step(room)) * step(room) : 0);
    return {
      kind,
      W,
      H,
      expectedEdge: e,
      rulerX: fit(W - 2 * e),
      rulerY: fit(H - 2 * e),
      origin: { x: e, y: e },
    };
  }
  return {
    kind,
    W,
    H,
    expectedEdge: A4_EDGE_MM,
    rulerX: 100,
    rulerY: 100,
    xRuler: { x: (W - 100) / 2, y: 45 },
    yRuler: { x: 30, y: (H - 100) / 2 },
    centre: { x: W / 2, y: H / 2 },
    square: 50,
  };
}

const n = (v) => Number(v.toFixed(3));
const line = (x1, y1, x2, y2, w = 0.2) =>
  `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${INK}" stroke-width="${w}" />`;
const text = (x, y, s, size = 2.6, anchor = "start", weight = 400) =>
  `<text x="${n(x)}" y="${n(y)}" font-size="${size}" font-family="Arial, sans-serif" font-weight="${weight}" text-anchor="${anchor}" fill="${INK}">${escapeHtml(s)}</text>`;

// Ruler along X (dir "x") or down Y (dir "y") starting at (x, y), ticks every mm.
function ruler(x, y, length, dir, labels = true) {
  const out = [];
  out.push(dir === "x" ? line(x, y, x + length, y, 0.2) : line(x, y, x, y + length, 0.2));
  for (let i = 0; i <= length; i++) {
    const t = i % 10 === 0 ? 3.5 : i % 5 === 0 ? 2.2 : 1.2;
    out.push(dir === "x" ? line(x + i, y, x + i, y + t, 0.12) : line(x, y + i, x + t, y + i, 0.12));
    if (labels && i % 10 === 0) {
      out.push(dir === "x" ? text(x + i, y + 6.2, String(i), 2.2, "middle") : text(x + 5, y + i + 0.8, String(i), 2.2));
    }
  }
  return out.join("");
}

function sheetSvgA4(layout, heading) {
  const { W, H, expectedEdge: e, xRuler, yRuler, centre, square } = layout;
  const parts = [];
  // corner reference crosses, 10 mm in from both edges
  for (const [cx, cy] of [
    [e, e],
    [W - e, e],
    [e, H - e],
    [W - e, H - e],
  ]) {
    parts.push(line(cx - 5, cy, cx + 5, cy, 0.15), line(cx, cy - 5, cx, cy + 5, 0.15));
  }
  parts.push(text(e + 1, e + 4, "C", 2.4, "start", 700), text(e + 4, e - 1, "D", 2.4, "start", 700));
  // printable-area check boxes in the middle of each edge
  CHECK_DISTANCES.forEach((d, i) => {
    const s = 2.5;
    const off = (i - (CHECK_DISTANCES.length - 1) / 2) * 5;
    const box = (x, y) =>
      `<rect x="${n(x)}" y="${n(y)}" width="${s}" height="${s}" fill="none" stroke="${INK}" stroke-width="0.15" />`;
    parts.push(box(W / 2 + off - s / 2, d)); // top: outer side d mm from the top edge
    parts.push(box(W / 2 + off - s / 2, H - d - s)); // bottom
    parts.push(box(d, H / 2 + off - s / 2)); // left
    parts.push(box(W - d - s, H / 2 + off - s / 2)); // right
    parts.push(text(W / 2 + off, d + s + 2.6, String(d), 1.8, "middle"));
    parts.push(text(W / 2 + off, H - d - s - 0.8, String(d), 1.8, "middle"));
    parts.push(text(d + s + 0.8, H / 2 + off + 0.7, String(d), 1.8));
    parts.push(text(W - d - s - 0.8, H / 2 + off + 0.7, String(d), 1.8, "end"));
  });
  parts.push(ruler(xRuler.x, xRuler.y, 100, "x"));
  parts.push(text(xRuler.x, xRuler.y - 2, "A: across (X) ruler, 0 to 100 mm", 2.4, "start", 700));
  parts.push(ruler(yRuler.x, yRuler.y, 100, "y"));
  parts.push(text(yRuler.x - 2, yRuler.y - 3, "B: down (Y) ruler, 0 to 100 mm", 2.4, "start", 700));
  // centre cross and 50 mm square
  parts.push(
    line(centre.x - 8, centre.y, centre.x + 8, centre.y, 0.15),
    line(centre.x, centre.y - 8, centre.x, centre.y + 8, 0.15)
  );
  parts.push(
    `<rect x="${n(centre.x - square / 2)}" y="${n(centre.y - square / 2)}" width="${square}" height="${square}" fill="none" stroke="${INK}" stroke-width="0.2" />`
  );
  parts.push(text(centre.x, centre.y + square / 2 + 4, "50 mm square: each side should measure 50 mm", 2.2, "middle"));

  const lines = [
    [heading, 3.4, 700],
    ["Print at 100% / Actual size, no scaling", 3.2, 700],
    ['Turn OFF "Fit to page", "Shrink to fit" and borderless printing in the print dialog.', 2.4, 400],
    [
      "Measure: A = across ruler, B = down ruler, C = left paper edge to the vertical line of the top-left cross (should be 10 mm),",
      2.2,
      400,
    ],
    [
      "D = top paper edge to the horizontal line of the top-left cross (should be 10 mm). Boxes near each edge: note the smallest number fully printed.",
      2.2,
      400,
    ],
  ];
  lines.forEach(([s, size, w], i) => parts.push(text(W / 2, 22 + i * 4.4, s, size, "middle", w)));
  return parts.join("\n    ");
}

function sheetSvgRoll(layout, heading) {
  const { W, H, expectedEdge: e, rulerX, rulerY } = layout;
  const parts = [];
  if (rulerX) parts.push(ruler(e, e, rulerX, "x", false), text(e + rulerX, e + 5.5, `${rulerX}`, 1.8, "end"));
  if (rulerY) parts.push(ruler(e, e, rulerY, "y", false), text(e + 4, e + rulerY, `${rulerY}`, 1.8));
  // edge ticks: short lines the same distance in from the right and bottom edges
  parts.push(line(W - e, H / 2 - 2, W - e, H / 2 + 2, 0.15), line(W / 2 - 2, H - e, W / 2 + 2, H - e, 0.15));
  if (W >= 30 && H >= 14) {
    parts.push(text(W - 1.5, H - 1.5, "100% actual size", 1.6, "end", 700));
    if (H >= 20) parts.push(text(W - 1.5, H - 3.6, heading, 1.4, "end"));
  }
  return parts.join("\n    ");
}

/**
 * Full printable HTML for the test sheet. profile: printer profile to print through (null = none,
 * so the sheet shows the raw printer error). paperDims: { w, h } in mm.
 * opts.kind picks the A4/Letter or the roll layout; opts.suppressWindowPrint for the desktop app.
 */
export function buildCalibrationSheetHtml(profile, paperDims, opts = {}) {
  const kind = opts.kind || profile?.kind || "a4";
  const layout = calibrationSheetLayout(paperDims, kind);
  const heading = profile
    ? `Calibration sheet: ${profile.name} (version ${profile.version || 1})`
    : "Calibration sheet: no correction applied";
  const body = kind === "thermal" ? sheetSvgRoll(layout, heading) : sheetSvgA4(layout, heading);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${paperDims.w}mm" height="${paperDims.h}mm" viewBox="0 0 ${paperDims.w} ${paperDims.h}" style="position:absolute;left:0;top:0">
    ${body}
  </svg>`;
  return buildPrintDocumentHtml({
    contentHtml: `<div class="page-sheet" style="padding: 0">${svg}</div>`,
    paperSize: kind === "thermal" ? "Roll" : kind === "letter" ? "Letter" : kind === "a3" ? "A3" : "A4",
    paperDims,
    sheetMargin: 0,
    title: "Printer calibration sheet",
    autoClose: opts.autoClose ?? true,
    suppressWindowPrint: Boolean(opts.suppressWindowPrint),
    calibration: profile,
  });
}

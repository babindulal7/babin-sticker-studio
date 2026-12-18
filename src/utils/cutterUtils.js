// Print-and-cut for a desktop vinyl cutter that takes HP-GL (.plt) files, such as the red
// 14-inch cutters with Power, Pause, Setup and Test keys.
//
// The sheet carries four crosshair marks. On the cutter you move the blade over the
// ORIGIN mark with the arrow keys and set it as the origin; the cut file measures every
// label from that mark. The labels sit inside the four marks, so every cut moves
// forward from the origin and never behind it.
//
// All page sizes are in mm, measured from the page's top-left corner.

import { parseCustomTemplate } from "./customTemplate.js";
import { parseFreeDesignTemplateId } from "./freeDesignPrintAdapter.js";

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
  const custom = parseCustomTemplate(templateId);
  if (custom) return custom.radius;
  // A Free Design carries its own corner radius in its size id; older ids without one keep the usual radius.
  const free = parseFreeDesignTemplateId(templateId);
  if (free && free.radius != null) return free.radius;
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

/** Page offset (mm) from the origin mark turned into the cutter's own X and Y directions. */
export function pageToCutterMm(pt, origin, corner) {
  const dx = pt.x - origin.x; // to the right on the page
  const dy = pt.y - origin.y; // down the page
  if (corner === "bottom-right") return { X: -dy, Y: -dx };
  if (corner === "bottom-left") return { X: -dy, Y: dx };
  if (corner === "top-left") return { X: dy, Y: dx };
  return { X: dy, Y: -dx }; // top-right
}

/** The reverse of pageToCutterMm: cutter mm from the origin back to a page point. */
export function cutterMmToPage({ X, Y }, origin, corner) {
  let dx;
  let dy;
  if (corner === "bottom-right") [dx, dy] = [-Y, -X];
  else if (corner === "bottom-left") [dx, dy] = [Y, -X];
  else if (corner === "top-left") [dx, dy] = [Y, X];
  else [dx, dy] = [-Y, X]; // top-right
  return { x: origin.x + dx, y: origin.y + dy };
}

/**
 * Converts a page point to cutter units, measured from the chosen origin mark.
 * profile (optional, see resolveCutterProfile): units per mm, X/Y scale and origin shift.
 * With no profile this is 40 units per mm with no correction, as before.
 */
export function toCutterUnits(pt, origin, corner, profile) {
  const { X, Y } = pageToCutterMm(pt, origin, corner);
  const p = resolveCutterProfile(profile);
  const cx = X * p.scaleX + p.offsetX;
  const cy = Y * p.scaleY + p.offsetY;
  return { X: Math.round(cx * p.unitsPerMm) || 0, Y: Math.round(cy * p.unitsPerMm) || 0 }; // no -0
}

/** Cut paths for one sheet, ordered so the paper feeds one way with little back and forth. */
export function sheetCutPaths(page, { pageW, pageH, corner, profile } = {}) {
  const p = resolveCutterProfile(profile);
  const c = corner || (profile ? p.corner : "bottom-right");
  const origin = markCentres(pageW, pageH)[c];
  return page.items
    .map((item) => {
      const custom = parseCustomTemplate(item.templateId);
      const shape = item.shape || custom?.shape || "rect";
      if (shape === "circle" || shape === "oval") {
        throw Error("Round and oval cutter paths are not verified.");
      }
      const path = labelCutPath(item, labelRadiusMm(item.templateId, item.labelH ?? item.h), p.overcutMm);
      const units = path.map((pt) => toCutterUnits(pt, origin, c, profile));
      return { units, startX: units[0].X, startY: units[0].Y };
    })
    .sort((a, b) => a.startX - b.startX || a.startY - b.startY);
}

/**
 * HP-GL cut file for one sheet. Holds only cut moves (IN, PA, PU, PD): never the registration
 * marks, and never any comment or label command, since HP-GL has no safe comment.
 * opts: { pageW, pageH, corner, profile }.
 */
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
export function buildAlignmentTestHpgl(profile) {
  if (!profile) {
    const L = 5 * UNITS_PER_MM;
    return ["IN;", "PA;", "PU0,0;", `PD${L},0;`, "PU0,0;", `PD0,${L};`, "PU0,0;"].join("\n") + "\n";
  }
  // With a profile the corner moves by the saved origin shift, so a correct shift puts the
  // cut corner on the centre of the ORIGIN mark.
  const p = resolveCutterProfile(profile);
  const u = (mm) => Math.round(mm * p.unitsPerMm) || 0;
  const o = `${u(p.offsetX)},${u(p.offsetY)}`;
  const xEnd = `${u(p.offsetX + 5 * p.scaleX)},${u(p.offsetY)}`;
  const yEnd = `${u(p.offsetX)},${u(p.offsetY + 5 * p.scaleY)}`;
  return ["IN;", "PA;", "PU0,0;", `PU${o};`, `PD${xEnd};`, `PU${o};`, `PD${yEnd};`, "PU0,0;"].join("\n") + "\n";
}

/**
 * Measurement test for scrap material or a pen: from wherever the origin is set, one 100 mm line
 * along the cutter's X direction and one 100 mm line along its Y direction. Lines only, no
 * other commands. Uses the profile's units and scale (not its shift), so measuring the lines
 * shows how far the saved scale is still off.
 */
export function buildMeasureTestHpgl(profile, lengthMm = 100) {
  const p = resolveCutterProfile(profile);
  const lx = Math.round(lengthMm * p.scaleX * p.unitsPerMm);
  const ly = Math.round(lengthMm * p.scaleY * p.unitsPerMm);
  return ["IN;", "PA;", "PU0,0;", `PD${lx},0;`, "PU0,0;", `PD0,${ly};`, "PU0,0;"].join("\n") + "\n";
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

const xmlText = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * SVG cut file for one sheet (page size in mm): cut lines plus the four marks on their own layer.
 * The geometry is always true page size; the cutter profile's scale and shift only go into the
 * .plt file, because programs that read SVG apply their own cutter settings.
 * opts.jobId / opts.pageId (optional) are written into <title>, <desc> and data attributes so the
 * SVG and the .plt for the same sheet can be matched. opts.profile is noted in <desc>.
 */
export function buildSheetCutSvg(page, { pageW, pageH, jobId, pageId, profile } = {}) {
  if (profile) resolveCutterProfile(profile); // refuse a broken profile here too
  const tagged = Boolean(jobId || pageId || profile);
  const paths = page.items
    .map((p) => {
      const custom = parseCustomTemplate(p.templateId);
      const shape = p.shape || custom?.shape || "rect";
      if (shape === "circle" || shape === "oval") {
        throw Error("Round and oval cutter paths are not verified.");
      }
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
  const idAttrs = tagged
    ? `${jobId ? ` data-job-id="${xmlText(jobId)}"` : ""}${pageId ? ` data-page-id="${xmlText(pageId)}"` : ""}`
    : "";
  const meta = tagged
    ? `
  <title>${xmlText(pageId || jobId || "Babin cut sheet")}</title>
  <desc>Babin Sticker Studio cut sheet. Job: ${xmlText(jobId || "none")}. Page: ${xmlText(pageId || "none")}.${
    profile
      ? ` Cutter profile: ${xmlText(profile.name || "unnamed")} version ${xmlText(profile.version ?? 1)} (applied to the .plt only).`
      : ""
  }</desc>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${pageW}mm" height="${pageH}mm" viewBox="0 0 ${pageW} ${pageH}"${idAttrs}>${meta}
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

// ----- Cutter profile (ST-05) -----
//
// A cutter profile corrects the cut file for one cutter: how many HP-GL units it moves per mm,
// how far off its X and Y travel are (scale), and how far its origin lands from the centre of the
// ORIGIN mark (shift, in the cutter's own X and Y directions). The default profile is exactly the
// fixed behaviour this app always had: 40 units per mm, no correction.

export const CUTTER_PROFILE_SCHEMA = 1;
export const CUTTER_SCALE_MIN = 0.9;
export const CUTTER_SCALE_MAX = 1.1;
export const CUTTER_OFFSET_LIMIT_MM = 10;
export const MAX_OVERCUT_MM = 3;
export const SKEW_WARN_MM_PER_100 = 0.5;
const MARK_ZONE_MM = 4.5; // mark arms reach 4 mm from the centre; keep the blade further away

export const DEFAULT_CUTTER_PROFILE = Object.freeze({
  name: "Default cutter (40 units per mm, no correction)",
  version: 1,
  unitsPerMm: UNITS_PER_MM,
  scaleX: 1,
  scaleY: 1,
  offsetX: 0,
  offsetY: 0,
  corner: "bottom-right",
  overcutMm: 1,
  notes: "",
});

const isNum = (v) => typeof v === "number" && Number.isFinite(v);

/** Checks a cutter profile. Returns a list of plain-language problems (empty when fine). */
export function validateCutterProfile(p) {
  const errors = [];
  if (!p || typeof p !== "object") return ["The cutter profile is missing."];
  if (!isNum(p.unitsPerMm) || p.unitsPerMm < 20 || p.unitsPerMm > 100)
    errors.push("Units per mm must be a number from 20 to 100 (most HP-GL cutters use 40).");
  for (const [key, label] of [
    ["scaleX", "X"],
    ["scaleY", "Y"],
  ]) {
    if (!isNum(p[key]) || p[key] < CUTTER_SCALE_MIN || p[key] > CUTTER_SCALE_MAX)
      errors.push(`Cutter ${label} scale must be a number from ${CUTTER_SCALE_MIN} to ${CUTTER_SCALE_MAX}.`);
  }
  for (const [key, label] of [
    ["offsetX", "X"],
    ["offsetY", "Y"],
  ]) {
    if (!isNum(p[key]) || Math.abs(p[key]) > CUTTER_OFFSET_LIMIT_MM)
      errors.push(`Cutter ${label} origin shift must be a number within ±${CUTTER_OFFSET_LIMIT_MM} mm.`);
  }
  if (!ORIGIN_CORNERS[p.corner]) errors.push("Choose which corner mark is the cutter origin.");
  if (!isNum(p.overcutMm) || p.overcutMm < 0 || p.overcutMm > MAX_OVERCUT_MM)
    errors.push(`Overcut must be a number from 0 to ${MAX_OVERCUT_MM} mm.`);
  return errors;
}

/** Fills a partial profile from the defaults. Returns null for something unusable. */
export function normalizeCutterProfile(raw) {
  if (!raw || typeof raw !== "object") return null;
  const p = { ...DEFAULT_CUTTER_PROFILE, ...raw };
  return validateCutterProfile(p).length ? null : p;
}

/** The profile to cut with: the default when none is given; throws with clear text when broken. */
export function resolveCutterProfile(profile) {
  if (profile == null) return DEFAULT_CUTTER_PROFILE;
  const p = { ...DEFAULT_CUTTER_PROFILE, ...profile };
  const errors = validateCutterProfile(p);
  if (errors.length) throw new Error(`Cutter profile cannot be used: ${errors.join(" ")}`);
  return p;
}

/** The same profile with the correction cleared. Keeps its name, units, corner and overcut. */
export function resetCutterProfile(p, now = new Date()) {
  return {
    ...DEFAULT_CUTTER_PROFILE,
    ...p,
    scaleX: 1,
    scaleY: 1,
    offsetX: 0,
    offsetY: 0,
    version: (p?.version || 0) + 1,
    updatedAt: now.toISOString(),
  };
}

const readNum = (v) => {
  if (isNum(v)) return v;
  if (typeof v !== "string" || v.trim() === "") return NaN;
  const n = Number(v.trim().replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};
const blank = (v) => v === undefined || v === null || v === "";
const round = (n, places) => Math.round(n * 10 ** places) / 10 ** places || 0;

/**
 * How far from square the two measure-test lines are, from their lengths and the straight
 * distance between their far ends. Only a warning: this app does not correct skew.
 * Returns { deviationMmPer100, warning } or { error }.
 */
export function checkSquareness(lineX, lineY, diagonal) {
  const a = readNum(lineX);
  const b = readNum(lineY);
  const d = readNum(diagonal);
  if (![a, b, d].every((v) => v > 0))
    return { error: "Type both line lengths and the distance between their ends, in mm." };
  const cos = (a * a + b * b - d * d) / (2 * a * b);
  if (cos < -1 || cos > 1) return { error: "Those three lengths cannot form a triangle. Measure again." };
  const deviation = round(100 * cos, 2); // mm off square over 100 mm
  const warning =
    Math.abs(deviation) > SKEW_WARN_MM_PER_100
      ? `The test lines are about ${Math.abs(deviation)} mm off square over 100 mm (limit ${SKEW_WARN_MM_PER_100} mm). ` +
        "Check the sheet was loaded straight and the pinch rollers sit on the sheet. This app does not correct skew."
      : null;
  return { deviationMmPer100: deviation, warning };
}

/**
 * Works out a new cutter correction from the operator's measurements.
 * m.lineX / m.lineY: measured length of the measure-test lines (nominal m.nominal, default 100 mm),
 *   cut with the `current` profile. Blank keeps the current scale.
 * m.originErrorX / m.originErrorY: how far the alignment-test corner landed from the centre of the
 *   ORIGIN mark, along the cut X and Y arms (positive = past the mark in the arm's direction).
 *   Blank keeps the current shift.
 * m.diagonal (optional): distance between the far ends of the two lines, for the square check.
 * Returns { ok, errors, warnings, profile }.
 */
export function computeCutterCorrection(m = {}, current = null, now = new Date()) {
  const cur = resolveCutterProfile(current);
  const nominal = isNum(m.nominal) ? m.nominal : 100;
  const errors = [];
  const warnings = [];
  const scaleFrom = (raw, old, label) => {
    if (blank(raw)) return old;
    const v = readNum(raw);
    if (!(v > 0)) {
      errors.push(`Type the measured length of the ${label} line in mm (it should be close to ${nominal}).`);
      return NaN;
    }
    const s = (old * nominal) / v;
    if (s < CUTTER_SCALE_MIN || s > CUTTER_SCALE_MAX)
      errors.push(
        `The ${label} line gives a scale of ${round(s, 4)}, outside ${CUTTER_SCALE_MIN}–${CUTTER_SCALE_MAX}. ` +
          "Check the cutter's own X/Y scale in its Setup menu (10000 means 100%) and its units per mm, then cut the test again."
      );
    return s;
  };
  const offsetFrom = (raw, old, label) => {
    if (blank(raw)) return old;
    const v = readNum(raw);
    if (Number.isNaN(v)) {
      errors.push(
        `The ${label} origin error must be a number of mm (use a minus sign if the cut stopped short of the mark), or left blank.`
      );
      return NaN;
    }
    const o = old - v;
    if (Math.abs(o) > CUTTER_OFFSET_LIMIT_MM)
      errors.push(
        `The ${label} origin error gives a shift of ${round(o, 2)} mm, more than ±${CUTTER_OFFSET_LIMIT_MM} mm. Set the origin on the mark centre again and repeat the alignment test.`
      );
    return o;
  };
  const scaleX = scaleFrom(m.lineX, cur.scaleX, "X");
  const scaleY = scaleFrom(m.lineY, cur.scaleY, "Y");
  const offsetX = offsetFrom(m.originErrorX, cur.offsetX, "X");
  const offsetY = offsetFrom(m.originErrorY, cur.offsetY, "Y");
  if (!blank(m.diagonal)) {
    const sq = checkSquareness(m.lineX, m.lineY, m.diagonal);
    if (sq.error) errors.push(sq.error);
    else if (sq.warning) warnings.push(sq.warning);
  }
  if (errors.length) return { ok: false, errors, warnings, profile: null };
  const profile = {
    ...cur,
    scaleX: round(scaleX, 5),
    scaleY: round(scaleY, 5),
    offsetX: round(offsetX, 2),
    offsetY: round(offsetY, 2),
    version: (cur.version || 0) + 1,
    updatedAt: now.toISOString(),
  };
  return { ok: true, errors, warnings, profile };
}

/**
 * Checks one sheet's cuts before a cut file is made. Every cut point must lie on the page and
 * away from the four marks, both where it is meant to go and where the corrected cut file would
 * send a cutter that needed no correction, and no move may go behind the origin.
 * opts: { pageW, pageH, corner, profile }. Returns { ok, errors }.
 */
export function checkCutBounds(page, { pageW, pageH, corner, profile } = {}) {
  const p = resolveCutterProfile(profile);
  const c = corner || (profile ? p.corner : "bottom-right");
  const marks = Object.values(markCentres(pageW, pageH));
  const origin = markCentres(pageW, pageH)[c];
  const errors = [];
  const where = (pt) => `(${round(pt.x, 1)}, ${round(pt.y, 1)}) mm`;
  const problem = (pt) => {
    if (pt.x < 0 || pt.y < 0 || pt.x > pageW || pt.y > pageH) return "off the page";
    if (marks.some((m) => Math.abs(pt.x - m.x) < MARK_ZONE_MM && Math.abs(pt.y - m.y) < MARK_ZONE_MM))
      return "on a registration mark";
    return null;
  };
  (page.items || []).forEach((item, i) => {
    const path = labelCutPath(item, labelRadiusMm(item.templateId, item.labelH ?? item.h), p.overcutMm);
    for (const pt of path) {
      const raw = problem(pt);
      if (raw) {
        errors.push(`Label ${i + 1}: the cut at ${where(pt)} is ${raw}.`);
        return;
      }
      const mm = pageToCutterMm(pt, origin, c);
      const cmd = { X: mm.X * p.scaleX + p.offsetX, Y: mm.Y * p.scaleY + p.offsetY };
      if (Math.round(cmd.X * p.unitsPerMm) < 0 || Math.round(cmd.Y * p.unitsPerMm) < 0) {
        errors.push(
          `Label ${i + 1}: with the cutter correction the cut near ${where(pt)} would go behind the origin. Check the origin corner setting.`
        );
        return;
      }
      const corrected = problem(cutterMmToPage(cmd, origin, c));
      if (corrected) {
        errors.push(
          `Label ${i + 1}: with the cutter correction the cut near ${where(pt)} would land ${corrected}. Check the cutter profile.`
        );
        return;
      }
    }
  });
  return { ok: !errors.length, errors };
}

// ----- Matching file names for one job -----

const two = (v) => String(v).padStart(2, "0");

/** A job id from the time, in the planner's format: J-YYYYMMDD-HHMMSS-xxxx. */
export function makeCutJobId(date = new Date(), rand = Math.random) {
  const d = `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}`;
  const t = `${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`;
  const r = Math.floor(rand() * 36 ** 4)
    .toString(36)
    .padStart(4, "0")
    .slice(-4);
  return `J-${d}-${t}-${r}`;
}

/** Page id for sheet n (from 1) of a job, in the planner's format. */
export function pageIdFor(jobId, n) {
  return `${jobId}-p${n}`;
}

const safeName = (v) =>
  String(v ?? "")
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

/**
 * File name for one sheet's cut file, the same for its .plt and .svg apart from the extension.
 * A page id that already starts with the job id is used as it is.
 */
export function cutFileName(jobId, pageId, ext = "plt") {
  const job = safeName(jobId);
  const page = safeName(pageId);
  if (!job && !page) throw new Error("A job id or page id is needed to name a cut file.");
  const id = !page ? job : !job || page.startsWith(job) ? page : `${job}-${page}`;
  const e = safeName(String(ext).replace(/^\./, "")).toLowerCase() || "plt";
  return `babin-cut-${id}.${e}`;
}

// ----- Saved cutter profile -----

export function normalizeCutterStore(raw) {
  const profile = normalizeCutterProfile(raw?.profile);
  return { schema: CUTTER_PROFILE_SCHEMA, profile };
}

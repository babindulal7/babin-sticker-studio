// One planner for every way a job leaves the app: the preview, Print, Print Now, and the
// cutter files. It works out every label in the job, places them on pages, then checks the
// result before anything is printed: every requested label placed exactly once, nothing
// overlapping, nothing off the page or over the cutter marks, codes big enough to scan.
// A job with a problem is blocked, with a plain list of what is wrong and how to fix it.
//
// All sizes are in mm. Page coordinates start at the page's top-left corner.

import { serializedCopiesError } from "./serialUnits.js";
import {
  layoutTemplate,
  resolveLayoutTemplateId,
  makeSequencedSku,
  unitItem,
  labelQrValue,
  labelQrContent,
  parseContents,
  qrSizeMm,
} from "../config/tokens.js";
import { isCustomTemplateId, parseCustomTemplate } from "./customTemplate.js";
import { packSheets, packingStats } from "./sheetPacking.js";
import { getPaperDimensions, sheetDimensions, SHEET_ORIENTATIONS } from "./printUtils.js";
import { cutterKeepClear } from "./cutterUtils.js";
import { checkJobIdentities } from "./assetIdentity.js";
import { labelBarcodeGeometry, labelCodeType, labelQrGeometry, minBarMm } from "./codeGeometry.js";
import { normalizeQrDesignConfig, resolveQrPayload, validateQrPrintability } from "./qrIdentity.js";
import { validStyleRef } from "./styleTemplates.js";
import { isOsUnit, validateOsQueue } from "./osUnitImport.js";
import { ROLL_WIDTH_LIMIT_MM, checkLabelsForStock, rollLanesOf } from "./mediaProfiles.js";
import { READABLE_TEXT_MM, labelTextLayout } from "./labelTextLayout.js";
import { validateSizeVariants } from "./multiSizeQueue.js";
import { artworkTemplateSupported, artworkItemSupported, artworkPlan } from "./layoutArtwork.js";

// The most labels one job may hold. Bigger queues print in batches of this size, so the app
// never builds or lays out thousands of labels at once.
export const MAX_LABELS_PER_JOB = 1000;
// The most labels one queue line may ask for.
export const MAX_COPIES_PER_ENTRY = 500;

// Smallest QR module that prints and scans reliably: 3 dots on a 203 dpi thermal printer,
// and 0.25 mm on an inkjet sheet.
export const MIN_QR_MODULE_MM = { Roll: 0.375, sheet: 0.25 };
// A roll whose print resolution is not known is checked as 203 dpi, the coarser (stricter) case.
export const ASSUMED_ROLL_DPI = 203;

/**
 * The smallest QR module, in mm, that scans reliably. A thermal roll with a known resolution needs
 * three dots of that resolution (300 dpi: 0.254 mm); without one it uses the 203 dpi figure. Sheets
 * do not depend on resolution.
 */
export function minQrModuleMm({ roll = false, dpi = null } = {}) {
  if (!roll) return MIN_QR_MODULE_MM.sheet;
  if (!Number.isFinite(dpi) || dpi <= 0) return MIN_QR_MODULE_MM.Roll;
  return Math.round((3 * 25.4 * 1000) / dpi) / 1000;
}

/**
 * An estimate of the roll a roll job uses, in mm. Each label takes its own length along the roll: a die-cut label is its
 * stock's label length (dieLengthMm), and a continuous roll advances by the label's height. The stock's gap goes between
 * labels, and none is counted when the stock sets no gap. It is not a measurement: the printer's feed and any liner are
 * not counted.
 */
export function estimateRollLengthMm(pages = [], gapMm = null, dieLengthMm = null) {
  const die = Number.isFinite(dieLengthMm) && dieLengthMm > 0 ? dieLengthMm : null;
  const lengths = pages.map((page) => {
    const items = page.items || [];
    if (!items.length) return 0;
    return die ?? Math.max(0, ...items.map((a) => a.h));
  });
  if (!lengths.length) return 0;
  const gap = Number.isFinite(gapMm) && gapMm > 0 ? gapMm : 0;
  const total = lengths.reduce((sum, length) => sum + length, 0) + gap * (lengths.length - 1);
  return Math.round(total * 10) / 10;
}

/**
 * A roll length as the print screen words it: millimetres under a metre, metres from there. The unit follows the
 * rounded figure, so 999.6 mm reads as 1.00 m rather than as 1000 mm.
 */
export function rollLengthText(mm) {
  const whole = Math.round(mm);
  return whole < 1000 ? `${whole} mm` : `${(mm / 1000).toFixed(2)} m`;
}

const EPS = 1e-6;

// Smallest trimmed sheet piece to feed through the inkjet: most printers refuse smaller paper.
export const MIN_PIECE_MM = { w: 89, h: 127 };

const SAFE_SHEET_TEXT =
  "Confirm the sheet is safe to feed: backing flat and not peeling, no lifted or missing labels near the edge that goes in first. Never re-feed used sheets through the thermal printer.";

/** Checks a partly used sheet and returns { errors, used, pageW, pageH }. */
export function checkReuse(reuse, { pageW, pageH, cutterOn }) {
  const errors = [];
  let used = [];
  let w = pageW;
  let h = pageH;
  if (!reuse) return { errors, used, pageW: w, pageH: h };
  if (reuse.mode === "trimmed") {
    const pw = parseFloat(reuse.pageW);
    const ph = parseFloat(reuse.pageH);
    if (!Number.isFinite(pw) || !Number.isFinite(ph))
      errors.push("Enter the width and height of the trimmed piece in mm.");
    else if (pw < MIN_PIECE_MM.w || ph < MIN_PIECE_MM.h)
      errors.push(
        `A trimmed piece must be at least ${MIN_PIECE_MM.w} x ${MIN_PIECE_MM.h} mm for the printer to feed it.`
      );
    else if (!((pw <= pageW + EPS && ph <= pageH + EPS) || (pw <= pageH + EPS && ph <= pageW + EPS)))
      errors.push(`A trimmed piece cannot be bigger than the ${pageW} x ${pageH} mm sheet it came from.`);
    else {
      w = pw;
      h = ph;
    }
    if (cutterOn)
      errors.push(
        "Trimmed pieces cannot go through the cutter: the marks need a full sheet with straight factory edges. Turn off cutter marks."
      );
  } else if (reuse.mode === "refeed") {
    used = (reuse.used || [])
      .map((r) => ({ x: +r.x, y: +r.y, w: +r.w, h: +r.h }))
      .filter((r) => [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w > 0 && r.h > 0);
    if (used.some((r) => r.x < -EPS || r.y < -EPS || r.x + r.w > pageW + EPS || r.y + r.h > pageH + EPS)) {
      errors.push("A used area reaches past the edge of the sheet. Check its position and size.");
    }
    if (!used.length) errors.push("Mark the used areas of the sheet, or turn off partly used sheet.");
    if (cutterOn) {
      const marks = cutterKeepClear(pageW, pageH);
      if (used.some((r) => marks.some((m) => overlaps(r, m)))) {
        errors.push(
          "A used area covers a cutter mark or the ruler, so this sheet cannot be cut. Print it without cutter marks, or use a fresh sheet."
        );
      }
    }
  }
  if (!reuse.confirmedSafe) errors.push(SAFE_SHEET_TEXT);
  return { errors, used, pageW: w, pageH: h };
}

/** Number of labels a queue line asks for, within the per-line limit. */
export function entryCount(entry) {
  return Math.min(MAX_COPIES_PER_ENTRY, Math.max(1, parseInt(entry?.qty, 10) || 1));
}

/** Total labels in a queue, counted without building them. */
export function queueLabelCount(queue = []) {
  return queue.reduce((sum, entry) => sum + entryCount(entry), 0);
}

/** Number of batches a queue prints in. */
export function batchCount(queue = [], maxLabels = MAX_LABELS_PER_JOB) {
  return Math.max(1, Math.ceil(queueLabelCount(queue) / maxLabels));
}

/** Stable history occurrence numbers, independent of packing, pagination and selected rows.
 * Local label occurrences remain distinct even when their printed SKU and copy number collide.
 */
export function repeatIdentityMap(queue = []) {
  const groups = new Map();
  const occurrences = new Map();
  const errors = new Set();
  const warnings = new Set();
  queue.forEach((entry, entryIndex) => {
    const count = entryCount(entry);
    const seq = entry.sequenceConfig || { enabled: false };
    const offset = Number.isInteger(entry.copyOffset) && entry.copyOffset > 0 ? entry.copyOffset : 0;
    const ordinary =
      Boolean(entry.item?.id) &&
      !isOsUnit(entry.item) &&
      !entry.sizeVariant &&
      !seq.enabled &&
      entry.numberedOverride !== true;
    const fixed = entry.historyOccurrence;
    if (
      fixed != null &&
      (isOsUnit(entry.item) || count !== 1 || !Number.isInteger(fixed) || fixed < 2 || fixed > 10000)
    ) {
      errors.add("Invalid repeat history occurrence. Reopen the original job.");
    }
    for (let copy = 0; copy < count; copy++) {
      const sku = makeSequencedSku(entry.item?.sku, seq, copy + offset);
      const key = `${String(sku ?? "").trim()}#${copy + offset + 1}`;
      const group = groups.get(key) || [];
      group.push({
        position: `${entryIndex}:${copy}`,
        owner: entry.item?.id,
        ordinary,
        osUnit: isOsUnit(entry.item),
        fixed,
      });
      groups.set(key, group);
    }
  });
  for (const [key, group] of groups) {
    const first = group[0];
    if (group.length > 1 && group.some((g) => !g.ordinary || g.owner !== first.owner)) {
      if (group.some((g) => g.osUnit)) {
        errors.add(`Conflicting Rental OS identity for ${key}.`);
        continue;
      }
      warnings.add(
        `Conflicting label identity for ${key}. Separate print occurrences will be retained; scans may be ambiguous.`
      );
    }
    const used = new Set();
    for (const g of group) {
      if (g.fixed == null) continue;
      if (used.has(g.fixed)) errors.add(`Duplicate reserved history occurrence for ${key}.`);
      used.add(g.fixed);
    }
    let next = 1;
    for (const g of group) {
      while (used.has(next)) next++;
      const number = g.fixed ?? next++;
      if (number > 1) {
        if (number > 10000 || `${key}.${number}`.length > 120) errors.add("Repeat history key is too long.");
        occurrences.set(g.position, number);
      }
    }
  }
  return { occurrences, errors: [...errors], warnings: [...warnings] };
}

/**
 * The labels of one batch of the queue, in queue order. Only the labels in the batch are built.
 * Each label keeps its queue line's fields (templateId, options) so it can be drawn as before.
 */
export function expandQueue(queue = [], { batch = 0, maxLabels = MAX_LABELS_PER_JOB } = {}) {
  const from = batch * maxLabels;
  const to = from + maxLabels;
  const labels = [];
  const { occurrences } = repeatIdentityMap(queue);
  let index = 0;
  queue.forEach((entry, entryIndex) => {
    const count = entryCount(entry);
    const start = index;
    index += count;
    if (index <= from || start >= to) return;
    const seq = entry.sequenceConfig || { enabled: false };
    // A reprint keeps the numbers of the labels it reprints: copyOffset is the copy number the line
    // starts from, and numberedOverride keeps the numbered look the original label had.
    const offset = Number.isInteger(entry.copyOffset) && entry.copyOffset > 0 ? entry.copyOffset : 0;
    const numbered =
      typeof entry.numberedOverride === "boolean" ? entry.numberedOverride : Boolean(seq.enabled) && count > 1;
    const templateId = resolveLayoutTemplateId(entry.templateId);
    for (let copy = Math.max(0, from - start); copy < Math.min(count, to - start); copy++) {
      const sku = makeSequencedSku(entry.item?.sku, seq, copy + offset);
      const historyOccurrence = occurrences.get(`${entryIndex}:${copy}`);
      labels.push({
        ...entry,
        templateId,
        item: unitItem(entry.item, sku, numbered),
        sku,
        baseSku: entry.item?.sku,
        baseId: entry.item?.id,
        entryIndex,
        copyIndex: copy + offset,
        numbered,
        _uniqueId: `${entryIndex}-${copy}-${sku}`,
        ...(historyOccurrence ? { historyOccurrence } : {}),
      });
    }
  });
  return labels;
}

/** Short stable hash of a string (FNV-1a), as 6 base-36 characters. */
function hash6(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(6, "0").slice(-6);
}

const pad2 = (n) => String(n).padStart(2, "0");

/**
 * Job id from the date and the job's contents: the same job keeps the same id. A landscape sheet is a
 * different job from the same labels on a portrait sheet, so its id differs; portrait ids are unchanged.
 */
export function makeJobId(labels, paperSize, now = new Date(), orientation = "portrait") {
  const day = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;
  const identities = labels.map((l) => {
    const suffix = l.historyOccurrence ? `.${l.historyOccurrence}` : "";
    return `${l.sku}@${l.templateId}${suffix}`;
  });
  // The tag starts with a NUL, which no SKU can hold, so a portrait SKU can never read as a landscape job.
  const turned = paperSize !== "Roll" && orientation === "landscape" ? "\u0000landscape|" : "";
  const content = `${paperSize}|${turned}${identities.join(",")}`;
  return `J-${day}-${hash6(content)}`;
}

/** QR version (1–10) that holds this text in byte mode at error correction M. */
export function qrVersionFor(text) {
  // Byte-mode capacity at level M for versions 1–10.
  const CAPACITY_M = [14, 26, 42, 62, 84, 106, 122, 152, 180, 213];
  const bytes = new TextEncoder().encode(String(text)).length;
  const v = CAPACITY_M.findIndex((cap) => bytes <= cap);
  return v < 0 ? 11 : v + 1;
}

const overlaps = (a, b) =>
  a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.h - EPS && b.y < a.y + a.h - EPS;

const sizeText = (t) => `${t.w} x ${t.h} mm`;
// A module figure in a warning is rounded down to a thousandth of a mm, so a code below the minimum never reads as the
// minimum itself (0.2497 mm must not print as 0.25 mm when the minimum is 0.25 mm).
const moduleText = (mm) => (Math.floor(mm * 1000) / 1000).toFixed(3);

/**
 * Plans a job.
 * opts: paperSize ("A4" | "A3" | "Letter" | "Roll"), orientation ("portrait" default, or "landscape" for a
 *   sheet; a roll is never turned), sheetMargin, sheetGap, cutter (null or
 *   { bleed, gap, margin } from cutterSpacing), settings (for code rules), items (library, for
 *   identity checks), batch, maxLabels, now (Date), media (the stock profile in use, or null), jobId
 *   (optional: the id the job prints under. A reprint passes the id it reprints under; otherwise the id is made from
 *   the labels and the date), rollDpi (a roll's print resolution, used when the loaded stock sets none).
 *   A thermal stock checks each label's size against the loaded roll; a sheet stock adds nothing
 *   here, because its margin and gap are passed in as sheetMargin and sheetGap.
 * Returns { ok, jobId, createdAt, paperSize, pageW, pageH, labels, pages, unplaced, errors,
 *   warnings, identity, counts, stock, batch, batches, manifest, previewOnly, usedAreas, rollLengthMm, rollDpi }.
 * pages: [{ pageId, items: [{ entry, t, x, y, w, h, rotated }] }] where entry is the label.
 */
export function planJob(queue = [], opts = {}) {
  const {
    paperSize = "A4",
    orientation = "portrait",
    sheetMargin = 5,
    sheetGap = 1.5,
    cutter = null,
    settings = null,
    items = [],
    batch: requestedBatch = 0,
    reuse = null,
    media = null,
    maxLabels = MAX_LABELS_PER_JOB,
    now = new Date(),
    customGeometryProof = false, // Only the read-only proof may plan custom labels; normal production is blocked.
    jobId: jobIdOverride = null, // a reprint passes the job id it reprints
    rollDpi: callerRollDpi = null, // a roll's print resolution, used when the loaded stock sets none (the production checks pass it)
  } = opts;
  const errors = [];
  const warnings = [];
  if (!["A4", "A3", "Letter", "Roll"].includes(paperSize))
    errors.push("Unsupported paper format; choose A4, A3, Letter or Roll.");
  if (
    !Number.isFinite(sheetMargin) ||
    sheetMargin < 0 ||
    sheetMargin > 20 ||
    !Number.isFinite(sheetGap) ||
    sheetGap < 0 ||
    sheetGap > 10
  )
    errors.push("Sheet margin must be 0–20 mm and gap 0–10 mm.");
  if (media && media.paper !== paperSize) errors.push("Loaded stock does not match the selected paper format.");
  const isRoll = paperSize === "Roll";
  if (!isRoll && !SHEET_ORIENTATIONS.includes(orientation)) errors.push("Choose portrait or landscape for the sheet.");
  const landscape = !isRoll && orientation === "landscape";
  // The cut files and the cutter's marks are laid out for a portrait sheet only (not verified on a turned one).
  if (landscape && cutter)
    errors.push(
      "Landscape sheets cannot use vinyl cutter marks yet: the cut files are made for portrait sheets. Choose portrait, or turn off cutter marks."
    );
  // Validate the entire queue, not just the selected print batch. OS unit tags
  // are authoritative for this file handoff and must not be generated from stock counts.
  try {
    validateOsQueue(queue);
    warnings.push(...validateSizeVariants(queue));
    const repeatIdentity = repeatIdentityMap(queue);
    errors.push(...repeatIdentity.errors);
    warnings.push(...repeatIdentity.warnings);
    const osTags = new Set(
      queue.filter((entry) => isOsUnit(entry.item)).map((entry) => String(entry.item.sku).trim().toUpperCase())
    );
    if (osTags.size) {
      for (const entry of queue) {
        if (isOsUnit(entry.item) || !entry.sequenceConfig?.enabled) continue;
        const offset = Number.isInteger(entry.copyOffset) && entry.copyOffset > 0 ? entry.copyOffset : 0;
        for (let copy = 0; copy < entryCount(entry); copy++) {
          const sku = makeSequencedSku(entry.item?.sku, entry.sequenceConfig, copy + offset);
          if (osTags.has(sku.trim().toUpperCase()))
            throw new Error("A numbered label would reuse an OS asset tag. Reconcile the queue before printing.");
        }
      }
    }
  } catch (error) {
    errors.push(error.message || "Invalid Rental OS label queue.");
  }
  for (const entry of queue) {
    const template = layoutTemplate(entry.templateId);
    if (entry.options?.editableArtwork != null) {
      if (
        !artworkTemplateSupported(entry.templateId) ||
        !artworkItemSupported(entry.item) ||
        entry.sequenceConfig?.enabled ||
        entry.options.codeType !== "qr"
      ) {
        errors.push(
          "Editable artwork currently supports ordinary, non-numbered equipment QR labels in supported sizes."
        );
      } else {
        try {
          artworkPlan(entry.options.editableArtwork, entry.item, settings, entry.templateId);
        } catch (error) {
          errors.push(error.message || "Invalid editable artwork.");
        }
      }
    }
    if (cutter && (template.shape === "circle" || template.shape === "oval")) {
      errors.push(
        "Round and oval cutter paths are not verified. Print without cutter marks or use a rectangular size."
      );
    }
    if (!isCustomTemplateId(entry.templateId)) continue;
    if (!parseCustomTemplate(entry.templateId))
      errors.push("Invalid custom label geometry. It must not be printed as a standard preset.");
    else if (!customGeometryProof) errors.push("Custom label output is not enabled. Use the read-only geometry proof.");
    else if (entry.options?.codeType && !["qr", "none"].includes(entry.options.codeType))
      errors.push("Custom geometry proof supports QR or text only.");
  }
  const requestedTotal = queueLabelCount(queue);
  const batches = Math.max(1, Math.ceil(requestedTotal / maxLabels));
  const batch = Math.min(Math.max(0, requestedBatch | 0), batches - 1);

  queue.forEach((entry) => {
    const asked = parseInt(entry?.qty, 10) || 1;
    if (asked > MAX_COPIES_PER_ENTRY) {
      errors.push(
        `${entry.item?.sku || "An item"} asks for ${asked} labels; one queue line can print at most ${MAX_COPIES_PER_ENTRY}. Lower its quantity or add it in two lines.`
      );
    }
  });

  // A serialized item is one physical unit, so copies above 1 block the job. This also refuses a queue saved before the
  // rule, and Print Now, which plans through here too.
  queue.forEach((entry) => {
    const refused = serializedCopiesError(entry.item, parseInt(entry?.qty, 10) || 1, entry.sequenceConfig?.enabled);
    if (refused) errors.push(refused);
  });
  const labels = expandQueue(queue, { batch, maxLabels });
  // A thermal stock must take every label in the job: a label of another size blocks the job.
  const stockCheck = checkLabelsForStock(labels, media);
  errors.push(...stockCheck.errors);
  // ST-R03: a die-cut roll with labels side by side prints one row of labels per page. One across is as before.
  const lanes = isRoll && !customGeometryProof ? rollLanesOf(media) : { count: 1, gapMm: 0 };
  const laneW = labels.length ? layoutTemplate(labels[0].templateId).w : 0;
  const rowWidthMm = Math.round((lanes.count * laneW + (lanes.count - 1) * lanes.gapMm) * 1000) / 1000;
  const dims = isRoll ? getPaperDimensions(paperSize, labels[0]?.templateId) : sheetDimensions(paperSize, orientation);
  // A partly used sheet: either a used sheet fed again (its used areas kept clear on page 1), or a
  // trimmed piece (the whole job printed on pieces of that size).
  const reuseCheck = isRoll
    ? checkReuse(null, dims)
    : checkReuse(reuse, { pageW: dims.w, pageH: dims.h, cutterOn: Boolean(cutter) });
  errors.push(...reuseCheck.errors);
  // A trimmed piece prints at its own size, so it is turned by its own shape (wider than tall is landscape) whatever
  // Sheet Orientation says. A used sheet keeps the orientation it was chosen for.
  const trimmed = !isRoll && reuse?.mode === "trimmed";
  const printsLandscape = isRoll ? false : trimmed ? reuseCheck.pageW > reuseCheck.pageH : landscape;
  const sheetOrientation = isRoll ? null : printsLandscape ? "landscape" : "portrait";
  const pageW = reuseCheck.pageW;
  const pageH = reuseCheck.pageH;
  const usedAreas = reuseCheck.used;
  const jobId = jobIdOverride
    ? String(jobIdOverride)
    : makeJobId(labels, paperSize, now, sheetOrientation ?? "portrait");
  if (!/^[A-Za-z0-9-]{1,64}$/.test(jobId)) errors.push("The job ID is not valid. Start the job again from the queue.");
  const unplaced = [];
  let pages;
  let keepClear = [];
  let margin = 0;
  let gap = 0;
  let packMs = 0;
  const bleed = !isRoll && cutter ? cutter.bleed || 0 : 0;

  if (isRoll && lanes.count > 1) {
    // One row per page, filled left to right in queue order. The last row may leave lanes blank.
    pages = [];
    for (let i = 0; i < labels.length; i += lanes.count) {
      pages.push({
        items: labels.slice(i, i + lanes.count).map((label, lane) => {
          const t = layoutTemplate(label.templateId);
          const x = Math.round(lane * (laneW + lanes.gapMm) * 1000) / 1000;
          return { entry: label, t, x, y: 0, w: t.w, h: t.h, rotated: false };
        }),
      });
    }
  } else if (isRoll) {
    // One label per page, each page the size of its label.
    pages = labels.map((label) => {
      const t = layoutTemplate(label.templateId);
      return { items: [{ entry: label, t, x: 0, y: 0, w: t.w, h: t.h, rotated: false }] };
    });
  } else {
    margin = cutter ? cutter.margin : sheetMargin;
    gap = cutter ? Math.max(cutter.gap, sheetGap) : sheetGap;
    keepClear = cutter ? cutterKeepClear(pageW, pageH, bleed) : [];
    const started = Date.now();
    const packed = packSheets(
      labels.map((label) => {
        const t = layoutTemplate(label.templateId);
        return { label, t, w: t.w, h: t.h };
      }),
      { pageW, pageH, margin, gap, keepClear, firstPageKeepClear: usedAreas, allowRotate: true }
    );
    packMs = Date.now() - started;
    pages = packed.pages.map((page) => ({
      items: page.items.map((pl) => ({
        entry: pl.item.label,
        t: pl.item.t,
        x: pl.x,
        y: pl.y,
        w: pl.w,
        h: pl.h,
        rotated: pl.rotated,
      })),
    }));
    const usableW = pageW - margin * 2;
    const usableH = pageH - margin * 2;
    packed.unplaced.forEach(({ label, t }) => {
      const fitsSheet =
        (t.w <= usableW + EPS && t.h <= usableH + EPS) || (t.h <= usableW + EPS && t.w <= usableH + EPS);
      unplaced.push({
        sku: label.sku,
        templateId: t.id,
        size: sizeText(t),
        reason: fitsSheet
          ? `does not fit on a ${paperSize} sheet around the cutter marks and ruler`
          : `is larger than the printable area of a ${paperSize} sheet (${usableW} x ${usableH} mm inside the margins)`,
        fix: cutter
          ? "Turn off vinyl cutter marks for this label, or print it on its own sheet without marks."
          : "Print it on the thermal roll, or choose a smaller label size.",
      });
    });
  }

  pages = pages.map((page, i) => ({ pageId: `${jobId}-p${i + 1}`, ...page }));

  // Every placement is checked again here, so a fault in packing can never reach the printer.
  pages.forEach((page, pi) => {
    page.items.forEach((a, ai) => {
      const where = `${a.entry.sku} (${sizeText(a.t)}) on page ${pi + 1}`;
      const fx = a.rotated ? a.t.h : a.t.w;
      const fy = a.rotated ? a.t.w : a.t.h;
      if (Math.abs(a.w - fx) > 0.01 || Math.abs(a.h - fy) > 0.01)
        errors.push(`${where} is laid out at the wrong size.`);
      if (isRoll && lanes.count > 1) {
        const prev = page.items[ai - 1];
        if (a.x < -EPS || a.y !== 0 || a.x + a.w > rowWidthMm + EPS || (prev && a.x < prev.x + prev.w - EPS))
          errors.push(`${where} is outside its place on the row.`);
      }
      if (!isRoll) {
        if (
          a.x - bleed < -EPS ||
          a.y - bleed < -EPS ||
          a.x + a.w + bleed > pageW + EPS ||
          a.y + a.h + bleed > pageH + EPS
        ) {
          errors.push(`${where} runs off the page.`);
        }
        if (
          a.x < margin - EPS ||
          a.y < margin - EPS ||
          a.x + a.w > pageW - margin + EPS ||
          a.y + a.h > pageH - margin + EPS
        ) {
          errors.push(`${where} is inside the page margin.`);
        }
        if (keepClear.some((r) => overlaps(a, r))) errors.push(`${where} covers a cutter mark or the ruler.`);
        if (pi === 0 && usedAreas.some((r) => overlaps(a, r)))
          errors.push(`${where} lands on a used part of the sheet.`);
        page.items.slice(ai + 1).forEach((b) => {
          const grown = {
            x: a.x - gap / 2 + EPS,
            y: a.y - gap / 2 + EPS,
            w: a.w + gap - 2 * EPS,
            h: a.h + gap - 2 * EPS,
          };
          const other = { x: b.x - gap / 2, y: b.y - gap / 2, w: b.w + gap, h: b.h + gap };
          if (overlaps(grown, other))
            errors.push(`${where} overlaps ${b.entry.sku} or sits closer than the ${gap} mm gap.`);
        });
      }
    });
  });

  // Every requested label placed exactly once.
  const placedKeys = new Map();
  pages.forEach((page) =>
    page.items.forEach((p) => placedKeys.set(p.entry._uniqueId, (placedKeys.get(p.entry._uniqueId) || 0) + 1))
  );
  placedKeys.forEach((n, key) => {
    if (n > 1) errors.push(`Label ${key} would print ${n} times.`);
  });
  const placedCount = [...placedKeys.values()].length;
  if (placedCount + unplaced.length !== labels.length) {
    errors.push(`The layout holds ${placedCount + unplaced.length} labels but the job asks for ${labels.length}.`);
  }

  // Codes: every QR or barcode holds its label's SKU, and a QR is big enough to scan.
  // A roll's resolution: the loaded stock's when it sets one, else the one the caller gives, else none (checked at 203 dpi).
  const rollDpi = isRoll
    ? Number.isFinite(media?.dpi) && media.dpi > 0
      ? media.dpi
      : Number.isFinite(callerRollDpi) && callerRollDpi > 0
        ? callerRollDpi
        : null
    : null;
  const moduleMin = minQrModuleMm({ roll: isRoll, dpi: rollDpi });
  const smallQr = new Map();
  const barMin = minBarMm({ roll: isRoll, dpi: rollDpi ?? ASSUMED_ROLL_DPI });
  const thinBarcode = new Map();
  labels.forEach((label) => {
    if (!labelQrValue(label.sku))
      errors.push(`A ${sizeText(layoutTemplate(label.templateId))} label has no SKU, so its code would be empty.`);
    if (label.options?.editableArtwork != null) {
      try {
        const art = artworkPlan(label.options.editableArtwork, label.item, settings, label.templateId);
        if (!art.payload || art.moduleMm <= 0) errors.push(`${label.sku}: editable QR cannot be encoded.`);
        else if (art.moduleMm < moduleMin - EPS)
          smallQr.set(`${label.templateId}|${label.sku}`, { label, moduleMm: art.moduleMm });
        if (Object.values(art.text).some((layer) => !layer.fits))
          errors.push(`${label.sku}: editable text does not fit at the minimum readable size. Enlarge the layer.`);
      } catch {
        // Queue validation already records invalid artwork.
      }
      return;
    }
    const labelTemplate = layoutTemplate(label.templateId);
    const hasContents = Boolean(
      labelTemplate && labelTemplate.h >= 45 && parseContents(label.item?.contents).length > 0
    );
    const placement =
      label.options?.logoPlacement && label.options.logoPlacement !== "auto"
        ? label.options.logoPlacement
        : settings?.logoPlacement;
    const logoHidden = placement === "hidden";
    // The code the label really prints: a barcode too thin to scan has already become a QR code.
    const code = labelCodeType({
      templateId: label.templateId,
      requested: label.options?.codeType,
      settings,
      sku: label.sku,
      hasContents,
      logoHidden,
    });
    if (code === "barcode") {
      const bar = labelBarcodeGeometry(label.templateId, label.sku, { hasContents, logoHidden });
      if (bar && bar.barMm < barMin - EPS)
        thinBarcode.set(`${label.templateId}|${label.sku}`, { label, barMm: bar.barMm });
      return;
    }
    const qrConfig = normalizeQrDesignConfig(label.options?.qrConfig);
    if (code !== "qr" || qrConfig?.showQr === false) return;
    const qrMm = qrSizeMm(label.templateId, { theme: label.options?.theme, hasContents });
    const renderedItem = { ...label.item, sku: label.sku };
    const qrText = qrConfig
      ? resolveQrPayload({ item: renderedItem, templateId: label.templateId, settings, qrConfig })
      : labelQrContent(renderedItem, label.templateId, { website: settings?.website });
    const version = qrVersionFor(qrText);
    // The real size of a square, after the blank margin drawn for the quiet zone. The byte-mode estimate is
    // the fallback for text the encoder refuses.
    const geometry = labelQrGeometry(label.templateId, qrText, {
      theme: label.options?.theme,
      hasContents,
      paperSize: isRoll ? "Roll" : "A4",
      rollDpi: rollDpi ?? ASSUMED_ROLL_DPI,
    });
    const configured = qrConfig
      ? validateQrPrintability({
          payload: qrText,
          templateId: label.templateId,
          theme: label.options?.theme,
          hasContents,
          errorCorrectionLevel: qrConfig.errorCorrectionLevel,
          sizePreset: qrConfig.sizePreset,
          paperSize: isRoll ? "Roll" : "A4",
          rollDpi: rollDpi ?? ASSUMED_ROLL_DPI,
        })
      : null;
    const moduleMm = configured?.moduleMm ?? (geometry ? geometry.moduleMm : qrMm / (17 + 4 * version));
    if (configured && !qrText) {
      errors.push(`${label.sku}: configured QR has no valid payload. Fix or turn off the QR code before printing.`);
      return;
    }
    if (layoutTemplate(label.templateId).custom && (version > 10 || moduleMm < moduleMin - EPS))
      errors.push("Custom QR is too dense for this paper size. Use a larger label or shorter identifier.");
    if (moduleMm < moduleMin - EPS) smallQr.set(`${label.templateId}|${label.sku}`, { label, moduleMm });
  });
  if (smallQr.size) {
    const sample = [...smallQr.values()]
      .slice(0, 3)
      .map(
        ({ label, moduleMm }) =>
          `${label.sku} on ${sizeText(layoutTemplate(label.templateId))} (${moduleText(moduleMm)} mm per dot)`
      );
    const printer = !isRoll
      ? ""
      : rollDpi
        ? ` on a ${rollDpi} dpi thermal printer`
        : ` on a ${ASSUMED_ROLL_DPI} dpi thermal printer (resolution not set for this stock)`;
    warnings.push(
      `${smallQr.size} QR ${smallQr.size === 1 ? "code is" : "codes are"} below the ${moduleMin} mm per dot that scans reliably${printer}: ${sample.join("; ")}. Test-scan them, use a shorter SKU, or a bigger label.`
    );
  }

  if (thinBarcode.size) {
    const sample = [...thinBarcode.values()]
      .slice(0, 3)
      .map(
        ({ label, barMm }) =>
          `${label.sku} on ${sizeText(layoutTemplate(label.templateId))} (${barMm.toFixed(2)} mm bars)`
      );
    const printer = !isRoll ? "" : ` on a ${rollDpi || ASSUMED_ROLL_DPI} dpi thermal printer`;
    warnings.push(
      `${thinBarcode.size} ${thinBarcode.size === 1 ? "barcode has" : "barcodes have"} bars thinner than the ${barMin} mm that scans reliably${printer}: ${sample.join("; ")}. Use a QR code, a shorter SKU, or a wider label.`
    );
  }

  // A name cut short on its label, or a SKU that the label's width shrinks below the readable size, is named before
  // printing. Editable artwork has its own fit check above, so the standard layouts are checked here.
  const cutNames = new Map();
  const smallSkus = new Map();
  labels.forEach((label) => {
    if (label.options?.editableArtwork != null) return;
    const text = labelTextLayout(label.templateId, {
      item: label.item,
      codeType: label.options?.codeType || "qr",
      logoPlacement: label.options?.logoPlacement || settings?.logoPlacement || "left",
      fontScale: label.options?.fontScale || settings?.fontScale || "standard",
      qrConfig: label.options?.qrConfig || null,
      settings,
    });
    if (!text) return;
    const key = `${label.templateId}|${label.sku}`;
    if (text.name && !text.name.fits) cutNames.set(key, { label, boxMm: text.name.boxMm });
    if (text.sku.shrunk && text.sku.sizeMm < READABLE_TEXT_MM - EPS) {
      smallSkus.set(key, { label, sizeMm: text.sku.sizeMm });
    }
  });
  if (cutNames.size) {
    const sample = [...cutNames.values()]
      .slice(0, 3)
      .map(
        ({ label, boxMm }) =>
          `${label.sku} on ${sizeText(layoutTemplate(label.templateId))} (${boxMm.toFixed(1)} mm for the name)`
      );
    warnings.push(
      `${cutNames.size} ${cutNames.size === 1 ? "label prints" : "labels print"} a name cut short: ${sample.join("; ")}. Give the item a shorter short name, or use a larger label.`
    );
  }
  if (smallSkus.size) {
    const sample = [...smallSkus.values()]
      .slice(0, 3)
      .map(
        ({ label, sizeMm }) => `${label.sku} on ${sizeText(layoutTemplate(label.templateId))} (${sizeMm.toFixed(2)} mm)`
      );
    warnings.push(
      `${smallSkus.size} ${smallSkus.size === 1 ? "SKU prints" : "SKUs print"} below the ${READABLE_TEXT_MM} mm that reads as text: ${sample.join("; ")}. Use a shorter SKU, or a larger label.`
    );
  }
  // The roll limit: a label wider than the roll's range is blocked by any loaded roll (checkLabelsForStock above); with
  // no roll loaded it is planned at its own width. Either way the operator is told it belongs on a sheet.
  if (isRoll) {
    const wide = labels.filter((label) => layoutTemplate(label.templateId).w > ROLL_WIDTH_LIMIT_MM[1] + EPS);
    if (wide.length) {
      const sizes = [...new Set(wide.map((label) => sizeText(layoutTemplate(label.templateId))))].join(", ");
      const noun = wide.length === 1 ? "label is" : "labels are";
      const pronoun = wide.length === 1 ? "it" : "them";
      warnings.push(
        `${wide.length} ${noun} ${sizes}, wider than the ${ROLL_WIDTH_LIMIT_MM[1]} mm roll limit. A loaded thermal roll blocks ${pronoun}, so print ${pronoun} on a sheet.`
      );
    }
  }

  const identity = checkJobIdentities(labels, items);
  errors.push(...identity.errors);
  warnings.push(...identity.warnings);

  if (batches > 1) {
    warnings.push(
      `The queue has ${requestedTotal} labels, more than ${maxLabels} in one job, so it prints in ${batches} batches. This is batch ${batch + 1}.`
    );
  }

  const counts = {
    requested: labels.length,
    placed: placedCount,
    unplaced: unplaced.length,
    queueTotal: requestedTotal,
  };
  const usedArea = Math.min(
    pageW * pageH,
    usedAreas.reduce((sum, r) => sum + r.w * r.h, 0)
  );
  const stats = isRoll
    ? {
        sheets: pages.length,
        // With labels side by side, a blank lane on the last row is the only waste.
        utilization: pages.length ? pages.reduce((n, p) => n + p.items.length, 0) / (pages.length * lanes.count) : 1,
        wasteArea: Math.round(
          pages.reduce((n, p) => n + (lanes.count - p.items.length) * (p.items[0]?.w ?? 0) * (p.items[0]?.h ?? 0), 0)
        ),
        perPageFill: pages.map((p) => p.items.length / lanes.count),
        rotated: 0,
        packMs,
      }
    : { ...packingStats(pages, { pageW, pageH, usedArea }), packMs };
  const expectedMap = new Map();
  pages.forEach((page) =>
    page.items.forEach((p) => {
      const key = `${p.entry.sku}|${p.t.id}`;
      const row = expectedMap.get(key) || { sku: p.entry.sku, templateId: p.t.id, count: 0 };
      row.count += 1;
      expectedMap.set(key, row);
    })
  );
  // ST-C10: the saved style versions the labels were made with, so the job records which design it printed.
  const styleMap = new Map();
  pages.forEach((page) =>
    page.items.forEach((p) => {
      const ref = p.entry.options?.styleRef;
      if (!validStyleRef(ref)) return;
      const key = `${ref.id}@${ref.version}`;
      const row = styleMap.get(key) || { id: ref.id, version: ref.version, name: ref.name, labels: 0 };
      row.labels += 1;
      styleMap.set(key, row);
    })
  );
  const createdAt = now.toISOString();
  const manifest = {
    jobId,
    createdAt,
    media: media
      ? {
          id: media.id,
          name: media.name,
          version: media.version,
          family: media.family,
          geometry: media.geometry ?? null,
          rollWidthMm: media.rollWidthMm ?? null,
          labelLengthMm: media.labelLengthMm ?? null,
          // Only a known resolution is recorded: a stock without one keeps the manifest, and so its geometry hash, as it was.
          ...(Number.isFinite(media.dpi) ? { dpi: media.dpi } : {}),
          // Only a roll with labels side by side records its lanes, so one-across jobs keep their geometry hash.
          ...(lanes.count > 1 ? { lanes: lanes.count, laneGapMm: lanes.gapMm } : {}),
        }
      : null,
    paperSize,
    orientation: sheetOrientation,
    pageW,
    pageH,
    batch: batch + 1,
    batches,
    pages: pages.map((page) => ({
      pageId: page.pageId,
      placements: page.items.map((p) => ({
        sku: p.entry.sku,
        templateId: p.t.id,
        x: p.x,
        y: p.y,
        w: p.w,
        h: p.h,
        rotated: p.rotated,
        copy: p.entry.copyIndex + 1,
      })),
    })),
    expected: [...expectedMap.values()],
    ...(styleMap.size ? { styles: [...styleMap.values()] } : {}),
    reuse: isRoll || !reuse ? null : { mode: reuse.mode, used: usedAreas, pageW, pageH },
    stats: {
      sheets: stats.sheets,
      utilization: Number(stats.utilization.toFixed(4)),
      wasteArea: Math.round(stats.wasteArea),
    },
    counts: { requested: counts.requested, placed: counts.placed, unplaced: counts.unplaced },
  };

  return {
    ok: errors.length === 0 && unplaced.length === 0 && labels.length > 0,
    previewOnly: Boolean(customGeometryProof),
    jobId,
    createdAt,
    paperSize,
    orientation: sheetOrientation,
    pageW,
    pageH,
    labels,
    pages,
    // ST-R03: labels across a die-cut roll, the gap between them and the row width. Null for one across and sheets.
    lanes: lanes.count > 1 ? { count: lanes.count, gapMm: lanes.gapMm, rowWidthMm } : null,
    // An estimate for a roll job (see estimateRollLengthMm); null for a sheet.
    rollLengthMm: isRoll
      ? estimateRollLengthMm(pages, media?.gapMm, media?.geometry === "die_cut" ? media?.labelLengthMm : null)
      : null,
    // The resolution a roll's codes are checked at (null for a sheet, or when no resolution is known).
    rollDpi,
    unplaced,
    errors: [...new Set(errors)],
    warnings,
    identity,
    counts,
    stats,
    stock: {
      profile: media?.name ?? null,
      geometry: media?.geometry ?? null,
      groups: stockCheck.groups,
    },
    usedAreas,
    batch,
    batches,
    manifest,
  };
}

/** One-line summary of why a job cannot print, for a toast. */
export function planBlockReason(plan) {
  if (!plan.labels.length) return "The print queue is empty.";
  if (plan.unplaced.length) {
    const u = plan.unplaced[0];
    return `${plan.unplaced.length} label${plan.unplaced.length === 1 ? "" : "s"} cannot be placed: ${u.sku} (${u.size}) ${u.reason}. ${u.fix}`;
  }
  if (plan.errors.length) return plan.errors[0];
  return "";
}

// One planner for every way a job leaves the app: the preview, Print, Print Now, and the
// cutter files. It works out every label in the job, places them on pages, then checks the
// result before anything is printed: every requested label placed exactly once, nothing
// overlapping, nothing off the page or over the cutter marks, codes big enough to scan.
// A job with a problem is blocked, with a plain list of what is wrong and how to fix it.
//
// All sizes are in mm. Page coordinates start at the page's top-left corner.

import { TEMPLATES, resolveTemplateId, makeSequencedSku, unitItem, resolveCodeType, labelQrValue, qrSizeMm } from "../config/tokens.js";
import { packSheets } from "./sheetPacking.js";
import { getPaperDimensions } from "./printUtils.js";
import { cutterKeepClear } from "./cutterUtils.js";
import { checkJobIdentities } from "./assetIdentity.js";

// The most labels one job may hold. Bigger queues print in batches of this size, so the app
// never builds or lays out thousands of labels at once.
export const MAX_LABELS_PER_JOB = 1000;
// The most labels one queue line may ask for.
export const MAX_COPIES_PER_ENTRY = 500;

// Smallest QR module that prints and scans reliably: 3 dots on a 203 dpi thermal printer,
// and 0.25 mm on an inkjet sheet.
export const MIN_QR_MODULE_MM = { Roll: 0.375, sheet: 0.25 };

const EPS = 1e-6;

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

/**
 * The labels of one batch of the queue, in queue order. Only the labels in the batch are built.
 * Each label keeps its queue line's fields (templateId, options) so it can be drawn as before.
 */
export function expandQueue(queue = [], { batch = 0, maxLabels = MAX_LABELS_PER_JOB } = {}) {
  const from = batch * maxLabels;
  const to = from + maxLabels;
  const labels = [];
  let index = 0;
  queue.forEach((entry, entryIndex) => {
    const count = entryCount(entry);
    const start = index;
    index += count;
    if (index <= from || start >= to) return;
    const seq = entry.sequenceConfig || { enabled: false };
    const numbered = Boolean(seq.enabled) && count > 1;
    const templateId = resolveTemplateId(entry.templateId);
    for (let copy = Math.max(0, from - start); copy < Math.min(count, to - start); copy++) {
      const sku = makeSequencedSku(entry.item?.sku, seq, copy);
      labels.push({
        ...entry,
        templateId,
        item: unitItem(entry.item, sku, numbered),
        sku,
        baseSku: entry.item?.sku,
        baseId: entry.item?.id,
        entryIndex,
        copyIndex: copy,
        numbered,
        _uniqueId: `${entryIndex}-${copy}-${sku}`,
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

/** Job id from the date and the job's contents: the same job keeps the same id. */
export function makeJobId(labels, paperSize, now = new Date()) {
  const day = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;
  const content = `${paperSize}|${labels.map((l) => `${l.sku}@${l.templateId}`).join(",")}`;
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

/**
 * Plans a job.
 * opts: paperSize ("A4" | "Letter" | "Roll"), sheetMargin, sheetGap, cutter (null or
 *   { bleed, gap, margin } from cutterSpacing), settings (for code rules), items (library, for
 *   identity checks), batch, maxLabels, now (Date).
 * Returns { ok, jobId, createdAt, paperSize, pageW, pageH, labels, pages, unplaced, errors,
 *   warnings, identity, counts, batch, batches, manifest }.
 * pages: [{ pageId, items: [{ entry, t, x, y, w, h, rotated }] }] where entry is the label.
 */
export function planJob(queue = [], opts = {}) {
  const {
    paperSize = "A4",
    sheetMargin = 5,
    sheetGap = 1.5,
    cutter = null,
    settings = null,
    items = [],
    batch: requestedBatch = 0,
    maxLabels = MAX_LABELS_PER_JOB,
    now = new Date(),
  } = opts;
  const errors = [];
  const warnings = [];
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

  const labels = expandQueue(queue, { batch, maxLabels });
  const isRoll = paperSize === "Roll";
  const dims = getPaperDimensions(paperSize, labels[0]?.templateId);
  const pageW = dims.w;
  const pageH = dims.h;
  const jobId = makeJobId(labels, paperSize, now);
  const unplaced = [];
  let pages = [];
  let keepClear = [];
  let margin = 0;
  let gap = 0;
  const bleed = !isRoll && cutter ? cutter.bleed || 0 : 0;

  if (isRoll) {
    // One label per page, each page the size of its label.
    pages = labels.map((label) => {
      const t = TEMPLATES[label.templateId];
      return { items: [{ entry: label, t, x: 0, y: 0, w: t.w, h: t.h, rotated: false }] };
    });
  } else {
    margin = cutter ? cutter.margin : sheetMargin;
    gap = cutter ? Math.max(cutter.gap, sheetGap) : sheetGap;
    keepClear = cutter ? cutterKeepClear(pageW, pageH, bleed) : [];
    const packed = packSheets(
      labels.map((label) => {
        const t = TEMPLATES[label.templateId];
        return { label, t, w: t.w, h: t.h };
      }),
      { pageW, pageH, margin, gap, keepClear, allowRotate: true }
    );
    pages = packed.pages.map((page) => ({
      items: page.items.map((pl) => ({ entry: pl.item.label, t: pl.item.t, x: pl.x, y: pl.y, w: pl.w, h: pl.h, rotated: pl.rotated })),
    }));
    const usableW = pageW - margin * 2;
    const usableH = pageH - margin * 2;
    packed.unplaced.forEach(({ label, t }) => {
      const fitsSheet = (t.w <= usableW + EPS && t.h <= usableH + EPS) || (t.h <= usableW + EPS && t.w <= usableH + EPS);
      unplaced.push({
        sku: label.sku,
        templateId: t.id,
        size: sizeText(t),
        reason: fitsSheet
          ? `does not fit on a ${paperSize} sheet around the cutter marks and ruler`
          : `is larger than the printable area of a ${paperSize} sheet (${usableW} x ${usableH} mm inside the margins)`,
        fix: cutter ? "Turn off vinyl cutter marks for this label, or print it on its own sheet without marks." : "Print it on the thermal roll, or choose a smaller label size.",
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
      if (Math.abs(a.w - fx) > 0.01 || Math.abs(a.h - fy) > 0.01) errors.push(`${where} is laid out at the wrong size.`);
      if (!isRoll) {
        if (a.x - bleed < -EPS || a.y - bleed < -EPS || a.x + a.w + bleed > pageW + EPS || a.y + a.h + bleed > pageH + EPS) {
          errors.push(`${where} runs off the page.`);
        }
        if (a.x < margin - EPS || a.y < margin - EPS || a.x + a.w > pageW - margin + EPS || a.y + a.h > pageH - margin + EPS) {
          errors.push(`${where} is inside the page margin.`);
        }
        if (keepClear.some((r) => overlaps(a, r))) errors.push(`${where} covers a cutter mark or the ruler.`);
        page.items.slice(ai + 1).forEach((b) => {
          const grown = { x: a.x - gap / 2 + EPS, y: a.y - gap / 2 + EPS, w: a.w + gap - 2 * EPS, h: a.h + gap - 2 * EPS };
          const other = { x: b.x - gap / 2, y: b.y - gap / 2, w: b.w + gap, h: b.h + gap };
          if (overlaps(grown, other)) errors.push(`${where} overlaps ${b.entry.sku} or sits closer than the ${gap} mm gap.`);
        });
      }
    });
  });

  // Every requested label placed exactly once.
  const placedKeys = new Map();
  pages.forEach((page) => page.items.forEach((p) => placedKeys.set(p.entry._uniqueId, (placedKeys.get(p.entry._uniqueId) || 0) + 1)));
  placedKeys.forEach((n, key) => {
    if (n > 1) errors.push(`Label ${key} would print ${n} times.`);
  });
  const placedCount = [...placedKeys.values()].length;
  if (placedCount + unplaced.length !== labels.length) {
    errors.push(`The layout holds ${placedCount + unplaced.length} labels but the job asks for ${labels.length}.`);
  }

  // Codes: every QR or barcode holds its label's SKU, and a QR is big enough to scan.
  const moduleMin = isRoll ? MIN_QR_MODULE_MM.Roll : MIN_QR_MODULE_MM.sheet;
  const smallQr = new Map();
  labels.forEach((label) => {
    if (!labelQrValue(label.sku)) errors.push(`A ${sizeText(TEMPLATES[label.templateId])} label has no SKU, so its code would be empty.`);
    const code = resolveCodeType({ templateId: label.templateId, requested: label.options?.codeType, settings });
    if (code !== "qr") return;
    const hasContents = String(label.item?.contents || "").trim().length > 0;
    const qrMm = qrSizeMm(label.templateId, { theme: label.options?.theme, hasContents });
    const version = qrVersionFor(labelQrValue(label.sku));
    const moduleMm = qrMm / (17 + 4 * version);
    if (moduleMm < moduleMin - EPS) smallQr.set(`${label.templateId}|${label.sku}`, { label, moduleMm });
  });
  if (smallQr.size) {
    const sample = [...smallQr.values()].slice(0, 3).map(({ label, moduleMm }) => `${label.sku} on ${sizeText(TEMPLATES[label.templateId])} (${moduleMm.toFixed(2)} mm per dot)`);
    warnings.push(
      `${smallQr.size} QR ${smallQr.size === 1 ? "code is" : "codes are"} below the ${moduleMin} mm per dot that scans reliably${isRoll ? " on a 203 dpi thermal printer" : ""}: ${sample.join("; ")}. Test-scan them, use a shorter SKU, or a bigger label.`
    );
  }

  const identity = checkJobIdentities(labels, items);
  errors.push(...identity.errors);
  warnings.push(...identity.warnings);

  if (batches > 1) {
    warnings.push(`The queue has ${requestedTotal} labels, more than ${maxLabels} in one job, so it prints in ${batches} batches. This is batch ${batch + 1}.`);
  }

  const counts = { requested: labels.length, placed: placedCount, unplaced: unplaced.length, queueTotal: requestedTotal };
  const expectedMap = new Map();
  pages.forEach((page) =>
    page.items.forEach((p) => {
      const key = `${p.entry.sku}|${p.t.id}`;
      const row = expectedMap.get(key) || { sku: p.entry.sku, templateId: p.t.id, count: 0 };
      row.count += 1;
      expectedMap.set(key, row);
    })
  );
  const createdAt = now.toISOString();
  const manifest = {
    jobId,
    createdAt,
    paperSize,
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
    counts: { requested: counts.requested, placed: counts.placed, unplaced: counts.unplaced },
  };

  return {
    ok: errors.length === 0 && unplaced.length === 0 && labels.length > 0,
    jobId,
    createdAt,
    paperSize,
    pageW,
    pageH,
    labels,
    pages,
    unplaced,
    errors: [...new Set(errors)],
    warnings,
    identity,
    counts,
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

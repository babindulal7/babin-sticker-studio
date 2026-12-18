// ST-28: Adapter connecting independent Free Design documents to the existing Print Queue,
// sheet packing, and job history via immutable artwork snapshots.

import { inspectFreeDesignPreflight } from "./freeDesignDoc.js";
import { resolveDesignVariables } from "./freeDesignVariables.js";

/**
 * The queue template id for a Free Design size: `free-<w×10>x<h×10>`, with `r<radius×10>` when the cut corner
 * radius is known, so the cut files follow the design's own corners rather than a guessed radius.
 */
export function freeDesignTemplateId(widthMm, heightMm, cornerRadiusMm = null) {
  const w10 = Math.max(80, Math.min(5000, Math.round((Number(widthMm) || 40) * 10)));
  const h10 = Math.max(80, Math.min(5000, Math.round((Number(heightMm) || 40) * 10)));
  const r = Number(cornerRadiusMm);
  if (cornerRadiusMm == null || !Number.isFinite(r) || r < 0) return `free-${w10}x${h10}`;
  const r10 = Math.min(Math.round(r * 10), Math.floor(Math.min(w10, h10) / 2));
  return `free-${w10}x${h10}r${r10}`;
}

export function parseFreeDesignTemplateId(id) {
  const m = typeof id === "string" && /^free-(\d{2,4})x(\d{2,4})(?:r(\d{1,4}))?$/.exec(id);
  if (!m) return null;
  const w = Number(m[1]) / 10;
  const h = Number(m[2]) / 10;
  return {
    id,
    name: `Free Design ${w}×${h} mm`,
    size: `${w}×${h} mm`,
    w,
    h,
    freeDesign: true,
    ...(m[3] != null ? { radius: Math.min(Number(m[3]) / 10, w / 2, h / 2) } : {}),
  };
}

/**
 * The corner radius the cutter can follow for a design's outline, in mm. The cutter cuts rounded rectangles, so a
 * circle is a rectangle with half-width corners; an oval or a drawn outline has no exact match (see preflight).
 */
export function freeDesignCutRadiusMm(doc) {
  const w = Number(doc?.widthMm) || 0;
  const h = Number(doc?.heightMm) || 0;
  if (doc?.shape === "rounded") return Math.min(doc.cornerRadiusMm || 2.5, w / 2, h / 2);
  if (doc?.shape === "ellipse") return Math.min(w, h) / 2;
  if (doc?.shape === "path") return 0;
  return 0;
}

/** The preflight findings that stop a design from being queued: a code that would print blank or cannot encode. */
export function freeDesignQueueErrors(doc) {
  return inspectFreeDesignPreflight(doc).filter((w) => w.severity === "error");
}

/**
 * The batch rows whose filled-in design has a queue error, as { rowNumber, errors }. A row with an empty SKU in a
 * barcode, for example, would print a blank code, so the batch is held until it is fixed.
 */
export function freeDesignBatchErrors(doc, rows = []) {
  const out = [];
  for (const r of rows) {
    const errors = freeDesignQueueErrors(resolveDesignVariables(doc, r.row || {}));
    if (errors.length) out.push({ rowNumber: r.rowNumber, errors });
  }
  return out;
}

/**
 * Builds a Print Queue entry carrying a frozen deep-cloned DesignDocument snapshot.
 * Editing or deleting the source Free Design later NEVER mutates queued or printed jobs.
 */
export function createFreeDesignQueueEntry(
  doc,
  { qty = 1, variables = null, overrideWarnings = [], rowNumber = null } = {}
) {
  const resolved = variables ? resolveDesignVariables(doc, variables) : doc;
  const snapshot = JSON.parse(JSON.stringify(resolved));
  const safeQty = Math.max(1, Math.floor(Number(qty) || 1));
  const templateId = freeDesignTemplateId(snapshot.widthMm, snapshot.heightMm, freeDesignCutRadiusMm(snapshot));
  const warnings = inspectFreeDesignPreflight(snapshot);

  return {
    item: {
      // Each batch row is its own label, so it gets its own id; one design queued alone keeps the plain id.
      id: `free:${snapshot.id}:${snapshot.revision || 1}${Number.isInteger(rowNumber) ? `:row${rowNumber}` : ""}`,
      sku: variables?.sku || variables?.location || snapshot.name.slice(0, 24),
      name: snapshot.name || "Free Design",
      category: "Free Design",
      isFreeDesign: true,
    },
    templateId,
    qty: safeQty,
    options: {
      freeDesignSnapshot: snapshot,
      freeDesignMeta: {
        sourceId: doc.id,
        sourceRevision: doc.revision || 1,
        queuedAt: new Date().toISOString(),
        warningsCount: warnings.length,
        overrideWarnings: Array.isArray(overrideWarnings) ? [...overrideWarnings] : [],
      },
    },
  };
}

/** Extracts the immutable Free Design snapshot from a queue entry, if present. */
export function getFreeDesignSnapshot(entry) {
  return entry?.options?.freeDesignSnapshot || null;
}

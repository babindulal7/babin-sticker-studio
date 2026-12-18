// ST-28: Adapter connecting independent Free Design documents to the existing Print Queue,
// sheet packing, and job history via immutable artwork snapshots.

import { inspectFreeDesignPreflight } from "./freeDesignDoc.js";
import { resolveDesignVariables } from "./freeDesignVariables.js";

export function freeDesignTemplateId(widthMm, heightMm) {
  const w10 = Math.max(80, Math.min(5000, Math.round((Number(widthMm) || 40) * 10)));
  const h10 = Math.max(80, Math.min(5000, Math.round((Number(heightMm) || 40) * 10)));
  return `free-${w10}x${h10}`;
}

export function parseFreeDesignTemplateId(id) {
  const m = typeof id === "string" && /^free-(\d{2,4})x(\d{2,4})$/.exec(id);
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
  };
}

/**
 * Builds a Print Queue entry carrying a frozen deep-cloned DesignDocument snapshot.
 * Editing or deleting the source Free Design later NEVER mutates queued or printed jobs.
 */
export function createFreeDesignQueueEntry(doc, { qty = 1, variables = null, overrideWarnings = [] } = {}) {
  const resolved = variables ? resolveDesignVariables(doc, variables) : doc;
  const snapshot = JSON.parse(JSON.stringify(resolved));
  const safeQty = Math.max(1, Math.floor(Number(qty) || 1));
  const templateId = freeDesignTemplateId(snapshot.widthMm, snapshot.heightMm);
  const warnings = inspectFreeDesignPreflight(snapshot);

  return {
    item: {
      id: `free:${snapshot.id}:${snapshot.revision || 1}`,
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

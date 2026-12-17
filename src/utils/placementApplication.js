// Explicit operator confirmation through the existing append-only history. No auto-application.
import { cleanPlacementRecord } from "./placementRecords.js";
import { reprintEntriesFor } from "./jobHistory.js";
import { TEMPLATES } from "../config/tokens.js";
export function placementApplicationDrafts(view, { guide, key, printedAt, confirmed = false } = {}) {
  const refuse = (message) => ({ errors: [message] });
  if (!confirmed) return refuse("Confirm physical placement and scan first.");
  let g;
  try {
    g = cleanPlacementRecord(guide);
  } catch {
    return refuse("Save a valid placement guide first.");
  }
  if (g.choice !== "candidate") return refuse("Save a measured clear candidate surface before application.");
  const label = view?.labels?.get(key),
    rev = label && view.revisions.get(label.printedIn);
  if (!label || !rev || label.status !== "verified" || label.printedAt !== printedAt || label.sku !== g.sku)
    return refuse("Select a current verified sticker for this exact asset.");
  const picked = reprintEntriesFor(rev.queue, [key]);
  if (!picked.ok || picked.entries.length !== 1) return refuse("Printed asset snapshot is unavailable.");
  const entry = picked.entries[0],
    item = entry.item;
  if (String(item?.id ?? "") !== g.itemId || item?.sku !== g.sku)
    return refuse("Printed item identity differs from saved guide.");
  const t = Object.hasOwn(TEMPLATES, entry.templateId) ? TEMPLATES[entry.templateId] : null;
  if (!t || t.w > g.widthMm || t.h > g.heightMm) return refuse("Printed preset does not fit the measured clear area.");
  const scans = (view.scans ?? []).filter((s) => s.key === key && s.printedAt === printedAt && s.revisionId === rev.id);
  if (!scans.length || !scans[scans.length - 1].ok)
    return refuse("Record a successful scan of this sticker first: Print Queue, Verify, Find a printed label.");
  return {
    drafts: [
      {
        type: "applied",
        jobId: rev.jobId,
        revisionId: rev.id,
        labels: [key],
        note: "Operator confirmed physical application using saved placement guide.",
      },
    ],
  };
}

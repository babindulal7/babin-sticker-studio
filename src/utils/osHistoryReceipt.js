// This file exports untrusted local reports, not authenticated actor identities.
import { acceptedHistoryEvents, labelKeyOf } from "./jobHistory.js";
import { isOsUnit, validateOsQueue } from "./osUnitImport.js";
export const RECEIPT_SCHEMA = "babin.sticker-history.v1";
export const RECEIPT_MAX = 500;
export const RECEIPT_MAX_BYTES = 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SOURCE_JOB = /^[A-Za-z0-9-]{1,64}$/;
const ACTION = Object.freeze({
  print_submitted: "submitted",
  printed: "printed",
  print_failed: "failed",
  print_cancelled: "cancelled",
  verified: "verified",
  applied: "applied",
});
function unitsOf(revision) {
  const queue = revision.data?.queue;
  if (!Array.isArray(queue)) throw new Error("The saved job has no queue snapshot.");
  validateOsQueue(queue);
  const units = new Map();
  for (const entry of queue) {
    const item = entry.item;
    if (!isOsUnit(item)) continue;
    const tag = item.sku;
    if (
      !UUID.test(item.osUnitId) ||
      typeof tag !== "string" ||
      tag.length < 1 ||
      tag.length > 118 ||
      tag !== tag.trim() ||
      /[\x00-\x1f\x7f]/.test(tag) ||
      item.osAssetTag !== tag ||
      Number(entry.copyOffset ?? 0) !== 0
    ) {
      throw new Error("Saved OS identity is not eligible for a central receipt.");
    }
    const key = labelKeyOf(tag, 1);
    if (units.has(key)) throw new Error("Ambiguous unit in saved print revision.");
    units.set(key, { unit_id: item.osUnitId, asset_tag: tag });
  }
  return units;
}
/** Per local job, exact unit identity from the accepted revision snapshot.
 * Legacy labels and inferred stages are not exported. No file/network writes here.
 */
export function buildOsHistoryReceipt(events, jobId, unitId = null) {
  if (typeof jobId !== "string" || !SOURCE_JOB.test(jobId) || (unitId !== null && !UUID.test(unitId))) {
    throw new Error("Invalid local job or unit.");
  }
  const accepted = acceptedHistoryEvents(events);
  const revisions = new Map();
  for (const event of accepted) {
    if (event.type === "revision_ready" && event.jobId === jobId) {
      revisions.set(event.id, event);
    }
  }
  const maps = new Map(),
    rows = [],
    seen = new Set();
  // A local job may be submitted again after failure or cancellation. Bind each
  // physical label to its accepted submission event, not its reusable job ID.
  // Track all jobs to prevent a later reprint from being attributed to an older revision.
  const attempts = new Map();
  for (const event of accepted) {
    if (event.type === "reprint_requested") {
      for (const key of event.labels) attempts.delete(key);
      continue;
    }
    const action = ACTION[event.type];
    if (!action) continue;
    const chosenJob = event.jobId === jobId;
    let units = null;
    if (chosenJob) {
      const revision = revisions.get(event.revisionId);
      if (!revision) throw new Error("A recorded outcome has no matching saved revision.");
      if (!maps.has(revision.id)) maps.set(revision.id, unitsOf(revision));
      units = maps.get(revision.id);
    }
    for (const key of event.labels) {
      let attempt = attempts.get(key);
      let emit = true;
      if (action === "submitted") {
        if (attempt?.pending && attempt.revisionId === event.revisionId) {
          // An already pending submission remains one attempt.
          emit = false;
        } else {
          attempt = {
            id: "A-" + event.id,
            revisionId: event.revisionId,
            jobId: event.jobId,
            pending: true,
            printed: false,
          };
          attempts.set(key, attempt);
        }
      }
      const identity = units?.get(key);
      const selected = identity && (unitId === null || identity.unit_id === unitId);
      const matches = attempt?.revisionId === event.revisionId && attempt?.jobId === event.jobId;
      const validStep =
        matches &&
        (action === "submitted" ||
          (["printed", "failed", "cancelled"].includes(action) && attempt.pending) ||
          (["verified", "applied"].includes(action) && attempt.printed));
      if (selected && !validStep)
        throw new Error("Outcome does not belong to the accepted print attempt. Review local history.");
      if (selected && emit) {
        if (!SOURCE_JOB.test(attempt.id)) throw new Error("Legacy submission ID cannot be exported safely.");
        const unique = identity.unit_id + ":" + event.id;
        if (seen.has(unique)) throw new Error("Duplicate unit/event report.");
        seen.add(unique);
        rows.push({
          source_event_id: event.id,
          source_job_id: attempt.id,
          ...identity,
          action,
          reported_at: event.at,
        });
        if (rows.length > RECEIPT_MAX) throw new Error("Too many reports for one file. Export one unit at a time.");
      }
      if (matches && action === "printed" && validStep) {
        attempt.pending = false;
        attempt.printed = true;
      } else if (matches && ["failed", "cancelled"].includes(action) && validStep) {
        attempts.delete(key);
      }
    }
  }
  const file = { schema: RECEIPT_SCHEMA, events: rows };
  if (new TextEncoder().encode(JSON.stringify(file)).length > RECEIPT_MAX_BYTES) {
    throw new Error("Receipt file exceeds the OS limit.");
  }
  return file;
}
export function receiptUnitChoices(events, jobId) {
  const out = new Map();
  for (const revision of acceptedHistoryEvents(events)) {
    if (revision.type !== "revision_ready" || revision.jobId !== jobId) continue;
    for (const identity of unitsOf(revision).values()) {
      const old = out.get(identity.unit_id);
      if (old && old.asset_tag !== identity.asset_tag)
        throw new Error("Unit tag changed between revisions; review in OS.");
      out.set(identity.unit_id, identity);
    }
  }
  return [...out.values()];
}

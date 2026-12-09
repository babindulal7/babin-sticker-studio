// This file exports untrusted local reports, not authenticated actor identities.
import { acceptedHistoryEvents, labelKeyOf } from "./jobHistory.js";
import { isOsUnit, validateOsQueue } from "./osUnitImport.js";
export const RECEIPT_SCHEMA = "babin.sticker-history.v1";
export const RECEIPT_MAX = 500;
export const RECEIPT_MAX_BYTES = 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SOURCE_JOB = /^[A-Za-z0-9-]{1,64}$/;
const ACTION = Object.freeze({
  print_submitted:"submitted", printed:"printed", print_failed:"failed",
  print_cancelled:"cancelled", verified:"verified", applied:"applied"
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
    if (!UUID.test(item.osUnitId) || typeof tag !== "string" || tag.length < 1 ||
      tag.length > 118 || tag !== tag.trim() || /[\x00-\x1f\x7f]/.test(tag) ||
      item.osAssetTag !== tag || Number(entry.copyOffset ?? 0) !== 0) {
      throw new Error("Saved OS identity is not eligible for a central receipt.");
    }
    const key = labelKeyOf(tag, 1);
    if (units.has(key)) throw new Error("Ambiguous unit in saved print revision.");
    units.set(key, { unit_id:item.osUnitId, asset_tag:tag });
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
  const maps = new Map(), rows = [], seen = new Set();
  for (const event of accepted) {
    const action = ACTION[event.type];
    if (!action || event.jobId !== jobId) continue;
    const revision = revisions.get(event.revisionId);
    if (!revision) throw new Error("A recorded outcome has no matching saved revision.");
    if (!maps.has(revision.id)) maps.set(revision.id, unitsOf(revision));
    const units = maps.get(revision.id);
    for (const key of event.labels) {
      const identity = units.get(key);
      if (!identity || (unitId !== null && identity.unit_id !== unitId)) continue;
      const unique = identity.unit_id + ":" + event.id;
      if (seen.has(unique)) throw new Error("Duplicate unit/event report.");
      seen.add(unique);
      rows.push({source_event_id:event.id,source_job_id:event.jobId,...identity,action,reported_at:event.at});
      if (rows.length > RECEIPT_MAX) throw new Error("Too many reports for one file. Export one unit at a time.");
    }
  }
  const file = {schema:RECEIPT_SCHEMA, events:rows};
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
      if (old && old.asset_tag !== identity.asset_tag) throw new Error("Unit tag changed between revisions; review in OS.");
      out.set(identity.unit_id, identity);
    }
  }
  return [...out.values()];
}

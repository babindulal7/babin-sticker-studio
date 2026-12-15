// ST-11: the print and cut history of jobs.
//
// The history is an append-only list of events. Every count, stage and label status is worked out by
// folding the events in order, so a repeated, merged or rejected event cannot count a label twice.
// A label is one physical sticker, identified by its SKU and copy number. Printing a label again is a
// reprint: the old sticker is spoiled with a reason and the new print is recorded against the same
// label. A print never counts by itself: the operator confirms which labels came out of the printer.

import { expandQueue, queueLabelCount, repeatIdentityMap } from "./jobPlanner.js";
import { sizeCopyInfo } from "./multiSizeQueue.js";
import { isOsUnit } from "./osUnitImport.js";

export const JOB_HISTORY_VERSION = 1;

export const HISTORY_LIMITS = Object.freeze({
  events: 20000, // appends stop here; export a backup and start a new history
  labelsPerEvent: 2000,
  noteChars: 500,
  reasonChars: 200,
  dataChars: 400000, // one revision's queue snapshot, as JSON
  eventChars: 700000, // one whole event as JSON: bigger than any valid event, so bigger received ones are refused
});

export const EVENT_TYPES = Object.freeze([
  "revision_ready", // a job's geometry is frozen: its labels, queue snapshot and settings
  "bundle_exported", // the job bundle zip was saved
  "print_submitted", // the print dialog accepted the job. Not the same as printed
  "print_cancelled", // the operator cancelled the print dialog: nothing was printed
  "print_failed", // the print failed, or the operator said these labels did not come out
  "printed", // the operator confirmed these labels came out of the printer
  "cut_confirmed", // the operator confirmed the cut of printed labels
  "verified", // the operator confirmed printed labels check out
  "applied", // the operator confirmed the labels are on the gear
  "reprint_requested", // printed labels are spoiled and will be printed again, with a reason
  "note", // a note on a job
]);

// Label statuses that count as a good, printed label.
const GOOD = new Set(["printed", "cut", "verified", "applied"]);
const JOB_ID = /^[A-Za-z0-9-]{1,64}$/;
const EVENT_ID = /^[A-Za-z0-9_.:-]{1,80}$/;
const SHA256 = /^[0-9a-f]{64}$/;

const isPlain = (v) => v != null && typeof v === "object" && !Array.isArray(v);
const fail = (errors) => ({ ok: false, duplicate: false, events: null, event: null, errors });
const byTimeThenId = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** A new event or revision id. Ids are random, so two devices never write the same one. */
export function newHistoryId() {
  const uuid = globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  return `ev-${uuid}`;
}

/** The key of one physical label: its SKU and its copy number (from 1). */
export function labelKeyOf(sku, copy) {
  return `${String(sku ?? "").trim()}#${Number(copy)}`;
}

/** The displayed asset code and copy number do not include the history-only repeat suffix. */
export function parseLabelKey(key) {
  const i = String(key).lastIndexOf("#");
  return { sku: key.slice(0, i), copy: Number(key.slice(i + 1).split(".")[0]) };
}

export const LEGACY_REPEAT_REVIEW =
  "This sticker has older repeat history with uncertain placement identity. Keep the history and review the original print before using it again.";

const baseHistoryKey = (key) => {
  const { sku, copy } = parseLabelKey(key);
  return labelKeyOf(sku, copy);
};

/** Earlier builds assigned repeat suffixes in packed-page order, not queue order. Never guess that mapping. */
export function legacyRepeatBases(events = []) {
  const bases = new Set();
  for (const event of events) {
    if (event?.type !== "revision_ready" || event.data?.repeatIdentityVersion === 1) continue;
    for (const key of Array.isArray(event.labels) ? event.labels : []) {
      if (typeof key === "string" && /#[0-9]+\.[0-9]+$/.test(key)) bases.add(baseHistoryKey(key));
    }
  }
  return bases;
}

export function legacyRepeatProblem(bases, keys = []) {
  return keys.some((key) => bases?.has(baseHistoryKey(key))) ? LEGACY_REPEAT_REVIEW : null;
}

export function historyKeyOfLabel(label) {
  const base = labelKeyOf(label.sku, label.copyIndex + 1);
  return label.historyOccurrence > 1 ? `${base}.${label.historyOccurrence}` : base;
}

/** Keep the actual queue occurrence, never derive a suffix from the packing order. */
export function labelKeysOfPlan(plan) {
  const keys = [];
  const seen = new Set();
  const errors = new Set();
  const warnings = new Set();
  const pages = plan?.pages ?? [];
  for (const page of pages) {
    for (const { entry } of page.items) {
      const key = historyKeyOfLabel(entry);
      if (seen.has(key)) errors.add(`Conflicting label identity for ${key}.`);
      if (entry.historyOccurrence > 1) warnings.add(`${entry.sku} has an additional local sticker copy.`);
      seen.add(key);
      keys.push(key);
    }
  }
  if (plan?.manifest?.pages?.length && !pages.length) errors.add("The job has no physical queue placements.");
  return { ok: errors.size === 0, keys, errors: [...errors], warnings: [...warnings] };
}

// A queue entry as the revision keeps it. Strings longer than 2000 characters (photos, for example)
// are left out; the label text and codes do not need them.
export function snapshotEntry(entry) {
  const item = {};
  for (const [k, v] of Object.entries(entry?.item ?? {})) {
    if (!(typeof v === "string" && v.length > 2000)) item[k] = v;
  }
  return JSON.parse(JSON.stringify({ ...entry, item }));
}

function cleanEvent(raw, limits) {
  if (!isPlain(raw)) return { error: "An event is not an object." };
  if (typeof raw.id !== "string" || !EVENT_ID.test(raw.id)) return { error: "An event has no valid id." };
  if (!EVENT_TYPES.includes(raw.type)) return { error: `An event has an unknown type (${String(raw.type)}).` };
  if (typeof raw.jobId !== "string" || !JOB_ID.test(raw.jobId)) return { error: "An event has no valid job id." };
  const time = typeof raw.at === "string" ? Date.parse(raw.at) : NaN;
  if (Number.isNaN(time)) return { error: "An event has no valid time." };
  const labels = raw.labels == null ? [] : raw.labels;
  if (!Array.isArray(labels)) return { error: "The labels of an event must be a list." };
  if (labels.length > limits.labelsPerEvent)
    return { error: `An event can hold at most ${limits.labelsPerEvent} labels.` };
  if (!labels.every((k) => typeof k === "string" && k.includes("#") && k.length <= 120)) {
    return { error: "An event has a label that is not valid." };
  }
  const note = raw.note == null || raw.note === "" ? null : String(raw.note);
  if (note && note.length > limits.noteChars) return { error: `Notes are limited to ${limits.noteChars} characters.` };
  const reason = raw.reason == null || raw.reason === "" ? null : String(raw.reason).trim();
  if (reason && reason.length > limits.reasonChars)
    return { error: `Reasons are limited to ${limits.reasonChars} characters.` };
  if (raw.revisionId != null && (typeof raw.revisionId !== "string" || !EVENT_ID.test(raw.revisionId))) {
    return { error: "An event has no valid revision." };
  }
  if (raw.data != null && !isPlain(raw.data)) return { error: "The data of an event must be an object." };
  let data;
  try {
    data = JSON.parse(JSON.stringify(raw.data ?? {}));
  } catch {
    return { error: "The data of an event cannot be saved." };
  }
  if (JSON.stringify(data).length > limits.dataChars) return { error: "The data of an event is too large to save." };
  return {
    event: {
      id: raw.id,
      type: raw.type,
      jobId: raw.jobId,
      at: new Date(time).toISOString(),
      revisionId: raw.revisionId ?? null,
      labels: [...new Set(labels)].sort(),
      reason,
      note,
      data,
    },
  };
}

/**
 * Cleans a stored or received history. Damaged events are skipped and counted; a repeated id keeps
 * its first copy. Events come back in time order. Returns { version, events, skipped }.
 */
export function normalizeHistory(raw, limits = HISTORY_LIMITS) {
  const seen = new Set();
  const events = [];
  let skipped = 0;
  for (const item of Array.isArray(raw?.events) ? raw.events : []) {
    const cleaned = cleanEvent(item, limits);
    if (cleaned.error) {
      skipped += 1;
      continue;
    }
    if (seen.has(cleaned.event.id)) continue;
    seen.add(cleaned.event.id);
    events.push(cleaned.event);
  }
  events.sort(byTimeThenId);
  return { version: JOB_HISTORY_VERSION, events, skipped };
}

/**
 * The events as they are stored: every event object, in the order written, with a repeated id kept once
 * (its first copy). Damaged events stay in storage, so saving never drops an event this version cannot
 * read; the view skips them instead.
 */
export function storedEvents(raw) {
  const seen = new Set();
  const out = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    if (!isPlain(item)) continue;
    if (typeof item.id === "string") {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
    }
    out.push(item);
  }
  return out;
}

/** A problem with a stored or received history's format version, or null when it can be used. */
export function historyVersionProblem(raw) {
  const v = raw?.version;
  if (v == null) return null;
  if (!Number.isInteger(v) || v < 1) return "The saved job history has an unknown format.";
  if (v > JOB_HISTORY_VERSION)
    return "The saved job history was made by a newer version of Babin. Update Babin before recording more jobs.";
  return null;
}

/**
 * The union of two histories. A repeated id keeps its first copy, so merging again, or in the other
 * order, gives the same events. Received events larger than any valid event are refused and counted.
 */
export function mergeHistories(local, incoming) {
  const received = Array.isArray(incoming?.events) ? incoming.events : [];
  const kept = received.filter((e) => isPlain(e) && JSON.stringify(e).length <= HISTORY_LIMITS.eventChars);
  return {
    version: JOB_HISTORY_VERSION,
    events: storedEvents([...(local?.events ?? []), ...kept]),
    refused: received.length - kept.length,
  };
}

// ----- Folding the events into state -----

function newState() {
  // reserved: reprint job id -> the job whose reprint requested it, from the moment it is requested
  // failures: label key -> { at, revisionId } of the last print that failed for it, until it is sent again
  return {
    revisions: new Map(),
    jobs: new Map(),
    labels: new Map(),
    reserved: new Map(),
    failures: new Map(),
    scans: [],
    rejected: [],
  };
}

function jobFor(state, jobId) {
  let job = state.jobs.get(jobId);
  if (!job) {
    job = { jobId, parentJobId: null, revisionIds: [], reprints: [], notes: [], lastAt: null };
    state.jobs.set(jobId, job);
  }
  return job;
}

function labelFor(state, key) {
  let label = state.labels.get(key);
  if (!label) {
    const { sku, copy } = parseLabelKey(key);
    label = {
      key,
      sku,
      copy,
      status: null,
      submitted: null,
      printedIn: null,
      printedAt: null,
      spoiledReason: null,
    };
    state.labels.set(key, label);
  }
  return label;
}

function jobLabelKeys(state, job) {
  const keys = new Set();
  for (const id of job.revisionIds) for (const key of state.revisions.get(id).labels) keys.add(key);
  return keys;
}

function revisionOf(state, ev) {
  const rev = ev.revisionId ? state.revisions.get(ev.revisionId) : null;
  if (!rev) return { error: "That job revision is not in the history." };
  if (rev.jobId !== ev.jobId) return { error: "That revision belongs to another job." };
  return { rev };
}

// Each handler checks everything first and changes state only once every check has passed. It returns
// an error message when the event cannot be applied, or null when it has been applied.

// A legacy label and a new size-slot label must not silently represent the same physical sticker.
// Historical events retain their existing keys; compare the actual saved template for a legacy copy.
// Repeat permission is local only. The OS receipt contract retains its original reprint workflow.
// Compare the exact saved identity; a different item must never inherit another item's history.
function localRepeatAllowed(state, queue, key, oldKey = key) {
  const old = state.labels.get(oldKey),
    prior = state.revisions.get(old?.printedIn);
  if (!prior || old?.submitted) return false;
  const current = reprintEntriesFor(queue, [key]),
    before = reprintEntriesFor(prior.queue, [oldKey]);
  if (!current.ok || !before.ok) return false;
  const a = current.entries[0]?.item,
    b = before.entries[0]?.item;
  return Boolean(
    a && b && !isOsUnit(a) && !isOsUnit(b) && a.sku === b.sku && (a.id == null || b.id == null || a.id === b.id)
  );
}
// A suffix must not let an ordinary local label inherit or bypass an authoritative asset's history.
function repeatOwnerProblem(state, queue, keys, allowLocalRepeat = false) {
  const active = [...state.labels.values()].filter(
    (label) => GOOD.has(label.status) || label.status === "spoiled" || label.submitted
  );
  const base = (key) => {
    const { sku, copy } = parseLabelKey(key);
    return labelKeyOf(sku, copy);
  };
  const related = new Map();
  for (const old of active) {
    const k = base(old.key);
    const list = related.get(k) || [];
    list.push(old);
    related.set(k, list);
  }
  for (const key of keys) {
    const k = base(key);
    const others = (related.get(k) || []).filter((old) => old.key !== key && (old.key !== k || key !== k));
    if (!others.length) continue;
    const current = reprintEntriesFor(queue, [key]).entries[0];
    for (const old of others) {
      const revision = state.revisions.get(old.submitted?.revisionId ?? old.printedIn);
      const previous = reprintEntriesFor(revision?.queue ?? [], [old.key]).entries[0];
      if (
        allowLocalRepeat &&
        current?.item?.id &&
        previous?.item?.id &&
        !isOsUnit(current.item) &&
        !isOsUnit(previous.item)
      )
        continue;
      if (
        !current?.item?.id ||
        current.item.id !== previous?.item?.id ||
        current.item.sku !== previous.item.sku ||
        isOsUnit(current.item) ||
        isOsUnit(previous.item)
      ) {
        return `${k} has conflicting saved sticker identities. Reconcile the asset before printing.`;
      }
    }
  }
  return null;
}

function sizeAliasProblem(state, queue, keys, allowRepeat = false, warnings = null) {
  const hasNew = keys.some((k) => sizeCopyInfo(parseLabelKey(k).copy));
  const active = [...state.labels.values()].filter((l) => GOOD.has(l.status) || l.status === "spoiled" || l.submitted);
  if (!hasNew && !active.some((l) => sizeCopyInfo(l.copy))) return null;
  const pendingBySku = new Map();
  for (const l of active) {
    const sku = l.sku.toUpperCase();
    const rows = pendingBySku.get(sku) || [];
    rows.push(l);
    pendingBySku.set(sku, rows);
  }
  const cache = new Map();
  const templateOf = (q, k) => {
    if (!q) return null;
    if (!cache.has(q))
      cache.set(
        q,
        new Map(
          expandQueue(q, { maxLabels: Math.max(1, queueLabelCount(q)) }).map((l) => [
            historyKeyOfLabel(l),
            l.templateId,
          ])
        )
      );
    return cache.get(q).get(k) ?? null;
  };
  for (const key of keys) {
    const parsed = parseLabelKey(key),
      newSize = sizeCopyInfo(parsed.copy);
    for (const old of pendingBySku.get(parsed.sku.toUpperCase()) || []) {
      if (old.key === key) continue;
      const oldSize = sizeCopyInfo(old.copy);
      if (!newSize && !oldSize) continue;
      if ((newSize?.ordinal ?? parsed.copy) !== (oldSize?.ordinal ?? old.copy)) continue;
      const revision = state.revisions.get(old.submitted?.revisionId ?? old.printedIn);
      const prior = oldSize?.templateId ?? templateOf(revision?.queue, old.key);
      const current = newSize?.templateId ?? templateOf(queue, key);
      if (!prior || !current || prior === current) {
        if (prior && current && allowRepeat && GOOD.has(old.status) && localRepeatAllowed(state, queue, key, old.key)) {
          warnings?.add(key);
          continue;
        }
        return `${parsed.sku} already has this sticker size in print history. ${old.submitted ? "Confirm the pending printer result first." : "Use the existing history/reprint action."}`;
      }
    }
  }
  return null;
}

/** Informational warning for previously confirmed local stickers. Never changes storage. */
export function repeatPrintWarnings(view, queue, keys) {
  const warnings = new Set();
  if (!view) return [];
  for (const key of keys) {
    if (GOOD.has(view.labels.get(key)?.status) && localRepeatAllowed(view, queue, key)) warnings.add(key);
  }
  sizeAliasProblem(view, queue, keys, true, warnings);
  return [...warnings];
}

function readyRevision(state, ev) {
  const d = ev.data;
  if (state.revisions.has(ev.id)) return "This revision is already recorded.";
  if (typeof d.geometryHash !== "string" || !SHA256.test(d.geometryHash)) return "The revision has no geometry hash.";
  if (!Array.isArray(d.queue) || d.queue.length === 0) return "The revision has no queue to print again from.";
  if (ev.labels.some((key) => /#[0-9]+\.[0-9]+$/.test(key))) {
    const matched = reprintEntriesFor(d.queue, ev.labels);
    if (!matched.ok) return matched.errors[0];
  }
  if (ev.labels.length === 0) return "The revision has no labels.";
  if (d.parentJobId != null && (typeof d.parentJobId !== "string" || !state.jobs.has(d.parentJobId))) {
    return "The job this reprint came from is not in the history.";
  }
  const reservedFor = state.reserved.get(ev.jobId);
  if (!state.jobs.has(ev.jobId) && reservedFor !== undefined && d.parentJobId !== reservedFor) {
    return "This job id is reserved for a reprint of another job.";
  }
  const job = state.jobs.get(ev.jobId);
  const last = job?.revisionIds.length ? state.revisions.get(job.revisionIds[job.revisionIds.length - 1]) : null;
  if (last && last.geometryHash === d.geometryHash) return "This geometry is already the latest revision of the job.";
  for (const key of ev.labels) {
    const label = state.labels.get(key);
    if (label && GOOD.has(label.status) && !(d.allowLocalRepeat === true && localRepeatAllowed(state, d.queue, key)))
      return `${key} is already confirmed printed. Reprint it with a reason instead.`;
  }
  const repeatOwner = repeatOwnerProblem(state, d.queue, ev.labels, d.allowLocalRepeat === true);
  if (repeatOwner) return repeatOwner;
  const alias = sizeAliasProblem(state, d.queue, ev.labels, d.allowLocalRepeat === true);
  if (alias) return alias;
  const target = jobFor(state, ev.jobId);
  const parentJobId = d.parentJobId ?? null;
  if (parentJobId && !target.parentJobId) target.parentJobId = parentJobId;
  state.revisions.set(ev.id, {
    id: ev.id,
    jobId: ev.jobId,
    at: ev.at,
    labels: new Set(ev.labels),
    geometryHash: d.geometryHash,
    paperSize: d.paperSize ?? null,
    orientation: d.orientation ?? null,
    pages: Number(d.pages) || 0,
    cutter: Boolean(d.cutter),
    queue: d.queue,
    parentJobId,
    bundles: [],
  });
  target.revisionIds.push(ev.id);
  target.lastAt = ev.at;
  return null;
}

function noteOn(state, ev) {
  const job = state.jobs.get(ev.jobId);
  if (!job) return "The job is not in the history.";
  if (!ev.note) return "The note is empty.";
  // Typed note records are backward-compatible with the existing version-1 backup format.
  // The selected copy and print instance must still be current when the event is accepted.
  const scan = ev.data.scan;
  if (scan !== undefined) {
    if (
      !isPlain(scan) ||
      scan.version !== 1 ||
      typeof scan.ok !== "boolean" ||
      typeof scan.key !== "string" ||
      ev.labels.length !== 1 ||
      ev.labels[0] !== scan.key ||
      (scan.reason != null && (typeof scan.reason !== "string" || scan.reason.length > HISTORY_LIMITS.reasonChars))
    )
      return "Invalid scan record.";
    const label = state.labels.get(scan.key);
    if (
      !label ||
      !GOOD.has(label.status) ||
      label.printedIn !== ev.revisionId ||
      label.printedAt !== scan.printedAt ||
      state.revisions.get(label.printedIn)?.jobId !== ev.jobId
    )
      return "The selected physical sticker is no longer current.";
    if (scan.ok && scan.observed !== label.sku) return "Scanned code must exactly match the selected asset tag.";
    if (!scan.ok && (!scan.reason?.trim() || scan.observed != null))
      return "A failed scan needs a reason and no claimed scan value.";
    state.scans.push({
      key: label.key,
      sku: label.sku,
      at: ev.at,
      ok: scan.ok,
      reason: scan.reason ?? null,
      printedAt: label.printedAt,
      revisionId: label.printedIn,
    });
  }
  job.notes.push({ at: ev.at, text: ev.note });
  job.lastAt = ev.at;
  return null;
}

function exportBundle(state, ev) {
  const found = revisionOf(state, ev);
  if (found.error) return found.error;
  const b = ev.data.bundle;
  if (!isPlain(b) || typeof b.name !== "string" || !b.name || b.name.length > 200)
    return "The bundle record has no valid name.";
  if (typeof b.sha256 !== "string" || !SHA256.test(b.sha256)) return "The bundle record has no valid checksum.";
  if (!Number.isInteger(b.bytes) || b.bytes < 0) return "The bundle record has no valid size.";
  found.rev.bundles.push({ name: b.name, sha256: b.sha256, bytes: b.bytes, at: ev.at });
  jobFor(state, ev.jobId).lastAt = ev.at;
  return null;
}

function submitLabels(state, ev) {
  const found = revisionOf(state, ev);
  if (found.error) return found.error;
  const { rev } = found;
  if (ev.labels.length === 0) return "No labels were sent to the printer.";
  for (const key of ev.labels) {
    if (!rev.labels.has(key)) return `${key} is not one of the labels of this revision.`;
    const label = state.labels.get(key);
    if (
      label &&
      GOOD.has(label.status) &&
      !(ev.data.allowLocalRepeat === true && localRepeatAllowed(state, rev.queue, key))
    )
      return `${key} is already confirmed printed.`;
    if (label?.submitted && label.submitted.revisionId !== rev.id)
      return `${key} is waiting for the result of another print.`;
  }
  const repeatOwner = repeatOwnerProblem(state, rev.queue, ev.labels, ev.data.allowLocalRepeat === true);
  if (repeatOwner) return repeatOwner;
  const alias = sizeAliasProblem(state, rev.queue, ev.labels, ev.data.allowLocalRepeat === true);
  if (alias) return alias;
  for (const key of ev.labels) {
    const label = labelFor(state, key);
    label.submitted = {
      jobId: ev.jobId,
      revisionId: rev.id,
      at: ev.at,
      ...(ev.data.allowLocalRepeat === true && GOOD.has(label.status) ? { localRepeat: true } : {}),
    };
    state.failures.delete(key);
  }
  jobFor(state, ev.jobId).lastAt = ev.at;
  return null;
}

// A cancelled or failed print leaves the labels as they were: nothing is counted as printed. A failed
// print is also remembered in state.failures, so the dashboard can show the labels waiting to go again.
function clearSubmitted(state, ev) {
  const found = revisionOf(state, ev);
  if (found.error) return found.error;
  const { rev } = found;
  const keys = ev.labels.length
    ? ev.labels
    : [...state.labels.values()].filter((l) => l.submitted?.revisionId === rev.id).map((l) => l.key);
  if (keys.length === 0) return "Nothing was waiting for a print result.";
  for (const key of keys) {
    const label = state.labels.get(key);
    if (!label?.submitted || label.submitted.revisionId !== rev.id)
      return `${key} was not sent to the printer for this revision.`;
  }
  for (const key of keys) {
    state.labels.get(key).submitted = null;
    if (ev.type === "print_failed") state.failures.set(key, { at: ev.at, revisionId: rev.id });
  }
  jobFor(state, ev.jobId).lastAt = ev.at;
  return null;
}

function confirmPrinted(state, ev) {
  const found = revisionOf(state, ev);
  if (found.error) return found.error;
  const { rev } = found;
  if (ev.labels.length === 0) return "No labels were confirmed.";
  for (const key of ev.labels) {
    if (!rev.labels.has(key)) return `${key} is not one of the labels of this revision.`;
    const label = state.labels.get(key);
    if (!label?.submitted || label.submitted.revisionId !== rev.id) {
      return `${key} was not in the last print sent for this revision, so it cannot be confirmed as printed.`;
    }
    if (GOOD.has(label.status) && label.submitted.localRepeat !== true)
      return `${key} is already confirmed printed. Reprint it with a reason instead.`;
  }
  for (const key of ev.labels) {
    Object.assign(labelFor(state, key), {
      status: "printed",
      submitted: null,
      printedIn: rev.id,
      printedAt: ev.at,
      spoiledReason: null,
    });
  }
  jobFor(state, ev.jobId).lastAt = ev.at;
  return null;
}

function advance(state, ev, { from, to, needCutter = false }) {
  const found = revisionOf(state, ev);
  if (found.error) return found.error;
  const { rev } = found;
  if (needCutter && !rev.cutter) return "This revision has no cut.";
  if (ev.labels.length === 0) return "No labels were chosen.";
  for (const key of ev.labels) {
    if (!rev.labels.has(key)) return `${key} is not one of the labels of this revision.`;
    const label = state.labels.get(key);
    if (!label || !from.includes(label.status))
      return `${key} is not ready for this step (${label?.status ?? "not printed"}).`;
    if (label.printedIn !== rev.id) return `${key} was printed on another revision.`;
  }
  for (const key of ev.labels) state.labels.get(key).status = to;
  jobFor(state, ev.jobId).lastAt = ev.at;
  return null;
}

function requestReprint(state, ev) {
  const job = state.jobs.get(ev.jobId);
  if (!job) return "The job is not in the history.";
  const reprintJobId = ev.data.reprintJobId;
  if (typeof reprintJobId !== "string" || !JOB_ID.test(reprintJobId)) return "A reprint needs a job id.";
  if (state.jobs.has(reprintJobId) || state.reserved.has(reprintJobId)) return "That reprint job id is already used.";
  if (!ev.reason) return "A reprint needs a reason.";
  if (ev.labels.length === 0) return "No labels were chosen to reprint.";
  const keys = jobLabelKeys(state, job);
  for (const key of ev.labels) {
    if (!keys.has(key)) return `${key} is not a label of job ${ev.jobId}.`;
    const label = state.labels.get(key);
    if (!label || !GOOD.has(label.status)) return `${key} is not confirmed printed, so it cannot be reprinted.`;
  }
  for (const key of ev.labels) {
    Object.assign(labelFor(state, key), {
      status: "spoiled",
      submitted: null,
      spoiledReason: ev.reason,
    });
  }
  state.reserved.set(reprintJobId, ev.jobId);
  job.reprints.push({ reprintJobId, labels: [...ev.labels], reason: ev.reason, at: ev.at });
  job.lastAt = ev.at;
  return null;
}

function applyEvent(state, ev) {
  switch (ev.type) {
    case "revision_ready":
      return readyRevision(state, ev);
    case "note":
      return noteOn(state, ev);
    case "bundle_exported":
      return exportBundle(state, ev);
    case "print_submitted":
      return submitLabels(state, ev);
    case "print_cancelled":
    case "print_failed":
      return clearSubmitted(state, ev);
    case "printed":
      return confirmPrinted(state, ev);
    case "cut_confirmed":
      return advance(state, ev, { from: ["printed"], to: "cut", needCutter: true });
    case "verified":
      return advance(state, ev, { from: ["printed", "cut"], to: "verified" });
    case "applied":
      return advance(state, ev, { from: ["printed", "cut", "verified"], to: "applied" });
    case "reprint_requested":
      return requestReprint(state, ev);
    default:
      return `Unknown event type ${ev.type}.`;
  }
}

function deriveState(events) {
  const state = newState();
  for (const ev of normalizeHistory({ events }).events) {
    const problem = applyEvent(state, ev);
    if (problem) state.rejected.push({ id: ev.id, type: ev.type, jobId: ev.jobId, at: ev.at, problem });
  }
  return state;
}

function viewOf(state) {
  const jobs = [];
  for (const job of state.jobs.values()) {
    const revisions = job.revisionIds.map((id) => state.revisions.get(id));
    const latest = revisions[revisions.length - 1] ?? null;
    // A job's labels are those of its latest revision, plus any earlier label that is already a sticker
    // in hand (printed or spoiled). A label an earlier revision planned but never printed is not counted.
    const physical = [...jobLabelKeys(state, job)].filter((k) => {
      const s = state.labels.get(k)?.status;
      return GOOD.has(s) || s === "spoiled";
    });
    const keys = [...new Set([...(latest ? latest.labels : []), ...physical])].sort();
    const counts = {
      labels: keys.length,
      good: 0,
      cut: 0,
      verified: 0,
      applied: 0,
      spoiled: 0,
      submitted: 0,
      pending: 0,
    };
    for (const key of keys) {
      const label = state.labels.get(key);
      const status = label?.status ?? null;
      if (GOOD.has(status)) counts.good += 1;
      if (status === "cut" || status === "verified" || status === "applied") counts.cut += 1;
      if (status === "verified" || status === "applied") counts.verified += 1;
      if (status === "applied") counts.applied += 1;
      if (status === "spoiled") counts.spoiled += 1;
      if (label?.submitted?.jobId === job.jobId) counts.submitted += 1;
      else if (!status) counts.pending += 1;
    }
    const all = keys.length > 0;
    let stage = "draft";
    if (latest) {
      stage = latest.bundles.length ? "exported" : "ready";
      if (counts.good > 0 && counts.good < counts.labels) stage = "partly printed";
      if (counts.submitted > 0) stage = "print submitted";
      if (counts.spoiled > 0) stage = "needs reprint";
      if (all && counts.good === counts.labels) stage = "printed";
      if (all && latest.cutter && counts.cut === counts.labels) stage = "cut";
      if (all && counts.verified === counts.labels) stage = "verified";
      if (all && counts.applied === counts.labels) stage = "applied";
    }
    jobs.push({
      jobId: job.jobId,
      parentJobId: job.parentJobId,
      stage,
      counts,
      labelKeys: keys,
      reprints: job.reprints.slice(),
      notes: job.notes.slice(),
      revisions: revisions.map((r, i) => ({
        id: r.id,
        number: i + 1,
        at: r.at,
        paperSize: r.paperSize,
        pages: r.pages,
        cutter: r.cutter,
        bundles: r.bundles.slice(),
      })),
      latestRevisionId: latest?.id ?? null,
      latestGeometryHash: latest?.geometryHash ?? null,
      latestPaperSize: latest?.paperSize ?? null,
      // A sheet printed before orientations existed was portrait; a roll is never turned.
      latestOrientation: latest?.paperSize && latest.paperSize !== "Roll" ? (latest.orientation ?? "portrait") : null,
      latestCutter: Boolean(latest?.cutter),
      latestQueue: latest?.queue ?? null,
      lastAt: job.lastAt,
    });
  }
  jobs.sort((a, b) => ((b.lastAt ?? "") < (a.lastAt ?? "") ? -1 : (b.lastAt ?? "") > (a.lastAt ?? "") ? 1 : 0));
  const labels = [...state.labels.values()];
  return {
    jobs,
    labels: state.labels,
    revisions: state.revisions,
    failures: state.failures,
    scans: state.scans.slice(),
    totals: {
      jobs: jobs.length,
      goodLabels: labels.filter((l) => GOOD.has(l.status)).length,
      spoiledLabels: labels.filter((l) => l.status === "spoiled").length,
      awaitingResult: labels.filter((l) => l.submitted).length,
    },
    rejected: state.rejected.slice(-50),
  };
}

/** The state of every job and label, folded from the events. Counts come only from here. */
export function deriveHistory(events = []) {
  return { ...viewOf(deriveState(events)), legacyRepeatBases: legacyRepeatBases(events) };
}

/** Receipt handoff uses only events the existing ledger actually accepts.
 * Unlike the UI's truncated rejection list, this fold evaluates every event.
 */
export function acceptedHistoryEvents(events = []) {
  const state = newState();
  const accepted = [];
  for (const ev of normalizeHistory({ events }).events) {
    // Legacy cancel/failure events may omit the labels: the reducer resolves them
    // from the pending revision. Preserve that accepted scope in the receipt projection.
    const labels =
      (ev.type === "print_failed" || ev.type === "print_cancelled") && ev.labels.length === 0
        ? [...state.labels.values()].filter((l) => l.submitted?.revisionId === ev.revisionId).map((l) => l.key)
        : ev.labels;
    if (!applyEvent(state, ev)) accepted.push({ ...ev, labels });
  }
  return accepted;
}

/**
 * Each label's steps on its current sticker, from the events the history accepts. A refused event leaves
 * no step, and a new print starts the steps again. Returns Map(key -> { printed, cut, verified, applied }),
 * each a time as an ISO string or null.
 */
export function deriveLabelSteps(events = []) {
  const state = newState();
  const steps = new Map();
  for (const ev of normalizeHistory({ events }).events) {
    if (applyEvent(state, ev)) continue;
    if (ev.type === "printed") {
      for (const key of ev.labels) steps.set(key, { printed: ev.at, cut: null, verified: null, applied: null });
    }
    const field = { cut_confirmed: "cut", verified: "verified", applied: "applied" }[ev.type];
    if (field) {
      for (const key of ev.labels) {
        if (steps.has(key)) steps.get(key)[field] = ev.at;
      }
    }
  }
  return steps;
}

/**
 * Adds one event after checking it against the history. A draft may carry its own id (so a revision
 * can be named before it is saved); an id already present makes the append a no-op with duplicate: true.
 * Returns { ok, duplicate, events, event, errors }.
 */
export function appendHistoryEvent(
  events = [],
  draft = {},
  { now = new Date(), makeId = newHistoryId, limits = HISTORY_LIMITS } = {}
) {
  const stored = storedEvents(events);
  if (draft.id && stored.some((e) => e.id === draft.id))
    return { ok: true, duplicate: true, events: stored, event: null, errors: [] };
  if (stored.length >= limits.events)
    return fail(["The job history is full. Export a backup, then start a new history."]);
  // The new event is stamped after every event already stored, so events written on this device keep their
  // order even if the clock has gone back.
  const current = normalizeHistory({ events: stored }, limits).events;
  const last = current.length ? Date.parse(current[current.length - 1].at) : Number.NEGATIVE_INFINITY;
  const at = draft.at || new Date(Math.max(now.getTime(), last + 1)).toISOString();
  const cleaned = cleanEvent({ ...draft, id: draft.id || makeId(), at }, limits);
  if (cleaned.error) return fail([cleaned.error]);
  // Keep existing events readable. Prevent only new actions that would guess an old occurrence mapping.
  if (!["print_cancelled", "print_failed"].includes(cleaned.event.type)) {
    const problem = legacyRepeatProblem(legacyRepeatBases(current), cleaned.event.labels);
    if (problem) return fail([problem]);
  }
  // Refused unless the history, with this event added in order, accepts it.
  const refused = deriveState([...stored, cleaned.event]).rejected.find((r) => r.id === cleaned.event.id);
  if (refused) return fail([refused.problem]);
  return {
    ok: true,
    duplicate: false,
    events: [...stored, cleaned.event],
    event: cleaned.event,
    errors: [],
  };
}

/**
 * Adds several events in order, all or nothing: if one is refused, none of them is kept. Returns
 * { ok, events, ids, errors }, where ids are the ids of the events that were added.
 */
export function appendHistoryEvents(events = [], drafts = [], options = {}) {
  let stored = storedEvents(events);
  const ids = [];
  for (const draft of drafts) {
    const r = appendHistoryEvent(stored, draft, options);
    if (!r.ok) return { ok: false, events: null, ids: [], errors: r.errors };
    if (!r.duplicate) {
      stored = r.events;
      ids.push(r.event.id);
    }
  }
  return { ok: true, events: stored, ids, errors: [] };
}

/**
 * The revision a job's print or export belongs to. When the geometry is the same as the job's latest
 * revision, that revision is reused (repeat: true); otherwise the next revision number is given.
 */
export function nextRevision(view, jobId, geometryHash) {
  const job = view.jobs.find((j) => j.jobId === jobId);
  if (job?.latestRevisionId && job.latestGeometryHash === geometryHash) {
    return { repeat: true, revisionId: job.latestRevisionId, number: job.revisions.length };
  }
  return { repeat: false, revisionId: null, number: (job?.revisions.length ?? 0) + 1 };
}

/**
 * The draft that freezes a planned job as a revision: its labels, its queue snapshot and the geometry
 * hash. A reprint passes the parent job's id. Returns { ok, errors, draft }.
 */
export function revisionDraft({
  plan,
  geometryHash,
  queue,
  cutter = false,
  settingsHash = null,
  parentJobId = null,
  profiles = null, // the printer, cutter and stock profiles as printed: { id, name, version } each
  extra = null, // more fields for the revision's data, such as the job bundle's geometry hash
  id = newHistoryId(),
}) {
  if (plan?.previewOnly)
    return {
      ok: false,
      errors: ["Preview-only geometry cannot create a production revision."],
      draft: null,
    };
  const keys = labelKeysOfPlan(plan);
  if (!keys.ok) return { ok: false, errors: keys.errors, draft: null };
  const list = Array.isArray(queue) ? queue : [];
  return {
    ok: true,
    errors: [],
    draft: {
      id,
      type: "revision_ready",
      jobId: plan.jobId,
      labels: keys.keys,
      data: {
        geometryHash,
        ...(extra ?? {}),
        repeatIdentityVersion: 1,
        paperSize: plan.paperSize,
        orientation: plan.orientation ?? null,
        pages: plan.pages.length,
        labelCount: keys.keys.length,
        cutter: Boolean(cutter),
        settingsHash,
        profiles: { media: plan.stock?.profile ?? null, ...(profiles ?? {}) },
        queue: list.map(snapshotEntry),
        ...(parentJobId ? { parentJobId } : {}),
      },
    },
  };
}

/**
 * Queue lines that print exactly the chosen labels again. Each keeps its template, options and
 * sequence, and the copy offset and numbering of the original label, so its SKU and copy number
 * do not change. Returns { ok, entries, errors }.
 */
export function reprintEntriesFor(queue = [], keys = []) {
  const validation = repeatIdentityMap(queue);
  if (validation.errors.length) return { ok: false, entries: [], errors: validation.errors };
  const all = expandQueue(queue, { maxLabels: Math.max(1, queueLabelCount(queue)) });
  const byKey = new Map(all.map((label) => [historyKeyOfLabel(label), label]));
  const entries = [];
  const missing = [];
  for (const key of keys) {
    const label = byKey.get(key);
    if (!label) {
      missing.push(key);
      continue;
    }
    entries.push({
      ...queue[label.entryIndex],
      qty: 1,
      copyOffset: label.copyIndex,
      numberedOverride: label.numbered,
      ...(label.historyOccurrence > 1 ? { historyOccurrence: label.historyOccurrence } : {}),
    });
  }
  if (missing.length)
    return {
      ok: false,
      entries: [],
      errors: [`These labels are not in the saved queue: ${missing.join(", ")}.`],
    };
  return { ok: true, entries, errors: [] };
}

/** The job ID for a reprint of a job: the parent's ID with -R1, -R2 and so on, unused in the history. */
export function nextReprintJobId(events, parentJobId) {
  if (typeof parentJobId !== "string" || !JOB_ID.test(parentJobId)) return null;
  const used = new Set();
  for (const e of storedEvents(events)) {
    if (typeof e.jobId === "string") used.add(e.jobId);
    if (e.type === "reprint_requested" && typeof e.data?.reprintJobId === "string") used.add(e.data.reprintJobId);
  }
  for (let n = 1; n < 1000; n++) {
    const id = `${parentJobId}-R${n}`;
    if (id.length > 64) return null;
    if (!used.has(id)) return id;
  }
  return null;
}

/**
 * The labels of a job that a confirmation step can take now, as sorted keys. "cut_confirmed" takes printed
 * labels of the job's latest revision, when that revision has a cutter; "verified" takes printed or cut
 * labels; "applied" takes printed, cut or verified labels.
 */
export function labelsForStep(view, jobId, step) {
  const job = view.jobs.find((j) => j.jobId === jobId);
  const eligible = {
    cut_confirmed: ["printed"],
    verified: ["printed", "cut"],
    applied: ["printed", "cut", "verified"],
  }[step];
  if (!job || !eligible) return [];
  if (step === "cut_confirmed" && !job.latestCutter) return [];
  return job.labelKeys.filter((key) => {
    const label = view.labels.get(key);
    if (!label || !eligible.includes(label.status)) return false;
    return step !== "cut_confirmed" || label.printedIn === job.latestRevisionId;
  });
}

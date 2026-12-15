import { sizeCopyInfo } from "./multiSizeQueue.js";
import { TEMPLATES } from "../config/tokens.js";
import { isOsUnit } from "./osUnitImport.js";
// ST-11: the history events for each step a person takes on a job. Each builder reads a history view and returns
// the events to add, or the errors that stop them. The history refuses any event that does not fit, so a builder
// only says what is meant. Screens pass these builders to recordAll, which reads the saved history again inside the
// same write, so a builder always works from the history as it is saved.
import { sha256Hex } from "./jobBundle.js";
import {
  JOB_HISTORY_VERSION,
  appendHistoryEvents,
  deriveHistory,
  historyVersionProblem,
  historyKeyOfLabel,
  labelsForStep,
  legacyRepeatProblem,
  newHistoryId,
  nextReprintJobId,
  nextRevision,
  parseLabelKey,
  reprintEntriesFor,
  revisionDraft,
  repeatPrintWarnings,
  snapshotEntry,
  storedEvents,
} from "./jobHistory.js";

export const HISTORY_READ_FAILED = "The job history could not be read, so nothing is recorded until it can be.";
const UNKNOWN_FORMAT = "The saved job history has an unknown format.";
const PRINTED = new Set(["printed", "cut", "verified", "applied"]);
const EMPTY_STEP = {
  cut_confirmed: "No printed label of this job is waiting for its cut to be confirmed.",
  verified: "No printed or cut label of this job is waiting to be verified.",
  applied: "No label of this job is waiting to be applied.",
};

const isPlain = (v) => v != null && typeof v === "object" && !Array.isArray(v);
const fail = (errors) => ({ ok: false, ids: [], errors, result: null, events: null });
const noJob = () => ({ errors: ["That job is not in the history."] });
const findJob = (view, jobId) => view.jobs.find((j) => j.jobId === jobId) ?? null;

/** A label as people read it: its SKU and copy number. */
export function labelText(key) {
  const { sku, copy } = parseLabelKey(key);
  const size = sizeCopyInfo(copy);
  return size ? `${sku}, ${TEMPLATES[size.templateId].size}, copy ${size.ordinal}` : `${sku}, copy ${copy}`;
}

/** A paper format as people read it. */
export function paperText(paperSize) {
  return (
    { A4: "A4 sheet", A3: "A3 sheet", Letter: "US Letter sheet", Roll: "thermal roll" }[paperSize] ??
    String(paperSize ?? "")
  );
}

// Keys grouped by a value (a revision id), each group's keys sorted.
function groupBy(keys, valueOf) {
  const groups = new Map();
  for (const key of keys) {
    const id = valueOf(key);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(key);
  }
  return [...groups].map(([revisionId, labels]) => ({ revisionId, labels: labels.sort() }));
}

/**
 * The labels of a job that are ready for a step (cut_confirmed, verified or applied), as one draft per revision the
 * labels were printed on. Returns { drafts } or { errors }.
 */
export function stepDrafts(view, jobId, step) {
  const job = findJob(view, jobId);
  if (!job) return noJob();
  if (step === "cut_confirmed" && !job.latestCutter) return { errors: ["This job has no cut to confirm."] };
  const keys = labelsForStep(view, jobId, step);
  if (keys.length === 0) return { errors: [EMPTY_STEP[step] ?? "No label is ready for this step."] };
  return {
    drafts: groupBy(keys, (k) => view.labels.get(k).printedIn).map(({ revisionId, labels }) => ({
      type: step,
      jobId,
      revisionId,
      labels,
    })),
  };
}

/** The prints sent to the printer that no result has been recorded for, by job and revision. */
export function awaitingGroups(view) {
  const groups = new Map();
  for (const label of view.labels.values()) {
    if (!label.submitted) continue;
    const { jobId, revisionId, at } = label.submitted;
    const id = `${jobId}|${revisionId}`;
    if (!groups.has(id)) groups.set(id, { jobId, revisionId, at, labels: [] });
    groups.get(id).labels.push(label.key);
  }
  return [...groups.values()].map((g) => ({ ...g, labels: g.labels.sort() }));
}

/**
 * What the operator found for the prints sent to the printer: "printed", "print_failed" or "print_cancelled".
 * With keys, only those labels are decided and the rest keep waiting. Returns { drafts } or { errors }.
 */
export function resultDrafts(view, outcome, keys = null) {
  let groups = awaitingGroups(view);
  if (keys) {
    const chosen = new Set(keys);
    groups = groups
      .map((g) => ({ ...g, labels: g.labels.filter((k) => chosen.has(k)) }))
      .filter((g) => g.labels.length > 0);
  }
  if (groups.length === 0) {
    return {
      errors: [keys && keys.length === 0 ? "Choose the labels first." : "No print is waiting for a result."],
    };
  }
  return {
    drafts: groups.map((g) => ({
      type: outcome,
      jobId: g.jobId,
      revisionId: g.revisionId,
      labels: g.labels,
    })),
  };
}

/** The end of a print that was sent and then cancelled or failed, for the labels that were sent. */
export function printEndDrafts(jobId, revisionId, labels, outcome) {
  return { drafts: [{ type: outcome, jobId, revisionId, labels: [...labels] }] };
}

// The hash that tells one print from the next: the geometry, the settings, the profiles and the queue as printed.
// A change to any of them (a theme, a name, a calibration) is a new print, even when the geometry is the same.
function printKeyOf({ geometryHash, settingsHash, profiles, queue }) {
  return sha256Hex(
    JSON.stringify({
      geometry: geometryHash,
      settings: settingsHash ?? null,
      profiles: profiles ?? null,
      queue: (queue ?? []).map((entry) => snapshotEntry(entry)),
    })
  );
}

/**
 * The events that record a planned job as a revision. A job whose latest revision is the same print needs none: that
 * revision is used. Returns { drafts, revisionId, number } or { errors }.
 */
export function revisionDrafts(view, ctx) {
  const {
    plan,
    geometryHash,
    settingsHash = null,
    queue = [],
    cutter = false,
    parentJobId = null,
    profiles = null,
  } = ctx;
  if (!plan?.ok || plan.previewOnly || !geometryHash)
    return {
      errors: [
        "The job has problems to fix before it can be recorded. Preview-only geometry cannot create a production revision.",
      ],
    };
  const printKey = printKeyOf({ geometryHash, settingsHash, profiles, queue });
  const next = nextRevision(view, plan.jobId, printKey);
  if (next.repeat) return { drafts: [], revisionId: next.revisionId, number: next.number };
  const revisionId = newHistoryId();
  const made = revisionDraft({
    plan,
    geometryHash: printKey,
    queue,
    cutter,
    settingsHash,
    parentJobId,
    profiles,
    extra: {
      bundleGeometryHash: geometryHash,
      ...(ctx.allowLocalRepeat === true ? { allowLocalRepeat: true } : {}),
    },
    id: revisionId,
  });
  if (!made.ok) return { errors: made.errors };
  return { drafts: [made.draft], revisionId, number: next.number };
}

function separateLocalHistoryConflicts(view, ctx) {
  const unchanged = { ctx, warnings: [] };
  if (ctx.allowLocalRepeat !== true || !ctx.keys?.length || !ctx.plan?.ok) return unchanged;
  const reserved = new Set([...view.labels.keys(), ...ctx.keys]);
  const changed = new Map();
  for (const key of ctx.keys) {
    const old = view.labels.get(key);
    if (!old || old.submitted || !PRINTED.has(old.status)) continue;
    const prior = view.revisions.get(old.printedIn);
    const current = reprintEntriesFor(ctx.queue, [key]);
    const previous = reprintEntriesFor(prior?.queue, [key]);
    if (!current.ok || !previous.ok) continue;
    const a = current.entries[0]?.item;
    const b = previous.entries[0]?.item;
    if (!a?.id || !b?.id || isOsUnit(a) || isOsUnit(b) || a.id === b.id) continue;
    const { sku, copy } = parseLabelKey(key);
    const base = `${sku}#${copy}`;
    let occurrence = 2;
    while (reserved.has(`${base}.${occurrence}`)) occurrence++;
    const next = `${base}.${occurrence}`;
    if (occurrence > 10000 || next.length > 120) return { errors: ["Print occurrence limit reached."] };
    reserved.add(next);
    changed.set(key, { next, occurrence });
  }
  if (!changed.size) return unchanged;
  const selected = reprintEntriesFor(ctx.queue, ctx.keys);
  if (!selected.ok) return { errors: selected.errors };
  const queue = selected.entries.map((entry, i) => {
    const change = changed.get(ctx.keys[i]);
    return change ? { ...entry, historyOccurrence: change.occurrence } : entry;
  });
  const pages = ctx.plan.pages.map((page) => ({
    ...page,
    items: page.items.map((placement) => {
      const change = changed.get(historyKeyOfLabel(placement.entry));
      return change
        ? { ...placement, entry: { ...placement.entry, historyOccurrence: change.occurrence } }
        : placement;
    }),
  }));
  const keys = ctx.keys.map((key) => changed.get(key)?.next ?? key);
  return { ctx: { ...ctx, queue, keys, plan: { ...ctx.plan, pages } }, warnings: [...changed.keys()] };
}

/**
 * The events for sending a plan's labels to the printer: the revision (when it is new) and the submission, in one
 * step, so a print never exists without the revision it belongs to. ctx.keys are the labels of the plan.
 * Returns { drafts, result: { revisionId, number } } or { errors }.
 */
export function printDrafts(view, ctx) {
  // An existing local label belonging to a different item must not be overwritten.
  // Allocate a fresh history-only occurrence; the printed SKU and artwork are unchanged.
  const prepared = separateLocalHistoryConflicts(view, ctx);
  if (prepared.errors) return prepared;
  ctx = prepared.ctx;
  const rev = revisionDrafts(view, ctx);
  if (rev.errors) return rev;
  const keys = ctx.keys ?? [];
  if (keys.length === 0) return { errors: ["There are no labels to print."] };
  if (keys.some((k) => view.labels.get(k)?.submitted))
    return {
      errors: [
        "One or more labels are waiting for the printer result. Confirm printed or Did not print before retrying.",
      ],
    };
  return {
    drafts: [
      ...rev.drafts,
      {
        type: "print_submitted",
        jobId: ctx.plan.jobId,
        revisionId: rev.revisionId,
        labels: keys,
        ...(ctx.allowLocalRepeat === true ? { data: { allowLocalRepeat: true } } : {}),
      },
    ],
    result: { revisionId: rev.revisionId, number: rev.number, keys, occurrenceWarnings: prepared.warnings },
  };
}

/** Read-only print readiness: simulate the same append-only events without persisting anything. */
export function printReadiness(events, view, ctx) {
  if (!ctx) return { ok: false, error: "This job cannot be recorded yet." };
  const problem = legacyRepeatProblem(view.legacyRepeatBases, ctx.keys);
  if (problem) return { ok: false, error: problem };
  try {
    const draft = printDrafts(view, ctx);
    if (draft.errors) return { ok: false, error: draft.errors[0] };
    const checked = appendHistoryEvents(events, draft.drafts);
    return checked.ok
      ? {
          ok: true,
          error: null,
          warnings:
            ctx.allowLocalRepeat === true
              ? [...new Set([...repeatPrintWarnings(view, ctx.queue, ctx.keys), ...draft.result.occurrenceWarnings])]
              : [],
        }
      : { ok: false, error: checked.errors[0] };
  } catch (error) {
    return { ok: false, error: error?.message || "The print history could not be checked." };
  }
}

/** The revision for a job bundle export. The export itself is recorded once its zip has been saved (bundleDrafts). */
export function exportDrafts(view, ctx) {
  const rev = revisionDrafts(view, ctx);
  if (rev.errors) return rev;
  return { drafts: rev.drafts, result: { revisionId: rev.revisionId, number: rev.number } };
}

/** The record of a saved job bundle: its file name, its SHA-256 and its size in bytes. */
export function bundleDrafts(jobId, revisionId, { name, sha256, bytes }) {
  return {
    drafts: [{ type: "bundle_exported", jobId, revisionId, data: { bundle: { name, sha256, bytes } } }],
  };
}

/**
 * The queue lines that print the given labels again, taken from the saved snapshot of the revision each label was
 * printed on, so each keeps its SKU and copy number. Returns { ok, entries, errors }.
 */
export function snapshotEntriesFor(view, keys) {
  const problem = legacyRepeatProblem(view.legacyRepeatBases, keys);
  if (problem) return { ok: false, entries: [], errors: [problem] };
  const entries = [];
  const errors = [];
  for (const { revisionId, labels } of groupBy(keys, (k) => view.labels.get(k)?.printedIn ?? null)) {
    const rev = revisionId ? view.revisions.get(revisionId) : null;
    if (!rev) {
      errors.push(`${labels.map(labelText).join("; ")}: there is no saved queue to print from.`);
      continue;
    }
    const picked = reprintEntriesFor(rev.queue, labels);
    if (picked.ok) entries.push(...picked.entries);
    else errors.push(...picked.errors);
  }
  return errors.length ? { ok: false, entries: [], errors } : { ok: true, entries, errors: [] };
}

function reprintInfo(job, reprintJobId, keys, queue, reason) {
  return {
    reprintJobId,
    parentJobId: job.jobId,
    keys,
    queue,
    reason,
    paperSize: job.latestPaperSize,
    cutter: Boolean(job.latestCutter),
  };
}

/**
 * Spoils printed labels of a job for a reason, and reserves a job id for their reprint. The caller prints the
 * reprint from result.queue. Returns { drafts, result } or { errors }.
 */
export function reprintRequest(view, events, jobId, keys, reason) {
  const job = findJob(view, jobId);
  if (!job) return noJob();
  const why = String(reason ?? "").trim();
  if (!why) return { errors: ["Write the reason for the reprint first."] };
  if (!Array.isArray(keys) || keys.length === 0) return { errors: ["Choose at least one printed label to reprint."] };
  const notPrinted = keys.filter((k) => !PRINTED.has(view.labels.get(k)?.status));
  if (notPrinted.length) {
    return {
      errors: notPrinted.map((k) => `${labelText(k)} is not confirmed printed, so it cannot be reprinted.`),
    };
  }
  const picked = snapshotEntriesFor(view, keys);
  if (!picked.ok) return { errors: picked.errors };
  const reprintJobId = nextReprintJobId(events, jobId);
  if (!reprintJobId) return { errors: ["No reprint job id is free for this job."] };
  const sorted = [...keys].sort();
  return {
    drafts: [{ type: "reprint_requested", jobId, labels: sorted, reason: why, data: { reprintJobId } }],
    result: reprintInfo(job, reprintJobId, sorted, picked.entries, why),
  };
}

/**
 * The spoiled labels of a job, for printing again without a new request, under a free reprint job id.
 * Returns { drafts: [], result } or { errors }.
 */
export function spoiledReprint(view, events, jobId) {
  const job = findJob(view, jobId);
  if (!job) return noJob();
  const keys = job.labelKeys.filter((k) => view.labels.get(k)?.status === "spoiled");
  if (keys.length === 0) return { errors: ["No label of this job is spoiled."] };
  const picked = snapshotEntriesFor(view, keys);
  if (!picked.ok) return { errors: picked.errors };
  const reprintJobId = nextReprintJobId(events, jobId);
  if (!reprintJobId) return { errors: ["No reprint job id is free for this job."] };
  const reasons = [...new Set(keys.map((k) => view.labels.get(k)?.spoiledReason).filter(Boolean))];
  return {
    drafts: [],
    result: reprintInfo(job, reprintJobId, keys, picked.entries, reasons.join("; ") || "Reprint"),
  };
}

/** A note on a job. Returns { drafts } or { errors }. */
export function noteDrafts(view, jobId, text) {
  if (!findJob(view, jobId)) return noJob();
  const note = String(text ?? "").trim();
  if (!note) return { errors: ["Write the note first."] };
  return { drafts: [{ type: "note", jobId, note }] };
}

/** A reason the saved history cannot be used (an unknown format, or a newer version), or null. */
export function savedHistoryProblem(value) {
  if (value != null && !isPlain(value)) return UNKNOWN_FORMAT;
  if (value?.events != null && !Array.isArray(value.events)) return UNKNOWN_FORMAT;
  return historyVersionProblem(value);
}

/**
 * Records drafts in the saved history, in one write. The history is read first, and nothing is written over a history
 * that cannot be read or that is from a newer version. makeDrafts(view, events) returns { drafts, result } or
 * { errors }. Resolves to { ok, ids, errors, result, events }.
 */
export async function recordInSavedHistory({ load, save }, makeDrafts) {
  const saved = await load();
  if (!saved?.ok) return fail([saved?.error || HISTORY_READ_FAILED]);
  const problem = savedHistoryProblem(saved.value);
  if (problem) return fail([problem]);
  const events = storedEvents(saved.value?.events);
  const made = makeDrafts(deriveHistory(events), events);
  if (made?.errors?.length) return fail(made.errors);
  if (!made || !Array.isArray(made.drafts)) return fail(["Nothing was recorded."]);
  const next = appendHistoryEvents(events, made.drafts);
  if (!next.ok) return fail(next.errors);
  const result = made.result ?? null;
  if (next.ids.length === 0) return { ok: true, ids: [], errors: [], result, events: next.events };
  const stored = await save({ version: JOB_HISTORY_VERSION, events: next.events });
  if (!stored?.ok) return fail([stored?.error || "The job history could not be saved."]);
  return { ok: true, ids: next.ids, errors: [], result, events: next.events };
}

// Production dashboard counts: how many physical labels are queued, in print, printed, cut, verified,
// applied, failed or awaiting a reprint. Each count comes from deriveHistory and is taken once per label
// (its sku#copy key), so a reprint never counts a label twice. The history's own totals are checked
// against these counts, and a mismatch is reported rather than hidden.

import { deriveHistory, deriveLabelSteps } from "./jobHistory.js";

// The statuses that reach each step. Cut and verification require their actual accepted events;
// applied status alone does not establish either step. PRINTED matches GOOD in
// jobHistory.js, and the reconciliation below checks that the two agree.
const PRINTED = new Set(["printed", "cut", "verified", "applied"]);

/**
 * Counts for a job history (its stored events). Returns { jobs, labels, reconciled, mismatches }.
 * labels:
 *   total: every physical label the history knows about: planned in a job's latest revision, or sent,
 *     printed or spoiled. A label that only a superseded revision planned is not counted.
 *   queued: waiting for the printer: not sent and not printed. Includes the failed ones.
 *   failed: the queued labels whose last print failed and that have not been sent since (part of queued).
 *   inPrint: sent to the printer, waiting for the operator's result.
 *   printed, applied: current recorded status; cut and verified require actual accepted step events.
 *   awaitingReprint: spoiled and not yet printed again.
 * mismatches: any count that disagrees with the history's own totals, with both numbers.
 */
export function productionCounts(events = []) {
  const view = deriveHistory(events);
  const steps = deriveLabelSteps(events);

  // The labels in play: each job's labels (its latest revision, plus any sticker it already has) and every
  // label sent to the printer. A set, so a label shared by a job and its reprint is counted once.
  const keys = new Set();
  for (const job of view.jobs) for (const key of job.labelKeys) keys.add(key);
  for (const [key, label] of view.labels) if (label.submitted) keys.add(key);

  const labels = {
    total: keys.size,
    queued: 0,
    failed: 0,
    inPrint: 0,
    printed: 0,
    cut: 0,
    verified: 0,
    applied: 0,
    awaitingReprint: 0,
  };
  for (const key of keys) {
    const label = view.labels.get(key);
    const status = label?.status ?? null;
    const submitted = Boolean(label?.submitted);
    if (submitted) labels.inPrint += 1;
    if (PRINTED.has(status)) labels.printed += 1;
    if (PRINTED.has(status) && steps.get(key)?.cut) labels.cut += 1;
    if (PRINTED.has(status) && steps.get(key)?.verified) labels.verified += 1;
    if (status === "applied") labels.applied += 1;
    if (status === "spoiled") labels.awaitingReprint += 1;
    if (status === null && !submitted) {
      labels.queued += 1;
      if (view.failures.has(key)) labels.failed += 1;
    }
  }

  const { totals } = view;
  const checks = [
    { name: "printed", counted: labels.printed, history: totals.goodLabels },
    { name: "awaitingReprint", counted: labels.awaitingReprint, history: totals.spoiledLabels },
    { name: "inPrint", counted: labels.inPrint, history: totals.awaitingResult },
  ];
  const mismatches = checks.filter((c) => c.counted !== c.history);
  return { jobs: totals.jobs, labels, reconciled: mismatches.length === 0, mismatches };
}

// What the Production overview shows for the history's state. Each message says what the operator can do
// next, and printing stays blocked until the history has loaded (see PrintView canPrint).
export function dashboardState(history, counts) {
  if (!history || history.status === "loading") return { kind: "loading", message: "Loading job history…" };
  if (history.status === "error")
    return {
      kind: "error",
      message: `Job history could not be read: ${history.error || "unknown error"}. Nothing was changed. Restart the app before printing; printing stays blocked until the history loads.`,
    };
  if (!counts) return { kind: "loading", message: "Loading job history…" };
  if (counts.jobs === 0 && counts.labels.total === 0)
    return {
      kind: "empty",
      message: "No print jobs recorded yet. Labels appear here once you print them from the Print Queue.",
      action: "print",
    };
  if (!counts.reconciled)
    return {
      kind: "mismatch",
      message: "The recorded totals do not match the job history. Check Job History before relying on these numbers.",
      action: "print",
    };
  return { kind: "ready", message: "" };
}

// Label lifecycle: where each printed label stands, which scans failed, and which labels were reprinted.
//
// Pure functions over the job-history events and a list of scan records. Nothing is stored, and the history
// format does not change. A label keeps its key (SKU#copy) through a replacement, so the asset keeps one
// identifier; each replacement is listed on the label that was reprinted.
//
// A scan record is { sku, at, ok, reason? }. A scan names a bare SKU, so it stands for every copy of that SKU,
// and it counts only against a sticker that was already printed when the scan was made.
//
// Discrepancies:
// - applied_not_verified: applied, with no verification recorded for the same sticker.
// - spoiled_awaiting_reprint: spoiled, and the replacement is not printed yet.
// - scan_failed: a scan of the SKU failed after printing, and nothing answered it: no later good scan, and no
//   replacement requested after the failure.
// A label cannot be verified before it is printed, because the history refuses that step. No check is needed.

import { deriveHistory, deriveLabelSteps } from "./jobHistory.js";
import { normalizeSku } from "./importUtils.js";

const PRINTED = new Set(["printed", "cut", "verified", "applied"]);

// A scan is a record of an operator's observation, not automatic verification or application.
export function scanRecordDrafts(view, { key, printedAt, ok, observed, reason } = {}) {
  const label = view?.labels?.get(key);
  const revision = label && view.revisions.get(label.printedIn);
  if (!label || !revision || !PRINTED.has(label.status) || label.printedAt !== printedAt)
    return { errors: ["The selected physical sticker is no longer current. Find it again."] };
  if (typeof ok !== "boolean") return { errors: ["Choose a scan result."] };
  const why = typeof reason === "string" ? reason.trim() : "";
  if (why.length > 200 || (!ok && !why)) return { errors: ["Enter a failed-scan reason of up to 200 characters."] };
  if (ok && observed !== label.sku) return { errors: ["Scanned code must exactly match the selected asset tag."] };
  return {
    drafts: [
      {
        type: "note",
        jobId: revision.jobId,
        revisionId: revision.id,
        labels: [key],
        note: (ok ? "Scan passed: " : "Scan failed: ") + key + (why ? " — " + why : ""),
        data: {
          scan: {
            version: 1,
            key,
            printedAt,
            ok,
            observed: ok ? observed : null,
            reason: why || null,
          },
        },
      },
    ],
  };
}

const MESSAGES = {
  applied_not_verified: "Applied without a recorded verification.",
  spoiled_awaiting_reprint: "Spoiled. The replacement is not printed yet.",
  scan_failed: "A scan failed after printing, and no good scan or replacement has followed.",
};

const REPRINT_REASON = "Scan failed after printing; replacement needed";

const ms = (value) => (value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : NaN);
const byKey = (a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
const byCopy = (a, b) => a.copy - b.copy;

// The latest time in a list of cleaned scans, or null for an empty list.
const latest = (list) => list.reduce((max, s) => (max === null || s.ms > max ? s.ms : max), null);

// Checks each scan record. Refused records are listed with their position, never counted.
function cleanScans(scans) {
  const clean = [];
  const rejected = [];
  (Array.isArray(scans) ? scans : []).forEach((scan, index) => {
    const sku = normalizeSku(scan?.sku);
    const time = ms(scan?.at);
    if (!sku) rejected.push({ index, problem: "A scan has no SKU." });
    else if (Number.isNaN(time)) rejected.push({ index, problem: "A scan has no valid time." });
    else if (typeof scan.ok !== "boolean") rejected.push({ index, problem: "A scan must say whether it succeeded." });
    else {
      clean.push({
        sku,
        ms: time,
        at: new Date(time).toISOString(),
        ok: scan.ok,
        reason: scan.reason ? String(scan.reason).trim() || null : null,
      });
    }
  });
  return { clean, rejected };
}

// Every reprint of one label, oldest first, across all jobs.
function replacementsOf(view, key) {
  const found = [];
  for (const job of view.jobs) {
    for (const r of job.reprints) {
      if (r.labels.includes(key)) found.push({ reprintJobId: r.reprintJobId, at: r.at, reason: r.reason });
    }
  }
  return found.sort((a, b) => ms(a.at) - ms(b.at));
}

/**
 * The lifecycle of every label in the history, with the scans and their discrepancies.
 * Returns { labels, unmatchedScans, rejectedScans }. A label carries its status, the time of each step on its
 * current sticker, its replacements, its failed scans, and its discrepancies as { code, message } objects.
 */
export function labelLifecycles(events = [], scans = []) {
  const view = deriveHistory(events);
  const steps = deriveLabelSteps(events);
  const { clean, rejected } = cleanScans(scans);
  const recorded = view.scans || [];
  const skus = new Set();
  const labels = [...view.labels.values()].sort(byKey).map((label) => {
    const sku = normalizeSku(label.sku);
    skus.add(sku);
    const sticker = steps.get(label.key) ?? { cut: null, verified: null, applied: null };
    const replacements = replacementsOf(view, label.key);
    const printedMs = label.printedAt ? ms(label.printedAt) : null;
    // Only a scan made after this sticker was printed says anything about it.
    const scanned = [
      ...clean.filter((s) => s.sku === sku && printedMs !== null && s.ms >= printedMs),
      ...recorded
        .filter((s) => s.key === label.key && s.printedAt === label.printedAt && s.revisionId === label.printedIn)
        .map((s) => ({ ...s, ms: ms(s.at) })),
    ];
    const failures = scanned.filter((s) => !s.ok);
    const goods = scanned.filter((s) => s.ok);
    const lastFailure = latest(failures);
    const answered =
      lastFailure === null || latest(goods) > lastFailure || replacements.some((r) => ms(r.at) >= lastFailure);
    const codes = [];
    if (label.status === "applied" && !sticker.verified) codes.push("applied_not_verified");
    if (label.status === "spoiled") codes.push("spoiled_awaiting_reprint");
    else if (!answered) codes.push("scan_failed");
    const revision = label.printedIn ? view.revisions.get(label.printedIn) : null;
    const lastGood = latest(goods);
    return {
      key: label.key,
      sku: label.sku,
      copy: label.copy,
      jobId: revision?.jobId ?? null,
      status: label.status,
      printedAt: label.printedAt,
      steps: { cut: sticker.cut, verified: sticker.verified, applied: sticker.applied },
      spoiledReason: label.spoiledReason,
      replacements,
      recordedScanCount: recorded.filter(
        (s) => s.key === label.key && s.printedAt === label.printedAt && s.revisionId === label.printedIn
      ).length,
      scanFailures: failures.map((s) => ({ at: s.at, reason: s.reason })),
      lastGoodScanAt: lastGood === null ? null : new Date(lastGood).toISOString(),
      discrepancies: codes.map((code) => ({ code, message: MESSAGES[code] })),
    };
  });
  const unmatchedScans = clean
    .filter((s) => !skus.has(s.sku))
    .map(({ sku, at, ok, reason }) => ({ sku, at, ok, reason }));
  return { labels, unmatchedScans, rejectedScans: rejected };
}

/**
 * Scan-to-find: the printed copies of a scanned bare SKU, checked against the local inventory. `index` is
 * buildAssetIndex(items). Returns { status, sku, asset, labels }, where status is "empty", "clash" (the SKU
 * is used by more than one library item), "found", "no_label" (in the inventory, nothing printed) or
 * "not_in_inventory".
 */
export function findByScan(labels = [], scannedSku, index = new Map()) {
  const sku = normalizeSku(scannedSku);
  if (!sku) return { status: "empty", sku, asset: null, labels: [] };
  const assets = index.get(sku) ?? [];
  const matches = labels.filter((l) => normalizeSku(l.sku) === sku).sort(byCopy);
  let status = "not_in_inventory";
  if (assets.length > 1) status = "clash";
  else if (matches.length) status = "found";
  else if (assets.length === 1) status = "no_label";
  return { status, sku, asset: assets.length === 1 ? assets[0] : null, labels: matches };
}

/**
 * The reprints that failed scans call for: printed labels with a scan failure and nothing answering it, grouped
 * by the job that printed them, in the shape reprintRequest takes. Spoiled labels are left out, because their
 * replacement is already requested.
 */
export function reprintRequests(labels = []) {
  const byJob = new Map();
  for (const label of labels) {
    if (!label.jobId || !label.discrepancies.some((d) => d.code === "scan_failed")) continue;
    if (!byJob.has(label.jobId)) byJob.set(label.jobId, []);
    byJob.get(label.jobId).push(label.key);
  }
  return [...byJob].map(([jobId, keys]) => ({ jobId, keys, reason: REPRINT_REASON }));
}

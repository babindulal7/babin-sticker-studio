// Scan verification: compare what a scanner reads off printed labels with what the job should contain.
// Pure functions only. Every change returns a new session object, so React state can hold it directly.
//
// A session is built from a list of { sku, templateId, count } (a print job manifest's `expected`
// list, or the expanded print queue). count > 1 means intentional copies: that many scans of the
// same SKU are expected before another scan counts as a duplicate.

import { parseQrPayload } from "./qrIdentity.js";

export const SCAN_STATUS = {
  pass: "pass", // matches a label still expected
  wrong: "wrong", // not in this job
  duplicate: "duplicate", // more scans than labels expected for this SKU
  unreadable: "unreadable", // empty read, or the operator marked a label as not scanning
};

/**
 * Cleans one scanner read: drops CR, LF, tab and other control characters, then trims spaces.
 * Recognizes approved dual-purpose QR links (/e/<token>), legacy shop links (?sku=), and bare SKUs.
 * Rejects unsafe URL schemes and lookalike/hostile origins.
 */
export function normalizeScan(raw, options = {}) {
  const value = String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
  if (!value) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) return value;
  const parsed = parseQrPayload(value, options);
  if (!parsed.valid) {
    // Reject unsafe schemes or hostile origins cleanly instead of extracting untrusted params.
    if (parsed.kind === "unsafe_scheme" || parsed.kind === "hostile_origin" || parsed.kind === "malformed_token") {
      return "";
    }
    return value;
  }
  if (parsed.kind === "dual_purpose_token") {
    const items = options.items || [];
    for (const item of items) {
      if (item?.qrToken === parsed.token && item?.sku) return String(item.sku).trim();
      if (item?.unitQrTokens && typeof item.unitQrTokens === "object") {
        for (const [unitSku, token] of Object.entries(item.unitQrTokens)) {
          if (token === parsed.token) return String(unitSku).trim();
        }
      }
    }
    return parsed.token;
  }
  return parsed.sku || value;
}

/**
 * Reads a print job manifest (object or JSON text). Accepts a manifest with `expected`, a bare
 * expected list, or a manifest with only `pages[].placements[]` (counted per SKU and size).
 * Returns { jobId, expected } or throws an Error with a plain message.
 */
export function parseManifest(input) {
  let data = input;
  if (typeof input === "string") {
    try {
      data = JSON.parse(input);
    } catch {
      throw new Error("That file is not valid JSON.");
    }
  }
  if (Array.isArray(data)) return { jobId: null, expected: cleanExpected(data) };
  if (!data || typeof data !== "object") throw new Error("No job manifest found.");
  if (Array.isArray(data.expected)) return { jobId: data.jobId ?? null, expected: cleanExpected(data.expected) };
  if (Array.isArray(data.pages)) {
    const rows = [];
    for (const page of data.pages)
      for (const p of page?.placements || []) rows.push({ sku: p.sku, templateId: p.templateId, count: 1 });
    return { jobId: data.jobId ?? null, expected: cleanExpected(rows) };
  }
  throw new Error("The manifest has no expected label list.");
}

/** Merges rows with the same SKU and size, drops rows without a SKU, and keeps first-seen order. */
export function cleanExpected(list) {
  const out = [];
  const byKey = new Map();
  for (const row of list || []) {
    const sku = normalizeScan(row?.sku);
    if (!sku) continue;
    const templateId = row?.templateId ?? null;
    const count = Math.max(0, Math.floor(Number(row?.count ?? 1)) || 0);
    if (!count) continue;
    const key = `${sku}\u0000${templateId}`;
    if (byKey.has(key)) byKey.get(key).count += count;
    else {
      const r = { sku, templateId, count };
      byKey.set(key, r);
      out.push(r);
    }
  }
  return out;
}

/**
 * New session. `source` is a manifest, a manifest's expected list, or any list of { sku, count }.
 * Options: { caseInsensitiveMatch = true, jobId, label }.
 */
export function createScanSession(source, options = {}) {
  const parsed = Array.isArray(source) ? { jobId: null, expected: cleanExpected(source) } : parseManifest(source || []);
  // A null-prototype object: a SKU such as "constructor" must not find a built-in property.
  const rows = Object.create(null);
  const order = [];
  for (const e of parsed.expected) {
    if (!Object.prototype.hasOwnProperty.call(rows, e.sku)) {
      rows[e.sku] = { sku: e.sku, expected: 0, sizes: [] };
      order.push(e.sku);
    }
    rows[e.sku].expected += e.count;
    rows[e.sku].sizes.push({ templateId: e.templateId, count: e.count });
  }
  return {
    jobId: options.jobId ?? parsed.jobId ?? null,
    label: options.label ?? null,
    createdAt: options.now ?? new Date().toISOString(),
    caseInsensitiveMatch: options.caseInsensitiveMatch !== false,
    rows,
    order,
    scans: [],
    failures: [], // { id, sku, templateId, reason } labels marked bad for reprint
    nextId: 1,
  };
}

/** Number of pass scans recorded for a SKU. */
function passCount(session, sku) {
  return session.scans.filter((s) => s.status === SCAN_STATUS.pass && s.sku === sku).length;
}

/** True when the job expects this SKU. Only real keys count, so a read like "constructor" is not a match. */
function expects(session, sku) {
  return Object.prototype.hasOwnProperty.call(session.rows, sku);
}

/** The expected SKU a value belongs to: exact match first, then (optionally) ignoring letter case. */
export function matchSku(session, value) {
  if (expects(session, value)) return { sku: value, caseDiffers: false };
  if (!session.caseInsensitiveMatch) return null;
  const lower = value.toLowerCase();
  const sku = session.order.find((s) => s.toLowerCase() === lower);
  return sku ? { sku, caseDiffers: true } : null;
}

/**
 * Records one scanner read. Returns { session, scan } where scan is
 * { id, raw, value, status, sku, warning, at }.
 */
export function recordScan(session, raw, { at } = {}) {
  const value = normalizeScan(raw);
  const scan = {
    id: session.nextId,
    raw: String(raw ?? ""),
    value,
    status: null,
    sku: null,
    warning: null,
    at: at ?? new Date().toISOString(),
  };
  if (!value) {
    scan.status = SCAN_STATUS.unreadable;
    scan.warning = "Empty read: the scanner sent nothing.";
  } else {
    const match = matchSku(session, value);
    if (!match) {
      scan.status = SCAN_STATUS.wrong;
    } else {
      scan.sku = match.sku;
      if (match.caseDiffers)
        scan.warning = `Letter case differs from the job: read "${value}", expected "${match.sku}".`;
      scan.status =
        passCount(session, match.sku) < session.rows[match.sku].expected ? SCAN_STATUS.pass : SCAN_STATUS.duplicate;
    }
  }
  return {
    session: { ...session, scans: [...session.scans, scan], nextId: session.nextId + 1 },
    scan,
  };
}

/**
 * Records a label that would not scan. With a SKU (typed by the operator), the label is also marked
 * for reprint. Returns { session, scan }.
 */
export function recordUnreadable(session, sku, { at, reason = "Would not scan", templateId } = {}) {
  const clean = normalizeScan(sku);
  const match = clean ? matchSku(session, clean) : null;
  const scan = {
    id: session.nextId,
    raw: "",
    value: clean,
    status: SCAN_STATUS.unreadable,
    sku: match?.sku ?? null,
    warning: clean && !match ? `"${clean}" is not in this job.` : null,
    at: at ?? new Date().toISOString(),
  };
  let next = { ...session, scans: [...session.scans, scan], nextId: session.nextId + 1 };
  if (match) {
    scan.failureId = next.nextId;
    next = markFailed(next, match.sku, reason, templateId, { unscanned: true });
  }
  return { session: next, scan };
}

/**
 * Marks one printed label of a SKU as failed, so it goes on the reprint list. Use it for a label
 * that scanned but is not fit to use (smudged, misprinted). `unscanned` is set for labels that never
 * gave a pass, so the reprint list does not count them twice as missing.
 */
export function markFailed(session, sku, reason = "Failed check", templateId, { unscanned = false } = {}) {
  if (!expects(session, sku)) return session;
  const row = session.rows[sku];
  const size = templateId ?? row.sizes[0]?.templateId ?? null;
  return {
    ...session,
    failures: [...session.failures, { id: session.nextId, sku, templateId: size, reason, unscanned }],
    nextId: session.nextId + 1,
  };
}

/** Retest: removes the most recent scan (and a failure mark it created). */
export function undoLastScan(session) {
  if (!session.scans.length) return session;
  const last = session.scans[session.scans.length - 1];
  const failures = last.failureId ? session.failures.filter((f) => f.id !== last.failureId) : session.failures;
  return { ...session, scans: session.scans.slice(0, -1), failures };
}

/** Retest one SKU: forgets all its scans and failure marks so its labels can be scanned again. */
export function clearSku(session, sku) {
  return {
    ...session,
    scans: session.scans.filter((s) => s.sku !== sku),
    failures: session.failures.filter((f) => f.sku !== sku),
  };
}

/** Starts the whole check again with the same expected list. */
export function resetScans(session) {
  return { ...session, scans: [], failures: [] };
}

/**
 * One row per expected SKU, in job order:
 * { sku, sizes, expected, passed, duplicates, unreadable, failed, caseWarnings, missing, status }
 * status: "failed" (marked bad), "missing" (fewer passes than expected), "extra" (all passed plus
 * duplicate scans) or "pass".
 */
export function sessionRows(session) {
  return session.order.map((sku) => {
    const row = session.rows[sku];
    const mine = session.scans.filter((s) => s.sku === sku);
    const passed = mine.filter((s) => s.status === SCAN_STATUS.pass).length;
    const duplicates = mine.filter((s) => s.status === SCAN_STATUS.duplicate).length;
    const unreadable = mine.filter((s) => s.status === SCAN_STATUS.unreadable).length;
    const caseWarnings = mine.filter((s) => s.warning && s.status !== SCAN_STATUS.unreadable).length;
    const failed = session.failures.filter((f) => f.sku === sku).length;
    const missing = Math.max(0, row.expected - passed);
    const status = failed ? "failed" : missing ? "missing" : duplicates ? "extra" : "pass";
    return {
      sku,
      sizes: row.sizes,
      expected: row.expected,
      passed,
      duplicates,
      unreadable,
      failed,
      caseWarnings,
      missing,
      status,
    };
  });
}

/** Totals for the whole check. */
export function sessionSummary(session) {
  const rows = sessionRows(session);
  const count = (status) => session.scans.filter((s) => s.status === status).length;
  const expectedLabels = rows.reduce((s, r) => s + r.expected, 0);
  const passed = rows.reduce((s, r) => s + r.passed, 0);
  const missing = rows.reduce((s, r) => s + r.missing, 0);
  const summary = {
    expectedLabels,
    expectedSkus: rows.length,
    totalScans: session.scans.length,
    passed,
    missing,
    wrong: count(SCAN_STATUS.wrong),
    duplicate: count(SCAN_STATUS.duplicate),
    unreadable: count(SCAN_STATUS.unreadable),
    failed: session.failures.length,
    caseWarnings: session.scans.filter(
      (s) => s.warning && (s.status === SCAN_STATUS.pass || s.status === SCAN_STATUS.duplicate)
    ).length,
  };
  summary.complete = expectedLabels > 0 && missing === 0;
  summary.allPass = summary.complete && !summary.wrong && !summary.duplicate && !summary.unreadable && !summary.failed;
  return summary;
}

/**
 * Labels to print again, one entry per label: { sku, templateId, reason }.
 * Failed labels come first. With includeMissing (default), labels never scanned are added too;
 * for a SKU in several sizes, passes fill sizes in job order and the rest count as missing.
 */
export function reprintList(session, { includeMissing = true } = {}) {
  const list = session.failures.map((f) => ({
    sku: f.sku,
    templateId: f.templateId,
    reason: f.reason,
  }));
  if (!includeMissing) return list;
  for (const r of sessionRows(session)) {
    // A label that would not scan is already listed as failed; don't list it again as missing.
    const unscanned = session.failures.filter((f) => f.sku === r.sku && f.unscanned).length;
    let toAdd = Math.max(0, r.missing - unscanned);
    let passesLeft = r.passed + unscanned;
    for (const size of r.sizes) {
      const covered = Math.min(size.count, passesLeft);
      passesLeft -= covered;
      const short = Math.min(size.count - covered, toAdd);
      for (let i = 0; i < short; i++)
        list.push({ sku: r.sku, templateId: size.templateId, reason: "Missing: not scanned" });
      toAdd -= short;
    }
  }
  return list;
}

const STATUS_WORDS = { pass: "Pass", missing: "Missing", extra: "Extra scans", failed: "Failed" };

// Quotes a CSV cell. Cells starting with = + @ (or - followed by a non-alphanumeric) get a leading
// apostrophe so a spreadsheet does not run them as formulas.
function csvCell(v) {
  let s = String(v ?? "");
  if (/^[=+@\t\r]/.test(s) || /^-[^A-Za-z0-9]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const csvLine = (cells) => cells.map(csvCell).join(",");

/**
 * CSV report: a summary block, a per-SKU table and the scan log, separated by blank lines.
 * `sizeName(templateId)` turns a size id into a readable size (optional).
 */
export function sessionReportCsv(session, { sizeName = (id) => id ?? "", station = "" } = {}) {
  const sum = sessionSummary(session);
  const lines = [
    csvLine(["Babin Sticker Studio scan check"]),
    csvLine(["Job", session.jobId || session.label || ""]),
    csvLine(["Started", session.createdAt]),
    station ? csvLine(["Station", station]) : null,
    csvLine(["Expected labels", sum.expectedLabels]),
    csvLine(["Passed", sum.passed]),
    csvLine(["Missing", sum.missing]),
    csvLine(["Wrong", sum.wrong]),
    csvLine(["Duplicate", sum.duplicate]),
    csvLine(["Unreadable", sum.unreadable]),
    csvLine(["Marked failed", sum.failed]),
    csvLine(["Result", sum.allPass ? "ALL PASS" : sum.complete ? "COMPLETE WITH PROBLEMS" : "INCOMPLETE"]),
    "",
    csvLine(["SKU", "Size", "Expected", "Passed", "Duplicates", "Unreadable", "Failed", "Missing", "Status"]),
    ...sessionRows(session).map((r) =>
      csvLine([
        r.sku,
        r.sizes.map((s) => `${sizeName(s.templateId)}${r.sizes.length > 1 ? ` x${s.count}` : ""}`).join("; "),
        r.expected,
        r.passed,
        r.duplicates,
        r.unreadable,
        r.failed,
        r.missing,
        STATUS_WORDS[r.status],
      ])
    ),
    "",
    csvLine(["#", "Time", "Read", "Result", "SKU", "Note"]),
    ...session.scans.map((s) => csvLine([s.id, s.at, s.value, s.status, s.sku ?? "", s.warning ?? ""])),
  ].filter((l) => l !== null);
  return lines.join("\r\n") + "\r\n";
}

/** Short plain-text summary, for a toast or a note. */
export function sessionReportText(session) {
  const s = sessionSummary(session);
  const head = s.allPass
    ? "All labels passed"
    : s.complete
      ? "All labels scanned, with problems"
      : "Check not complete";
  return `${head}: ${s.passed}/${s.expectedLabels} passed, ${s.missing} missing, ${s.wrong} wrong, ${s.duplicate} duplicate, ${s.unreadable} unreadable, ${s.failed} marked failed.`;
}

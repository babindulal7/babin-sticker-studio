import { describe, it, expect } from "vitest";
import {
  appendHistoryEvent,
  labelKeysOfPlan,
  nextReprintJobId,
  parseLabelKey,
  reprintEntriesFor,
  revisionDraft,
} from "../src/utils/jobHistory.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { cutterSpacing } from "../src/utils/cutterUtils.js";
import { buildAssetIndex } from "../src/utils/assetIdentity.js";
import { findByScan, labelLifecycles, reprintRequests } from "../src/utils/labelLifecycle.js";

// Every fixture is synthetic: plans come from the real planner, and nothing is printed.
const TEMPLATE = "t2x"; // 51 x 25 mm equipment tag
const GEOMETRY = "a1".repeat(32); // geometry hashes are 64 lower-case hex characters
const REASON = "Label tore in the cutter";
const T0 = "2026-12-09T10:00:00Z";
const fixedNow = new Date(T0);
const fx3 = { id: "i1", sku: "CAM-FX3-01", name: "Sony FX3", category: "Camera" };
const lens = { id: "i2", sku: "LNS-SIG-2470", name: "Sigma 24-70", category: "Lens" };
const index = buildAssetIndex([fx3, lens]);

// A clock reading, in seconds after T0, so each test sets the order of its events.
const clock = (seconds) => new Date(Date.parse(T0) + seconds * 1000);
const iso = (seconds) => clock(seconds).toISOString();

const line = (item, templateId, qty = 1) => ({
  item,
  templateId,
  qty,
  sequenceConfig: { enabled: qty > 1 },
  options: { theme: "light", codeType: "qr" },
});
function planA4(queue, extra = {}) {
  return planJob(queue, {
    paperSize: "A4",
    items: [fx3, lens],
    now: fixedNow,
    cutter: cutterSpacing({}),
    ...extra,
  });
}
const keysOf = (plan) => labelKeysOfPlan(plan).keys;

// A revision of a plan, ready to add to a history.
function revise(plan, queue, { cutter = false, parentJobId = null } = {}) {
  const r = revisionDraft({ plan, geometryHash: GEOMETRY, queue, cutter, parentJobId });
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.draft;
}

// Adds an event at `seconds`, or throws with the refusal, so the happy path reads plainly.
function add(events, draft, seconds) {
  const r = appendHistoryEvent(events, draft, { now: clock(seconds) });
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.events;
}

// A job of labels for one item, sent to the printer and confirmed printed at seconds 0, 1 and 2.
function printedJob({ cutter = false, count = 3 } = {}) {
  const queue = [line(fx3, TEMPLATE, count)];
  const plan = planA4(queue, cutter ? {} : { cutter: null });
  const rev = revise(plan, queue, { cutter });
  const jobId = plan.jobId;
  const keys = keysOf(plan);
  let events = add([], rev, 0);
  events = add(events, { type: "print_submitted", jobId, revisionId: rev.id, labels: keys }, 1);
  events = add(events, { type: "printed", jobId, revisionId: rev.id, labels: keys }, 2);
  return { queue, jobId, keys, rev, events };
}

// A later step (cut, verified or applied) for every label of a job.
const step = (type, job, labels = job.keys) => ({
  type,
  jobId: job.jobId,
  revisionId: job.rev.id,
  labels,
});

// Requests a reprint of one label at `seconds`. Unless `print` is false, the replacement is then printed at the
// seconds after it. Returns the events and the reprint job's id.
function reprint(job, events, key, seconds, { print = true } = {}) {
  const reprintJobId = nextReprintJobId(events, job.jobId);
  let next = add(
    events,
    {
      type: "reprint_requested",
      jobId: job.jobId,
      labels: [key],
      reason: REASON,
      data: { reprintJobId },
    },
    seconds
  );
  if (!print) return { events: next, reprintJobId };
  const re = reprintEntriesFor(job.queue, [key]);
  if (!re.ok) throw new Error("No entries to reprint.");
  const plan = planA4(re.entries, { cutter: null, jobId: reprintJobId });
  const rev = revise(plan, re.entries, { parentJobId: job.jobId });
  next = add(next, rev, seconds + 1);
  next = add(next, { type: "print_submitted", jobId: reprintJobId, revisionId: rev.id, labels: [key] }, seconds + 2);
  next = add(next, { type: "printed", jobId: reprintJobId, revisionId: rev.id, labels: [key] }, seconds + 3);
  return { events: next, reprintJobId };
}

const labelOf = (result, key) => result.labels.find((l) => l.key === key);
const codes = (label) => label.discrepancies.map((d) => d.code);

describe("label lifecycle: status and steps", () => {
  it("a label that is cut, verified and applied has each step and no discrepancy", () => {
    const job = printedJob({ cutter: true });
    let events = add(job.events, step("cut_confirmed", job), 3);
    events = add(events, step("verified", job), 4);
    events = add(events, step("applied", job), 5);
    const label = labelOf(labelLifecycles(events), job.keys[0]);
    expect(label.status).toBe("applied");
    expect(label.steps).toEqual({ cut: iso(3), verified: iso(4), applied: iso(5) });
    expect(label.jobId).toBe(job.jobId);
    expect(codes(label)).toEqual([]);
  });

  it("a label applied without being verified is flagged", () => {
    const job = printedJob();
    const events = add(job.events, step("applied", job), 3);
    expect(codes(labelOf(labelLifecycles(events), job.keys[0]))).toEqual(["applied_not_verified"]);
  });

  it("a step the history refused leaves nothing on the label", () => {
    const job = printedJob({ cutter: false });
    // A cut on a revision with no cutter. The history refuses it; a copy merged from another device could still carry it.
    const refused = {
      id: "refused-cut",
      type: "cut_confirmed",
      jobId: job.jobId,
      revisionId: job.rev.id,
      labels: [job.keys[0]],
      at: iso(3),
    };
    const label = labelOf(labelLifecycles([...job.events, refused]), job.keys[0]);
    expect(label.status).toBe("printed");
    expect(label.steps.cut).toBeNull();
    expect(codes(label)).toEqual([]);
  });

  it("a reprinted label keeps its key, lists the replacement, and starts its steps again", () => {
    const job = printedJob();
    const key = job.keys[1];
    const applied = add(job.events, step("applied", job), 3);
    const { events, reprintJobId } = reprint(job, applied, key, 4);
    const label = labelOf(labelLifecycles(events), key);
    expect(label.key).toBe(key);
    expect(label.status).toBe("printed");
    expect(label.steps.applied).toBeNull();
    expect(label.replacements).toEqual([{ reprintJobId, at: iso(4), reason: REASON }]);
    expect(codes(label)).toEqual([]);
  });

  it("a spoiled label is flagged until its replacement is printed", () => {
    const job = printedJob();
    const key = job.keys[1];
    const asked = labelOf(labelLifecycles(reprint(job, job.events, key, 3, { print: false }).events), key);
    expect(asked.status).toBe("spoiled");
    expect(asked.spoiledReason).toBe(REASON);
    expect(codes(asked)).toEqual(["spoiled_awaiting_reprint"]);

    const done = labelOf(labelLifecycles(reprint(job, job.events, key, 3).events), key);
    expect(done.status).toBe("printed");
    expect(done.printedAt).toBe(iso(6));
    expect(codes(done)).toEqual([]);
  });
});

describe("label lifecycle: scans", () => {
  it("a failed scan after printing is flagged until a good scan answers it", () => {
    const job = printedJob();
    const key = job.keys[0];
    const sku = parseLabelKey(key).sku;
    const failed = { sku, at: iso(10), ok: false, reason: "QR unreadable" };
    const flagged = labelOf(labelLifecycles(job.events, [failed]), key);
    expect(codes(flagged)).toEqual(["scan_failed"]);
    expect(flagged.scanFailures).toEqual([{ at: iso(10), reason: "QR unreadable" }]);

    const answered = labelOf(labelLifecycles(job.events, [failed, { sku, at: iso(11), ok: true }]), key);
    expect(codes(answered)).toEqual([]);
    expect(answered.lastGoodScanAt).toBe(iso(11));
  });

  it("a replacement sticker is judged only by scans made after it was printed", () => {
    const job = printedJob();
    const key = job.keys[0];
    const sku = parseLabelKey(key).sku;
    // The original sticker fails at 3 and is replaced; the replacement is printed at 7.
    const { events } = reprint(job, job.events, key, 4);
    const scans = [
      { sku, at: iso(3), ok: false },
      { sku, at: iso(10), ok: false, reason: "Corner lifted" },
    ];
    const label = labelOf(labelLifecycles(events, scans), key);
    expect(label.status).toBe("printed");
    expect(label.scanFailures).toEqual([{ at: iso(10), reason: "Corner lifted" }]);
    expect(codes(label)).toEqual(["scan_failed"]);
  });

  it("a scan before printing, or of another SKU, counts against nothing", () => {
    const job = printedJob();
    const key = job.keys[0];
    const sku = parseLabelKey(key).sku;
    const result = labelLifecycles(job.events, [
      { sku, at: iso(0), ok: false }, // before the sticker was printed
      { sku: lens.sku, at: iso(5), ok: false }, // an item with no label in this history
    ]);
    expect(codes(labelOf(result, key))).toEqual([]);
    expect(result.unmatchedScans.map((s) => s.sku)).toEqual([lens.sku]);
  });

  it("a scan record without a SKU, a valid time or a result is refused and listed", () => {
    const job = printedJob();
    const sku = parseLabelKey(job.keys[0]).sku;
    const result = labelLifecycles(job.events, [
      { sku: "", at: iso(5), ok: false },
      { sku, at: "soon", ok: false },
      { sku, at: iso(5) },
    ]);
    expect(result.rejectedScans.map((r) => r.index)).toEqual([0, 1, 2]);
    expect(result.labels.every((l) => l.scanFailures.length === 0)).toBe(true);
  });
});

describe("label lifecycle: scan-to-find", () => {
  it("a scanned bare SKU finds its printed copies, in any case and with spaces around it", () => {
    const job = printedJob();
    const key = job.keys[0];
    const sku = parseLabelKey(key).sku;
    const found = findByScan(labelLifecycles(job.events).labels, `  ${sku.toLowerCase()} `, index);
    expect(found.status).toBe("found");
    expect(found.sku).toBe(sku.toUpperCase());
    expect(found.labels.map((l) => l.key)).toContain(key);
  });

  it("a SKU in the inventory with nothing printed is reported as having no label", () => {
    const job = printedJob();
    const found = findByScan(labelLifecycles(job.events).labels, lens.sku, index);
    expect(found.status).toBe("no_label");
    expect(found.asset).toEqual(lens);
    expect(found.labels).toEqual([]);
  });

  it("a SKU that is not in the inventory is reported as such", () => {
    const job = printedJob();
    expect(findByScan(labelLifecycles(job.events).labels, "NOT-IN-LIBRARY", index).status).toBe("not_in_inventory");
  });

  it("an empty scan finds nothing", () => {
    expect(findByScan([], "   ", index).status).toBe("empty");
  });
});

describe("label lifecycle: replacement requests", () => {
  it("a failed scan on a printed label asks for one reprint per job", () => {
    const job = printedJob();
    const sku = parseLabelKey(job.keys[0]).sku;
    const labels = labelLifecycles(job.events, [{ sku, at: iso(10), ok: false }]).labels;
    const keys = job.keys.filter((k) => parseLabelKey(k).sku === sku).sort();
    expect(reprintRequests(labels)).toEqual([
      { jobId: job.jobId, keys, reason: "Scan failed after printing; replacement needed" },
    ]);
  });

  it("a spoiled label is not asked for again", () => {
    const job = printedJob();
    const key = job.keys[0];
    const sku = parseLabelKey(key).sku;
    const events = reprint(job, job.events, key, 3, { print: false }).events;
    const labels = labelLifecycles(events, [{ sku, at: iso(10), ok: false }]).labels;
    expect(reprintRequests(labels)).toEqual([]);
  });
});

describe("persistent scan observations", () => {
  it("records a scan on only the selected printed copy, without changing status", async () => {
    const { scanRecordDrafts } = await import("../src/utils/labelLifecycle.js");
    const { deriveHistory } = await import("../src/utils/jobHistory.js");
    const job = printedJob({ count: 2 });
    const key = job.keys[0];
    const view = deriveHistory(job.events);
    const label = view.labels.get(key);
    const made = scanRecordDrafts(view, {
      key,
      printedAt: label.printedAt,
      ok: false,
      reason: "Unreadable",
    });
    const events = add(job.events, made.drafts[0], 3);
    const restored = JSON.parse(JSON.stringify(events));
    const result = labelLifecycles(restored);
    expect(labelOf(result, key).recordedScanCount).toBe(1);
    expect(codes(labelOf(result, key))).toContain("scan_failed");
    expect(labelOf(result, key).status).toBe("printed");
    expect(labelOf(result, job.keys[1]).recordedScanCount).toBe(0);
    const passed = scanRecordDrafts(deriveHistory(restored), {
      key,
      printedAt: label.printedAt,
      ok: true,
      observed: label.sku,
    });
    const after = labelOf(labelLifecycles(add(restored, passed.drafts[0], 4)), key);
    expect(after.recordedScanCount).toBe(2);
    expect(codes(after)).toEqual([]);
    expect(after.steps.verified).toBeNull();
  });
  it("rejects mismatched observations, missing failure reasons and stale print instances", async () => {
    const { scanRecordDrafts } = await import("../src/utils/labelLifecycle.js");
    const { deriveHistory } = await import("../src/utils/jobHistory.js");
    const job = printedJob({ count: 1 }),
      key = job.keys[0];
    const view = deriveHistory(job.events),
      label = view.labels.get(key);
    expect(
      scanRecordDrafts(view, { key, printedAt: label.printedAt, ok: true, observed: "OTHER" }).errors
    ).toBeTruthy();
    expect(scanRecordDrafts(view, { key, printedAt: label.printedAt, ok: false, reason: " " }).errors).toBeTruthy();
    expect(scanRecordDrafts(view, { key, printedAt: iso(0), ok: false, reason: "Failed" }).errors).toBeTruthy();
    const made = scanRecordDrafts(view, {
      key,
      printedAt: label.printedAt,
      ok: true,
      observed: label.sku,
    });
    const replaced = reprint(job, job.events, key, 4).events;
    expect(appendHistoryEvent(replaced, made.drafts[0], { now: clock(10) }).ok).toBe(false);
  });
  it("keeps a prior scan as history but excludes it from the replacement sticker", async () => {
    const { scanRecordDrafts } = await import("../src/utils/labelLifecycle.js");
    const { deriveHistory } = await import("../src/utils/jobHistory.js");
    const job = printedJob({ count: 1 }),
      key = job.keys[0],
      view = deriveHistory(job.events),
      label = view.labels.get(key);
    const made = scanRecordDrafts(view, {
      key,
      printedAt: label.printedAt,
      ok: false,
      reason: "Damaged",
    });
    const scanned = add(job.events, made.drafts[0], 3);
    const replaced = reprint(job, scanned, key, 4).events;
    expect(deriveHistory(replaced).scans).toHaveLength(1);
    expect(labelOf(labelLifecycles(replaced), key).recordedScanCount).toBe(0);
  });
});

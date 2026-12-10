import { describe, it, expect } from "vitest";
import {
  appendHistoryEvent,
  deriveHistory,
  labelKeysOfPlan,
  nextReprintJobId,
  reprintEntriesFor,
  revisionDraft,
} from "../src/utils/jobHistory.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { cutterSpacing } from "../src/utils/cutterUtils.js";
import { productionCounts } from "../src/utils/productionCounts.js";

// Every fixture is synthetic: plans come from the real planner, and nothing is printed.
const TEMPLATE = "t2x"; // 51 x 25 mm equipment tag
const H1 = "a1".repeat(32); // geometry hashes are 64 lower-case hex characters
const H2 = "b2".repeat(32);
const fixedNow = new Date("2026-12-09T10:00:00Z");
const fx3 = { id: "i1", sku: "CAM-FX3-01", name: "Sony FX3", category: "Camera" };
const lens = { id: "i2", sku: "LNS-SIG-2470", name: "Sigma 24-70", category: "Lens" };
const line = (item, templateId, qty = 1) => ({
  item,
  templateId,
  qty,
  sequenceConfig: { enabled: qty > 1 },
  options: { theme: "light", codeType: "qr" },
});
// A clock reading, in seconds after a fixed time, so each test sets the order of its events.
const at = (seconds) => new Date(Date.parse("2026-12-09T10:00:00Z") + seconds * 1000);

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
function revise(plan, queue, { geometryHash = H1, cutter = false, parentJobId = null } = {}) {
  const r = revisionDraft({ plan, geometryHash, queue, cutter, parentJobId });
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.draft;
}

// Adds an event, or throws with the refusal, so the happy path reads plainly.
function add(events, draft, options = {}) {
  const r = appendHistoryEvent(events, draft, options);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.events;
}

const submitted = (job, labels) => ({
  type: "print_submitted",
  jobId: job.jobId,
  revisionId: job.rev.id,
  labels,
});
const printed = (job, labels) => ({
  type: "printed",
  jobId: job.jobId,
  revisionId: job.rev.id,
  labels,
});
const failed = (job, labels) => ({
  type: "print_failed",
  jobId: job.jobId,
  revisionId: job.rev.id,
  labels,
});
const cancelled = (job, labels) => ({
  type: "print_cancelled",
  jobId: job.jobId,
  revisionId: job.rev.id,
  labels,
});
const step = (type, job, labels) => ({ type, jobId: job.jobId, revisionId: job.rev.id, labels });

// A planned job of `count` labels of one SKU, its revision not yet recorded.
function freshJob({ cutter = false, count = 3 } = {}) {
  const queue = [line(fx3, TEMPLATE, count)];
  const plan = planA4(queue, cutter ? {} : { cutter: null });
  return {
    queue,
    plan,
    jobId: plan.jobId,
    keys: keysOf(plan),
    rev: revise(plan, queue, { cutter }),
  };
}

describe("production counts: states", () => {
  it("an empty history counts nothing and reconciles", () => {
    const c = productionCounts([]);
    expect(c.jobs).toBe(0);
    expect(c.labels.total).toBe(0);
    expect(c.labels.queued).toBe(0);
    expect(c.reconciled).toBe(true);
  });

  it("planned labels that are not yet sent are queued", () => {
    const job = freshJob({ count: 3 });
    const c = productionCounts(add([], job.rev, { now: at(0) }));
    expect(c.jobs).toBe(1);
    expect(c.labels).toMatchObject({ total: 3, queued: 3, failed: 0, inPrint: 0, printed: 0 });
    expect(c.reconciled).toBe(true);
  });

  it("labels sent to the printer are in print until the operator gives a result", () => {
    const job = freshJob({ count: 3 });
    let events = add([], job.rev, { now: at(0) });
    events = add(events, submitted(job, job.keys), { now: at(1) });
    expect(productionCounts(events).labels).toMatchObject({ queued: 0, inPrint: 3, printed: 0 });
  });

  it("printed, cut, verified and applied count cumulatively, once per label", () => {
    const job = freshJob({ count: 3, cutter: true });
    let events = add([], job.rev, { now: at(0) });
    events = add(events, submitted(job, job.keys), { now: at(1) });
    events = add(events, printed(job, job.keys), { now: at(2) });
    events = add(events, step("cut_confirmed", job, job.keys), { now: at(3) });
    events = add(events, step("verified", job, job.keys.slice(0, 2)), { now: at(4) });
    events = add(events, step("applied", job, job.keys.slice(0, 1)), { now: at(5) });

    const c = productionCounts(events);
    expect(c.labels).toMatchObject({
      total: 3,
      printed: 3,
      cut: 3,
      verified: 2,
      applied: 1,
      queued: 0,
      inPrint: 0,
    });
    expect(c.labels.printed).toBe(deriveHistory(events).totals.goodLabels);
    expect(c.reconciled).toBe(true);
  });
});

describe("production counts: reprints and failures", () => {
  it("a reprint spoils the old sticker, and its new print counts the label once", () => {
    const job = freshJob({ count: 3 });
    let events = add([], job.rev, { now: at(0) });
    events = add(events, submitted(job, job.keys), { now: at(1) });
    events = add(events, printed(job, job.keys), { now: at(2) });

    const reprintJobId = nextReprintJobId(events, job.jobId);
    events = add(
      events,
      {
        type: "reprint_requested",
        jobId: job.jobId,
        labels: [job.keys[1]],
        reason: "Label tore in the cutter",
        data: { reprintJobId },
      },
      { now: at(3) }
    );
    let c = productionCounts(events);
    expect(c.labels).toMatchObject({ total: 3, printed: 2, awaitingReprint: 1, queued: 0 });

    const re = reprintEntriesFor(job.queue, [job.keys[1]]);
    const reprint = planA4(re.entries, { cutter: null, jobId: reprintJobId });
    const reRev = revise(reprint, re.entries, { parentJobId: job.jobId });
    events = add(events, reRev, { now: at(4) });
    c = productionCounts(events);
    expect(c.jobs).toBe(2);
    expect(c.labels).toMatchObject({ total: 3, printed: 2, awaitingReprint: 1 });

    const reprintFor = { jobId: reprintJobId, rev: reRev };
    events = add(events, submitted(reprintFor, [job.keys[1]]), { now: at(5) });
    events = add(events, printed(reprintFor, [job.keys[1]]), { now: at(6) });
    c = productionCounts(events);
    expect(c.labels).toMatchObject({ total: 3, printed: 3, awaitingReprint: 0, inPrint: 0 });
    expect(c.reconciled).toBe(true);
  });

  it("a failed print leaves its labels queued and failed until they are sent again", () => {
    const job = freshJob({ count: 3 });
    let events = add([], job.rev, { now: at(0) });
    events = add(events, submitted(job, job.keys), { now: at(1) });
    events = add(events, failed(job, job.keys), { now: at(2) });
    expect(productionCounts(events).labels).toMatchObject({
      queued: 3,
      failed: 3,
      inPrint: 0,
      printed: 0,
    });

    events = add(events, submitted(job, [job.keys[0]]), { now: at(3) });
    expect(productionCounts(events).labels).toMatchObject({ queued: 2, failed: 2, inPrint: 1 });

    events = add(events, printed(job, [job.keys[0]]), { now: at(4) });
    expect(productionCounts(events).labels).toMatchObject({
      queued: 2,
      failed: 2,
      inPrint: 0,
      printed: 1,
    });
  });

  it("a cancelled print is queued again, and is not counted as failed", () => {
    const job = freshJob({ count: 2 });
    let events = add([], job.rev, { now: at(0) });
    events = add(events, submitted(job, job.keys), { now: at(1) });
    events = add(events, cancelled(job, job.keys), { now: at(2) });
    expect(productionCounts(events).labels).toMatchObject({ queued: 2, failed: 0, inPrint: 0 });
  });

  it("a label that a newer revision dropped from the plan is not counted", () => {
    const job = freshJob({ count: 3 });
    let events = add([], job.rev, { now: at(0) });
    // The same job is re-planned with two labels. The third label is no longer in the plan.
    const queue2 = [line(fx3, TEMPLATE, 2)];
    const plan2 = planA4(queue2, { cutter: null, jobId: job.jobId });
    events = add(events, revise(plan2, queue2, { geometryHash: H2 }), { now: at(1) });
    const c = productionCounts(events);
    expect(c.labels.total).toBe(keysOf(plan2).length);
    expect(c.labels.queued).toBe(keysOf(plan2).length);
  });
});

it("does not treat an unverified applied label as verified or cut", () => {
  const job = freshJob({ count: 1 });
  let events = add([], job.rev, { now: at(0) });
  events = add(events, submitted(job, job.keys), { now: at(1) });
  events = add(events, printed(job, job.keys), { now: at(2) });
  events = add(events, step("applied", job, job.keys), { now: at(3) });
  expect(productionCounts(events).labels).toMatchObject({
    printed: 1,
    applied: 1,
    verified: 0,
    cut: 0,
  });
});

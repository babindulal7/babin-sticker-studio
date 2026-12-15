import { describe, it, expect } from "vitest";
import {
  HISTORY_LIMITS,
  JOB_HISTORY_VERSION,
  appendHistoryEvent,
  appendHistoryEvents,
  deriveHistory,
  historyVersionProblem,
  labelKeyOf,
  labelKeysOfPlan,
  labelsForStep,
  mergeHistories,
  nextReprintJobId,
  nextRevision,
  normalizeHistory,
  parseLabelKey,
  reprintEntriesFor,
  revisionDraft,
  storedEvents,
} from "../src/utils/jobHistory.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { repairMixedSizeQueue } from "../src/utils/multiSizeQueue.js";
import { cutterSpacing } from "../src/utils/cutterUtils.js";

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

// The message for an event that must be refused.
function refusal(events, draft, options = {}) {
  const r = appendHistoryEvent(events, draft, options);
  expect(r.ok).toBe(false);
  return r.errors[0];
}

const submit = (jobId, revisionId, labels) => ({
  type: "print_submitted",
  jobId,
  revisionId,
  labels,
});
const printed = (jobId, revisionId, labels) => ({ type: "printed", jobId, revisionId, labels });

// A planned job of `count` labels of one SKU, its revision not yet recorded.
function freshJob({ cutter = false, count = 3, queue = [line(fx3, TEMPLATE, count)] } = {}) {
  const plan = planA4(queue, cutter ? {} : { cutter: null });
  return {
    queue,
    plan,
    jobId: plan.jobId,
    keys: keysOf(plan),
    rev: revise(plan, queue, { cutter }),
  };
}

// A job whose labels were sent to the printer and then confirmed printed.
function printedJob(options = {}) {
  const job = freshJob(options);
  let events = add([], job.rev, { now: at(0) });
  events = add(events, submit(job.jobId, job.rev.id, job.keys), { now: at(1) });
  events = add(events, printed(job.jobId, job.rev.id, job.keys), { now: at(2) });
  return { ...job, events };
}

describe("job history: label keys", () => {
  it("a label key is its SKU and copy number, and reads back to both", () => {
    expect(labelKeyOf("FX3-001", 2)).toBe("FX3-001#2");
    expect(parseLabelKey("FX3-001#2")).toEqual({ sku: "FX3-001", copy: 2 });
    expect(parseLabelKey("A#B-1#3")).toEqual({ sku: "A#B-1", copy: 3 });
  });

  it("every label of a plan has its own key", () => {
    const { plan } = freshJob({ count: 3 });
    const found = labelKeysOfPlan(plan);
    expect(found.ok).toBe(true);
    expect(found.keys).toHaveLength(3);
    expect(found.keys.map((k) => parseLabelKey(k).copy).sort()).toEqual([1, 2, 3]);
  });

  it("same local asset copies have unique history keys, not unique scanned codes", () => {
    const queue = [line(fx3, TEMPLATE, 1), line(fx3, TEMPLATE, 1)];
    const found = labelKeysOfPlan(planA4(queue, { cutter: null }));
    expect(found.ok).toBe(true);
    expect(found.keys).toEqual([labelKeyOf(fx3.sku, 1), labelKeyOf(fx3.sku, 1) + ".2"]);
    expect(parseLabelKey(found.keys[1])).toEqual({ sku: fx3.sku, copy: 1 });
    expect(found.warnings).toHaveLength(1);
    const selected = reprintEntriesFor(queue, [found.keys[1]]);
    expect(selected.ok).toBe(true);
    expect(labelKeysOfPlan(planA4(selected.entries, { cutter: null })).keys).toEqual([found.keys[1]]);
  });

  it("keeps occurrence keys across batches and warns about distinct local owners", () => {
    const queue = [line(fx3, TEMPLATE, 1), line(fx3, TEMPLATE, 1)];
    const second = planA4(queue, { cutter: null, maxLabels: 1, batch: 1 });
    expect(labelKeysOfPlan(second).keys).toEqual([labelKeyOf(fx3.sku, 1) + ".2"]);
    const conflict = planA4([queue[0], { ...queue[1], item: { ...fx3, id: "different" } }]);
    expect(conflict.ok).toBe(true);
    expect(conflict.warnings.join(" ")).toContain("Conflicting label identity");
    expect(labelKeysOfPlan(conflict).keys).toEqual([labelKeyOf(fx3.sku, 1), labelKeyOf(fx3.sku, 1) + ".2"]);
    // One asset at two sizes as plain lines remains printable with distinct occurrence keys.
    const mixed = [queue[0], { ...queue[1], templateId: "t3" }];
    const mixedPlan = planA4(mixed, { cutter: null });
    expect(mixedPlan.ok).toBe(true);
    expect(mixedPlan.warnings.join(" ")).toMatch(/more than one size/);
    expect(new Set(labelKeysOfPlan(mixedPlan).keys).size).toBe(2);
    // A reprint of the legacy copy keeps its size and its occurrence key: reprinting plans one copy, not the queue.
    const legacyPicked = reprintEntriesFor(mixed, [labelKeyOf(fx3.sku, 1) + ".2"]);
    expect(legacyPicked.ok).toBe(true);
    expect(legacyPicked.entries[0].templateId).toBe("t3");
    expect(labelKeysOfPlan(planA4(legacyPicked.entries, { cutter: null })).keys).toEqual([
      labelKeyOf(fx3.sku, 1) + ".2",
    ]);
    // Repaired, each size keeps its own copy range, and a reprint picks the size it was printed at.
    const repaired = repairMixedSizeQueue(mixed).queue;
    expect(repaired.map((e) => e.copyOffset)).toEqual([4000, 8000]);
    const repairedPlan = planA4(repaired, { cutter: null });
    expect(repairedPlan.ok).toBe(true);
    // The planner orders the two sizes its own way, so the two keys are compared as a set: each size keeps its key.
    expect(labelKeysOfPlan(repairedPlan).keys.sort()).toEqual([labelKeyOf(fx3.sku, 4001), labelKeyOf(fx3.sku, 8001)]);
    const picked = reprintEntriesFor(repaired, [labelKeyOf(fx3.sku, 8001)]);
    expect(picked.ok).toBe(true);
    expect(picked.entries[0].templateId).toBe("t3");
    expect(labelKeysOfPlan(planA4(picked.entries, { cutter: null })).keys).toEqual([labelKeyOf(fx3.sku, 8001)]);
  });
});

describe("job history: printing", () => {
  it("a print that is cancelled or fails counts nothing", () => {
    const job = freshJob();
    let events = add([], job.rev);
    events = add(events, submit(job.jobId, job.rev.id, job.keys));
    events = add(events, {
      type: "print_cancelled",
      jobId: job.jobId,
      revisionId: job.rev.id,
      labels: job.keys,
    });
    let view = deriveHistory(events);
    expect(view.totals.goodLabels).toBe(0);
    expect(view.totals.awaitingResult).toBe(0);

    events = add(events, submit(job.jobId, job.rev.id, job.keys));
    events = add(events, {
      type: "print_failed",
      jobId: job.jobId,
      revisionId: job.rev.id,
      labels: job.keys,
    });
    view = deriveHistory(events);
    expect(view.totals.goodLabels).toBe(0);
    expect(view.jobs[0].counts.pending).toBe(3);
  });

  it("a label counts as printed only after it was sent and then confirmed", () => {
    const job = freshJob();
    let events = add([], job.rev);
    expect(refusal(events, printed(job.jobId, job.rev.id, job.keys))).toMatch(/was not in the last print sent/);
    events = add(events, submit(job.jobId, job.rev.id, job.keys));
    events = add(events, printed(job.jobId, job.rev.id, job.keys));
    expect(deriveHistory(events).totals.goodLabels).toBe(3);
  });

  it("a confirmation cannot name a label that was not sent", () => {
    const job = freshJob();
    let events = add([], job.rev);
    events = add(events, submit(job.jobId, job.rev.id, [job.keys[0]]));
    expect(refusal(events, printed(job.jobId, job.rev.id, [job.keys[0], job.keys[1]]))).toMatch(
      /was not in the last print sent/
    );
    events = add(events, printed(job.jobId, job.rev.id, [job.keys[0]]));
    expect(deriveHistory(events).totals.goodLabels).toBe(1);
  });

  it("a label already confirmed printed cannot be sent to the printer again", () => {
    const job = printedJob();
    expect(refusal(job.events, submit(job.jobId, job.rev.id, [job.keys[0]]))).toMatch(/already confirmed printed/);
  });

  it("a revision cannot be recorded again while its labels are already printed", () => {
    const job = printedJob();
    const again = revise(job.plan, job.queue, { geometryHash: H2 });
    expect(refusal(job.events, again)).toMatch(/already confirmed printed/);
  });

  it("a print that is only sent counts as awaiting a result, not as printed", () => {
    const job = freshJob();
    const events = add(add([], job.rev), submit(job.jobId, job.rev.id, job.keys));
    const view = deriveHistory(events);
    expect(view.totals.awaitingResult).toBe(3);
    expect(view.totals.goodLabels).toBe(0);
    expect(view.jobs[0].stage).toBe("print submitted");
  });
});

describe("job history: reprints", () => {
  it("a reprint spoils the old sticker, and its new print counts once", () => {
    const job = printedJob();
    const reprintJobId = nextReprintJobId(job.events, job.jobId);
    expect(reprintJobId).toBe(`${job.jobId}-R1`);
    let events = add(job.events, {
      type: "reprint_requested",
      jobId: job.jobId,
      labels: [job.keys[1]],
      reason: "Label tore in the cutter",
      data: { reprintJobId },
    });
    let view = deriveHistory(events);
    expect(view.totals.spoiledLabels).toBe(1);
    expect(view.totals.goodLabels).toBe(2);

    const re = reprintEntriesFor(job.queue, [job.keys[1]]);
    expect(re.ok).toBe(true);
    const reprint = planA4(re.entries, { cutter: null, jobId: reprintJobId });
    expect(reprint.jobId).toBe(reprintJobId);
    expect(keysOf(reprint)).toEqual([job.keys[1]]);
    const reRev = revise(reprint, re.entries, { parentJobId: job.jobId });
    events = add(events, reRev);
    events = add(events, submit(reprintJobId, reRev.id, [job.keys[1]]));
    events = add(events, printed(reprintJobId, reRev.id, [job.keys[1]]));

    view = deriveHistory(events);
    expect(view.totals.goodLabels).toBe(3);
    expect(view.totals.spoiledLabels).toBe(0);
    const reJob = view.jobs.find((j) => j.jobId === reprintJobId);
    expect(reJob.parentJobId).toBe(job.jobId);
    expect(reJob.stage).toBe("printed");
    expect(view.jobs.find((j) => j.jobId === job.jobId).reprints).toHaveLength(1);
  });

  it("a reprint needs a reason", () => {
    const job = printedJob();
    const reprintJobId = nextReprintJobId(job.events, job.jobId);
    expect(
      refusal(job.events, {
        type: "reprint_requested",
        jobId: job.jobId,
        labels: [job.keys[0]],
        reason: "  ",
        data: { reprintJobId },
      })
    ).toMatch(/needs a reason/);
  });

  it("only a label confirmed printed can be reprinted", () => {
    const job = freshJob();
    const events = add([], job.rev);
    expect(
      refusal(events, {
        type: "reprint_requested",
        jobId: job.jobId,
        labels: [job.keys[0]],
        reason: "Lost",
        data: { reprintJobId: `${job.jobId}-R1` },
      })
    ).toMatch(/not confirmed printed/);
  });

  it("a reprint job ID is used once, and the next reprint is numbered after it", () => {
    const job = printedJob();
    const first = `${job.jobId}-R1`;
    const events = add(job.events, {
      type: "reprint_requested",
      jobId: job.jobId,
      labels: [job.keys[0]],
      reason: "Lost",
      data: { reprintJobId: first },
    });
    expect(nextReprintJobId(events, job.jobId)).toBe(`${job.jobId}-R2`);
    expect(
      refusal(events, {
        type: "reprint_requested",
        jobId: job.jobId,
        labels: [job.keys[1]],
        reason: "Again",
        data: { reprintJobId: first },
      })
    ).toMatch(/already used/);
  });

  it("a reprint job ID reserved by one job cannot start the job of another", () => {
    const job = printedJob();
    const reprintJobId = `${job.jobId}-R1`;
    const events = add(job.events, {
      type: "reprint_requested",
      jobId: job.jobId,
      labels: [job.keys[0]],
      reason: "Lost",
      data: { reprintJobId },
    });
    const strayQueue = [line(lens, TEMPLATE, 1)];
    const stray = revise(planA4(strayQueue, { cutter: null, jobId: reprintJobId }), strayQueue);
    expect(refusal(events, stray)).toMatch(/reserved for a reprint of another job/);
  });

  it("reprint job IDs are numbered after their parent, and a bad parent gets none", () => {
    expect(nextReprintJobId([], "J-20261209-abc123")).toBe("J-20261209-abc123-R1");
    expect(nextReprintJobId([], "not valid!")).toBeNull();
  });

  it("a reprint keeps the SKU and copy number of each label it reprints", () => {
    const queue = [line(fx3, TEMPLATE, 3), line(lens, TEMPLATE, 2)];
    const plan = planA4(queue, { cutter: null });
    const keys = keysOf(plan);
    const chosen = [keys[3], keys[0]];
    const re = reprintEntriesFor(queue, chosen);
    expect(re.ok).toBe(true);
    const reprint = planA4(re.entries, { cutter: null, jobId: "J-20261209-redo01-R1" });
    expect(reprint.jobId).toBe("J-20261209-redo01-R1");
    expect(keysOf(reprint).sort()).toEqual([...chosen].sort());
  });

  it("a reprint refuses a label the saved queue does not make", () => {
    const re = reprintEntriesFor([line(fx3, TEMPLATE, 2)], ["NOPE-1#9"]);
    expect(re.ok).toBe(false);
    expect(re.errors[0]).toMatch(/not in the saved queue/);
  });
});

describe("job history: cut, verify and apply", () => {
  it("a cut can only be confirmed on a revision that has a cutter", () => {
    const job = printedJob({ cutter: false });
    expect(
      refusal(job.events, {
        type: "cut_confirmed",
        jobId: job.jobId,
        revisionId: job.rev.id,
        labels: job.keys,
      })
    ).toMatch(/no cut/);
  });

  it("a label cannot be cut, verified or applied before it is printed", () => {
    const job = freshJob({ cutter: true });
    const events = add([], job.rev);
    expect(
      refusal(events, {
        type: "cut_confirmed",
        jobId: job.jobId,
        revisionId: job.rev.id,
        labels: job.keys,
      })
    ).toMatch(/not ready for this step/);
  });

  it("a job moves from printed to cut, verified and applied, and its stage follows", () => {
    const job = printedJob({ cutter: true });
    expect(deriveHistory(job.events).jobs[0].stage).toBe("printed");
    let events = add(job.events, {
      type: "cut_confirmed",
      jobId: job.jobId,
      revisionId: job.rev.id,
      labels: job.keys,
    });
    expect(deriveHistory(events).jobs[0].stage).toBe("cut");
    events = add(events, {
      type: "verified",
      jobId: job.jobId,
      revisionId: job.rev.id,
      labels: job.keys,
    });
    expect(deriveHistory(events).jobs[0].stage).toBe("verified");
    events = add(events, {
      type: "applied",
      jobId: job.jobId,
      revisionId: job.rev.id,
      labels: job.keys,
    });
    const view = deriveHistory(events);
    expect(view.jobs[0].stage).toBe("applied");
    expect(view.totals.goodLabels).toBe(3);
  });
});

describe("job history: revisions", () => {
  it("a second revision with other geometry is numbered on, and the next one follows from the latest", () => {
    const queue = [line(fx3, TEMPLATE, 2)];
    const plan = planA4(queue, { cutter: null });
    const second = revise(plan, queue, { geometryHash: H2 });
    const events = add(add([], revise(plan, queue, { geometryHash: H1 }), { now: at(0) }), second, {
      now: at(1),
    });
    const view = deriveHistory(events);
    const job = view.jobs[0];
    expect(job.revisions.map((r) => r.number)).toEqual([1, 2]);
    expect(job.latestRevisionId).toBe(second.id);
    expect(nextRevision(view, plan.jobId, H2)).toEqual({
      repeat: true,
      revisionId: second.id,
      number: 2,
    });
    expect(nextRevision(view, plan.jobId, H1)).toEqual({
      repeat: false,
      revisionId: null,
      number: 3,
    });
  });

  it("a revision with the latest geometry is refused, so the print reuses it", () => {
    const queue = [line(fx3, TEMPLATE, 2)];
    const plan = planA4(queue, { cutter: null });
    const events = add([], revise(plan, queue, { geometryHash: H1 }), { now: at(0) });
    expect(refusal(events, revise(plan, queue, { geometryHash: H1 }))).toMatch(/already the latest revision/);
  });

  it("a revision records the job's labels, geometry and queue, without very long text", () => {
    const longItem = { ...fx3, photo: `data:image/png;base64,${"A".repeat(3000)}` };
    const queue = [line(longItem, TEMPLATE, 2)];
    const plan = planA4(queue, { cutter: null });
    const draft = revise(plan, queue, { geometryHash: H1 });
    expect(draft.type).toBe("revision_ready");
    expect(draft.jobId).toBe(plan.jobId);
    expect(draft.labels).toEqual(keysOf(plan));
    expect(draft.data.geometryHash).toBe(H1);
    expect(draft.data.labelCount).toBe(2);
    expect(draft.data.queue[0].item.photo).toBeUndefined();
    expect(draft.data.queue[0].item.sku).toBe(fx3.sku);
    expect(draft.data.queue[0].templateId).toBe(TEMPLATE);
  });

  it("records two repeated local stickers separately and can reprint the second saved copy", () => {
    const queue = [line(fx3, TEMPLATE, 1), line(fx3, TEMPLATE, 1)];
    const job = printedJob({ queue });
    expect(deriveHistory(job.events).totals.goodLabels).toBe(2);
    const selected = reprintEntriesFor(job.queue, [job.keys[1]]);
    expect(selected.ok).toBe(true);
    expect(keysOf(planA4(selected.entries, { cutter: null }))).toEqual([job.keys[1]]);
    const forged = selected.entries.map((entry) => ({ ...entry, item: { ...fx3, id: "foreign" } }));
    const revision = revise(planA4(forged, { cutter: null }), forged, { geometryHash: H2 });
    expect(refusal(job.events, revision)).toMatch(/already confirmed|conflicting/);
  });

  it("a later revision that leaves out an unprinted label does not count that label", () => {
    const first = freshJob({ count: 2 });
    let events = add([], first.rev);
    const laterQueue = [line(lens, TEMPLATE, 1)];
    const later = planA4(laterQueue, { cutter: null, jobId: first.jobId });
    events = add(events, revise(later, laterQueue, { geometryHash: H2 }));
    const job = deriveHistory(events).jobs[0];
    expect(job.counts.labels).toBe(1);
    expect(job.revisions.map((r) => r.number)).toEqual([1, 2]);
  });
});

describe("job history: the view and saved events", () => {
  it("a damaged event is skipped on load and counted, and saving keeps it", () => {
    const job = printedJob();
    const damaged = {
      id: "ev-damaged",
      type: "note",
      jobId: "not a job id!",
      at: "2026-12-09T10:00:00.000Z",
    };
    const loaded = normalizeHistory({ events: [...job.events, damaged, "junk"] });
    expect(loaded.skipped).toBe(2);
    expect(loaded.events).toHaveLength(job.events.length);
    const saved = add([...job.events, damaged], {
      type: "note",
      jobId: job.jobId,
      note: "Checked on the bench",
    });
    expect(saved.some((e) => e.id === "ev-damaged")).toBe(true);
  });

  it("stored events keep their order, and a repeated id is kept once", () => {
    const job = printedJob();
    expect(storedEvents([...job.events, job.events[0]]).map((e) => e.id)).toEqual(job.events.map((e) => e.id));
  });

  it("a history written by a newer version is flagged, and a current one is not", () => {
    expect(historyVersionProblem({ version: JOB_HISTORY_VERSION })).toBeNull();
    expect(historyVersionProblem({})).toBeNull();
    expect(historyVersionProblem({ version: JOB_HISTORY_VERSION + 1 })).toMatch(/newer version/);
    expect(historyVersionProblem({ version: 0 })).toMatch(/unknown format/);
  });

  it("events written in the same moment keep their order", () => {
    const job = freshJob({ count: 1 });
    const same = at(5);
    let events = add([], job.rev, { now: same });
    events = add(events, submit(job.jobId, job.rev.id, job.keys), { now: same });
    events = add(events, printed(job.jobId, job.rev.id, job.keys), { now: same });
    expect(deriveHistory(events).totals.goodLabels).toBe(1);
  });

  it("a later event is stamped after the last one, even if the clock has gone back", () => {
    const job = freshJob({ count: 1 });
    let events = add([], job.rev, { now: at(50) });
    events = add(events, submit(job.jobId, job.rev.id, job.keys), { now: at(10) });
    const [revision, sent] = events;
    expect(Date.parse(sent.at) > Date.parse(revision.at)).toBe(true);
  });

  it("a backup round trip gives the same totals", () => {
    const job = printedJob({ cutter: true });
    const restored = JSON.parse(JSON.stringify({ version: JOB_HISTORY_VERSION, events: job.events }));
    expect(deriveHistory(restored.events).totals).toEqual(deriveHistory(job.events).totals);
  });

  it("a note is kept on its job", () => {
    const job = printedJob();
    const events = add(job.events, {
      type: "note",
      jobId: job.jobId,
      note: "Gear checked on the bench",
    });
    expect(deriveHistory(events).jobs[0].notes).toHaveLength(1);
  });
});

describe("job history: merging devices", () => {
  it("merging is order-free, and merging again changes nothing", () => {
    const queue = [line(fx3, TEMPLATE, 2)];
    const plan = planA4(queue, { cutter: null });
    const [k1, k2] = keysOf(plan);
    const rev = revise(plan, queue);
    const base = add([], rev, { now: at(0) });
    // Two devices start from the same history. Each prints and confirms a different label.
    const a = add(add(base, submit(plan.jobId, rev.id, [k1]), { now: at(10) }), printed(plan.jobId, rev.id, [k1]), {
      now: at(11),
    });
    const b = add(add(base, submit(plan.jobId, rev.id, [k2]), { now: at(20) }), printed(plan.jobId, rev.id, [k2]), {
      now: at(21),
    });
    const ab = mergeHistories({ events: a }, { events: b });
    const ba = mergeHistories({ events: b }, { events: a });
    expect(deriveHistory(ab.events).totals).toEqual(deriveHistory(ba.events).totals);
    expect(deriveHistory(ab.events).totals.goodLabels).toBe(2);
    const again = mergeHistories(ab, { events: a });
    expect(again.events).toHaveLength(ab.events.length);
    expect(again.refused).toBe(0);
  });

  it("two devices confirming the same label count it once, and the second confirmation is refused", () => {
    const queue = [line(fx3, TEMPLATE, 2)];
    const plan = planA4(queue, { cutter: null });
    const [k1] = keysOf(plan);
    const rev = revise(plan, queue);
    const base = add([], rev, { now: at(0) });
    const a = add(add(base, submit(plan.jobId, rev.id, [k1]), { now: at(10) }), printed(plan.jobId, rev.id, [k1]), {
      now: at(11),
    });
    const b = add(add(base, submit(plan.jobId, rev.id, [k1]), { now: at(20) }), printed(plan.jobId, rev.id, [k1]), {
      now: at(21),
    });
    const view = deriveHistory(mergeHistories({ events: a }, { events: b }).events);
    expect(view.totals.goodLabels).toBe(1);
    expect(view.rejected).toHaveLength(2);
  });

  it("a received event too large to be valid is refused and counted", () => {
    const big = {
      id: "ev-big",
      type: "note",
      jobId: "J-1",
      at: "2026-12-09T10:00:00.000Z",
      note: "x",
      data: { pad: "a".repeat(HISTORY_LIMITS.eventChars) },
    };
    const merged = mergeHistories({ events: [] }, { events: [big] });
    expect(merged.refused).toBe(1);
    expect(merged.events).toHaveLength(0);
  });
});

describe("job history: limits", () => {
  it("a note longer than the limit is refused", () => {
    const job = printedJob();
    expect(
      refusal(job.events, {
        type: "note",
        jobId: job.jobId,
        note: "x".repeat(HISTORY_LIMITS.noteChars + 1),
      })
    ).toMatch(/Notes are limited/);
  });

  it("an event naming more labels than one event may hold is refused", () => {
    const job = printedJob();
    const labels = Array.from({ length: HISTORY_LIMITS.labelsPerEvent + 1 }, (_, i) => `SKU-${i}#1`);
    expect(refusal(job.events, submit(job.jobId, job.rev.id, labels))).toMatch(/can hold at most/);
  });

  it("a history that is full refuses more events", () => {
    const limits = { ...HISTORY_LIMITS, events: 2 };
    const job = freshJob({ count: 1 });
    let events = add([], job.rev, { limits });
    events = add(events, { type: "note", jobId: job.jobId, note: "one" }, { limits });
    expect(refusal(events, { type: "note", jobId: job.jobId, note: "two" }, { limits })).toMatch(/history is full/);
  });

  it("a batch of events is all or nothing", () => {
    const job = printedJob();
    const bad = appendHistoryEvents(job.events, [
      { type: "note", jobId: job.jobId, note: "fine" },
      { type: "printed", jobId: job.jobId, revisionId: job.rev.id, labels: [] },
    ]);
    expect(bad.ok).toBe(false);
    expect(bad.events).toBeNull();
    const good = appendHistoryEvents(job.events, [
      { type: "note", jobId: job.jobId, note: "first" },
      { type: "note", jobId: job.jobId, note: "second" },
    ]);
    expect(good.ok).toBe(true);
    expect(good.ids).toHaveLength(2);
    expect(deriveHistory(good.events).jobs[0].notes).toHaveLength(2);
  });

  it("the labels a confirmation step can take follow the stage of the job", () => {
    const job = printedJob({ cutter: true });
    const before = deriveHistory(job.events);
    expect(labelsForStep(before, job.jobId, "cut_confirmed")).toEqual([...job.keys].sort());
    expect(labelsForStep(before, job.jobId, "verified")).toHaveLength(3);
    expect(labelsForStep(before, job.jobId, "applied")).toHaveLength(3);
    const cut = add(job.events, {
      type: "cut_confirmed",
      jobId: job.jobId,
      revisionId: job.rev.id,
      labels: job.keys,
    });
    const after = deriveHistory(cut);
    expect(labelsForStep(after, job.jobId, "cut_confirmed")).toEqual([]);
    expect(labelsForStep(after, job.jobId, "verified")).toHaveLength(3);
    expect(labelsForStep(after, "J-unknown", "verified")).toEqual([]);
  });

  it("the same event id twice is one event", () => {
    const job = printedJob();
    const draft = { id: "ev-note-once", type: "note", jobId: job.jobId, note: "once" };
    const once = add(job.events, draft);
    const twice = appendHistoryEvent(once, draft);
    expect(twice.ok).toBe(true);
    expect(twice.duplicate).toBe(true);
    expect(twice.events).toHaveLength(once.length);
  });
});

describe("job history: failed prints", () => {
  it("a failed print is kept on the view until its labels are sent again", () => {
    const job = freshJob({ count: 2 });
    let events = add([], job.rev, { now: at(0) });
    events = add(events, submit(job.jobId, job.rev.id, job.keys), { now: at(1) });
    events = add(
      events,
      { type: "print_failed", jobId: job.jobId, revisionId: job.rev.id, labels: [job.keys[0]] },
      { now: at(2) }
    );
    let view = deriveHistory(events);
    expect(view.failures.has(job.keys[0])).toBe(true);
    expect(view.failures.has(job.keys[1])).toBe(false);
    expect(view.totals.goodLabels).toBe(0);

    events = add(events, submit(job.jobId, job.rev.id, [job.keys[0]]), { now: at(3) });
    view = deriveHistory(events);
    expect(view.failures.has(job.keys[0])).toBe(false);
  });

  it("a cancelled print is not a failure", () => {
    const job = freshJob({ count: 2 });
    let events = add([], job.rev, { now: at(0) });
    events = add(events, submit(job.jobId, job.rev.id, job.keys), { now: at(1) });
    events = add(
      events,
      { type: "print_cancelled", jobId: job.jobId, revisionId: job.rev.id, labels: job.keys },
      { now: at(2) }
    );
    expect(deriveHistory(events).failures.size).toBe(0);
  });
});

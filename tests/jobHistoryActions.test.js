import { describe, it, expect } from "vitest";
import {
  awaitingGroups,
  bundleDrafts,
  exportDrafts,
  labelText,
  noteDrafts,
  paperText,
  printDrafts,
  printReadiness,
  printEndDrafts,
  recordInSavedHistory,
  reprintRequest,
  resultDrafts,
  revisionDrafts,
  savedHistoryProblem,
  spoiledReprint,
  stepDrafts,
} from "../src/utils/jobHistoryActions.js";
import { JOB_HISTORY_VERSION, appendHistoryEvents, deriveHistory, labelKeysOfPlan } from "../src/utils/jobHistory.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { cutterSpacing } from "../src/utils/cutterUtils.js";
import { bundleGeometryHash } from "../src/utils/jobBundle.js";

// Every fixture is synthetic: plans come from the real planner, and nothing is printed.
const TEMPLATE = "t2x"; // 51 x 25 mm equipment tag
const H1 = "a1".repeat(32); // geometry hashes are 64 lower-case hex characters
const H2 = "b2".repeat(32);
const SHA = "c3".repeat(32);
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

// A planned job of `count` labels, with its keys. A cutter job uses the planner's cutter spacing.
function jobOf({ cutter = false, count = 3, queue = [line(fx3, TEMPLATE, count)] } = {}) {
  const plan = planA4(queue, cutter ? {} : { cutter: null });
  return { queue, plan, cutter, jobId: plan.jobId, keys: keysOf(plan) };
}

// The builder context for one job: the same plan, queue and geometry unless a test changes them.
function ctxOf(job, extra = {}) {
  return {
    plan: job.plan,
    geometryHash: H1,
    queue: job.queue,
    keys: job.keys,
    cutter: job.cutter,
    ...extra,
  };
}

// Applies drafts to a history, or throws with the refusal, so the happy path reads plainly.
function apply(events, drafts) {
  const r = appendHistoryEvents(events, drafts);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.events;
}

// The events of a job whose labels were sent to the printer and then confirmed printed.
function printedEvents(job, extra = {}) {
  let events = apply([], printDrafts(deriveHistory([]), ctxOf(job, extra)).drafts);
  events = apply(events, resultDrafts(deriveHistory(events), "printed").drafts);
  return events;
}

// A history store in memory, with the same load and save the screens use. `fault` makes a read or a write fail.
function memoryStore(value = null, fault = {}) {
  const box = { value, saves: 0, ...fault };
  return {
    box,
    load: async () =>
      box.failLoad ? { ok: false, value: null, error: box.failLoad } : { ok: true, value: box.value, error: null },
    save: async (data) => {
      box.saves += 1;
      if (box.failSave) return { ok: false, error: box.failSave };
      box.value = data;
      return { ok: true, error: null };
    },
  };
}

describe("older placement-order repeat history", () => {
  it("keeps saved events and counts, holds ambiguous keys, and permits unrelated prints", async () => {
    // Two copies of one label. Older history gives a second copy the same ambiguous keys (#1 and #1.2) that
    // two sizes of one asset gave; that legacy two-size form is refused until it is repaired.
    const queue = [line(fx3, TEMPLATE, 1), line(fx3, TEMPLATE, 1)];
    const job = jobOf({ queue });
    const events = printedEvents(job).map((event) => {
      if (event.type !== "revision_ready") return event;
      const data = { ...event.data };
      delete data.repeatIdentityVersion;
      return { ...event, data };
    });
    const store = memoryStore({ version: JOB_HISTORY_VERSION, events });
    const view = deriveHistory(events);
    expect(view.totals.goodLabels).toBe(2);
    expect(view.rejected).toHaveLength(0);
    expect(printReadiness(events, view, ctxOf(job, { allowLocalRepeat: true })).error).toMatch(/older repeat history/);
    expect(reprintRequest(view, events, job.jobId, [job.keys[1]], "replace").errors[0]).toMatch(/older repeat history/);
    const refused = await recordInSavedHistory(store, (current) => stepDrafts(current, job.jobId, "verified"));
    expect(refused.ok).toBe(false);
    expect(store.box.saves).toBe(0);
    expect(store.box.value.events).toEqual(events);
    const other = jobOf({ queue: [line(lens, TEMPLATE, 1)] });
    const ready = printReadiness(events, view, ctxOf(other));
    expect(ready.ok).toBe(true);
  });
});

describe("job history actions: printing", () => {
  it("printing records the revision and the submission together", () => {
    const job = jobOf();
    const made = printDrafts(deriveHistory([]), ctxOf(job));
    expect(made.drafts.map((d) => d.type)).toEqual(["revision_ready", "print_submitted"]);
    expect(made.result.number).toBe(1);
    const view = deriveHistory(apply([], made.drafts));
    expect(view.totals.awaitingResult).toBe(3);
    expect(view.totals.goodLabels).toBe(0);
  });

  it("a submitted print counts nothing until the operator confirms it", () => {
    const job = jobOf();
    let events = apply([], printDrafts(deriveHistory([]), ctxOf(job)).drafts);
    expect(deriveHistory(events).jobs[0].counts.good).toBe(0);
    events = apply(events, resultDrafts(deriveHistory(events), "printed").drafts);
    const view = deriveHistory(events);
    expect(view.jobs[0].counts.good).toBe(3);
    expect(view.jobs[0].stage).toBe("printed");
  });

  it("a cancelled print frees its labels, and printing again reuses the same revision", () => {
    const job = jobOf();
    const first = printDrafts(deriveHistory([]), ctxOf(job));
    let events = apply([], first.drafts);
    events = apply(events, printEndDrafts(job.jobId, first.result.revisionId, job.keys, "print_cancelled").drafts);
    expect(deriveHistory(events).totals.awaitingResult).toBe(0);
    const again = printDrafts(deriveHistory(events), ctxOf(job));
    expect(again.drafts.map((d) => d.type)).toEqual(["print_submitted"]);
    expect(again.result.revisionId).toBe(first.result.revisionId);
  });

  it("a partial confirmation counts only the labels chosen", () => {
    const job = jobOf();
    let events = apply([], printDrafts(deriveHistory([]), ctxOf(job)).drafts);
    events = apply(events, resultDrafts(deriveHistory(events), "printed", [job.keys[0]]).drafts);
    const view = deriveHistory(events);
    expect(view.totals.goodLabels).toBe(1);
    expect(view.totals.awaitingResult).toBe(2);
  });

  it("a label already confirmed printed is refused for a new print, and nothing is saved", async () => {
    const job = jobOf();
    const store = memoryStore();
    await recordInSavedHistory(store, (v) => printDrafts(v, ctxOf(job)));
    await recordInSavedHistory(store, (v) => resultDrafts(v, "printed"));
    const saves = store.box.saves;
    const refused = await recordInSavedHistory(store, (v) => printDrafts(v, ctxOf(job, { geometryHash: H2 })));
    expect(refused.ok).toBe(false);
    expect(refused.errors[0]).toMatch(/already confirmed printed/);
    expect(store.box.saves).toBe(saves);
  });

  it("a change to the settings a print used makes a new revision of the same geometry", () => {
    const job = jobOf();
    const first = exportDrafts(deriveHistory([]), ctxOf(job, { settingsHash: "s1" }));
    const events = apply([], first.drafts);
    const changed = revisionDrafts(deriveHistory(events), ctxOf(job, { settingsHash: "s2" }));
    expect(changed.drafts.length).toBe(1);
    expect(changed.number).toBe(2);
    const same = revisionDrafts(deriveHistory(events), ctxOf(job, { settingsHash: "s1" }));
    expect(same.drafts.length).toBe(0);
    expect(same.revisionId).toBe(first.result.revisionId);
  });

  it("a print waiting for its result is listed by job and revision", () => {
    const job = jobOf();
    const events = apply([], printDrafts(deriveHistory([]), ctxOf(job)).drafts);
    const groups = awaitingGroups(deriveHistory(events));
    expect(groups.length).toBe(1);
    expect(groups[0].labels).toEqual([...job.keys].sort());
  });
});

describe("job history actions: exports", () => {
  it("an export records its revision, then the bundle's checksum and size", () => {
    const job = jobOf();
    const made = exportDrafts(deriveHistory([]), ctxOf(job));
    let events = apply([], made.drafts);
    const record = { name: "babin-bundle-job-r1.zip", sha256: SHA, bytes: 4096 };
    events = apply(events, bundleDrafts(job.jobId, made.result.revisionId, record).drafts);
    const rev = deriveHistory(events).revisions.get(made.result.revisionId);
    expect(rev.bundles.length).toBe(1);
    expect(rev.bundles[0].sha256).toBe(SHA);
    expect(rev.bundles[0].bytes).toBe(4096);
  });

  it("a bundle record with a bad checksum is refused", () => {
    const job = jobOf();
    const made = exportDrafts(deriveHistory([]), ctxOf(job));
    const events = apply([], made.drafts);
    const drafts = bundleDrafts(job.jobId, made.result.revisionId, {
      name: "b.zip",
      sha256: "not-a-checksum",
      bytes: 1,
    });
    const bad = appendHistoryEvents(events, drafts.drafts);
    expect(bad.ok).toBe(false);
    expect(bad.errors[0]).toMatch(/valid checksum/);
  });

  it("a job bundle's geometry hash is 64 lower-case hex characters", () => {
    expect(bundleGeometryHash(jobOf().plan, { cutterOn: false })).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("job history actions: steps, notes and labels", () => {
  it("a cut cannot be confirmed for a job whose revision has no cutter", () => {
    const job = jobOf();
    const events = printedEvents(job);
    expect(stepDrafts(deriveHistory(events), job.jobId, "cut_confirmed").errors[0]).toMatch(/no cut/);
  });

  it("a cut is confirmed for the printed labels of a cutter job, grouped by revision", () => {
    const job = jobOf({ cutter: true });
    let events = printedEvents(job);
    const step = stepDrafts(deriveHistory(events), job.jobId, "cut_confirmed");
    expect(step.drafts.length).toBe(1);
    expect(step.drafts[0].labels).toEqual([...job.keys].sort());
    events = apply(events, step.drafts);
    expect(deriveHistory(events).jobs[0].counts.cut).toBe(3);
  });

  it("a step with no label ready says what is missing", () => {
    const job = jobOf();
    const events = apply([], printDrafts(deriveHistory([]), ctxOf(job)).drafts);
    expect(stepDrafts(deriveHistory(events), job.jobId, "verified").errors[0]).toMatch(/waiting to be verified/);
  });

  it("a note needs text, and is kept on its job", () => {
    const job = jobOf();
    const events = printedEvents(job);
    expect(noteDrafts(deriveHistory(events), job.jobId, "  ").errors[0]).toMatch(/Write the note/);
    const kept = apply(events, noteDrafts(deriveHistory(events), job.jobId, "Ticket 12").drafts);
    expect(deriveHistory(kept).jobs[0].notes[0].text).toBe("Ticket 12");
  });

  it("labels and paper formats read as people say them", () => {
    expect(labelText("FX3-001#2")).toBe("FX3-001, copy 2");
    expect(paperText("Roll")).toBe("thermal roll");
    expect(paperText("A4")).toBe("A4 sheet");
  });
});

describe("job history actions: reprints", () => {
  it("a reprint needs a reason", () => {
    const job = jobOf();
    const events = printedEvents(job);
    expect(reprintRequest(deriveHistory(events), events, job.jobId, [job.keys[0]], "   ").errors[0]).toMatch(/reason/);
  });

  it("a reprint prints the same SKU and copy number again, under the next reprint id", () => {
    const job = jobOf();
    const events = printedEvents(job);
    const r = reprintRequest(deriveHistory(events), events, job.jobId, [job.keys[1]], "smudged");
    expect(r.drafts.length).toBe(1);
    expect(r.result.reprintJobId).toBe(`${job.jobId}-R1`);
    const plan = planA4(r.result.queue, { cutter: null, jobId: r.result.reprintJobId });
    expect(plan.jobId).toBe(r.result.reprintJobId);
    expect(keysOf(plan)).toEqual([job.keys[1]]);
  });

  it("a second reprint of the same job is -R2", () => {
    const job = jobOf();
    let events = printedEvents(job);
    events = apply(events, reprintRequest(deriveHistory(events), events, job.jobId, [job.keys[0]], "torn").drafts);
    const second = reprintRequest(deriveHistory(events), events, job.jobId, [job.keys[1]], "wrong text");
    expect(second.result.reprintJobId).toBe(`${job.jobId}-R2`);
  });

  it("spoiled labels print again without a new request, under a free reprint id", () => {
    const job = jobOf();
    let events = printedEvents(job);
    events = apply(events, reprintRequest(deriveHistory(events), events, job.jobId, [job.keys[0]], "torn").drafts);
    const again = spoiledReprint(deriveHistory(events), events, job.jobId);
    expect(again.drafts.length).toBe(0);
    expect(again.result.keys).toEqual([job.keys[0]]);
    expect(again.result.reprintJobId).toBe(`${job.jobId}-R2`);
  });

  it("a job with no spoiled label has nothing to print again", () => {
    const job = jobOf();
    const events = printedEvents(job);
    expect(spoiledReprint(deriveHistory(events), events, job.jobId).errors[0]).toMatch(
      /No label of this job is spoiled/
    );
  });

  it("a label that was not confirmed printed cannot be reprinted, and the history says why", async () => {
    const job = jobOf();
    const store = memoryStore();
    await recordInSavedHistory(store, (v) => printDrafts(v, ctxOf(job)));
    const r = await recordInSavedHistory(store, (v, events) =>
      reprintRequest(v, events, job.jobId, [job.keys[0]], "smudged")
    );
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/not confirmed printed/);
  });
});

describe("job history actions: saving", () => {
  it("a change is saved once, in the current history version", async () => {
    const job = jobOf();
    const store = memoryStore();
    const done = await recordInSavedHistory(store, (v) => printDrafts(v, ctxOf(job)));
    expect(done.ok).toBe(true);
    expect(done.ids.length).toBe(2);
    expect(store.box.saves).toBe(1);
    expect(store.box.value.version).toBe(JOB_HISTORY_VERSION);
    expect(store.box.value.events.length).toBe(2);
  });

  it("an unreadable saved history records nothing", async () => {
    const store = memoryStore(null, { failLoad: "The saved job history could not be read." });
    const done = await recordInSavedHistory(store, (v) => printDrafts(v, ctxOf(jobOf())));
    expect(done.ok).toBe(false);
    expect(done.errors[0]).toMatch(/could not be read/);
    expect(store.box.saves).toBe(0);
  });

  it("a history from a newer version is refused and left as it is", async () => {
    const newer = { version: JOB_HISTORY_VERSION + 1, events: [] };
    const store = memoryStore(newer);
    const done = await recordInSavedHistory(store, (v) => printDrafts(v, ctxOf(jobOf())));
    expect(done.ok).toBe(false);
    expect(done.errors[0]).toMatch(/newer version/);
    expect(store.box.saves).toBe(0);
    expect(store.box.value).toEqual(newer);
  });

  it("a saved history in an unknown shape is refused", async () => {
    const store = memoryStore("not a history");
    const done = await recordInSavedHistory(store, () => ({ drafts: [] }));
    expect(done.errors[0]).toMatch(/unknown format/);
    expect(savedHistoryProblem(null)).toBe(null);
  });

  it("a refused draft saves nothing", async () => {
    const store = memoryStore();
    const done = await recordInSavedHistory(store, () => ({
      errors: ["That is not allowed yet."],
    }));
    expect(done.ok).toBe(false);
    expect(done.errors).toEqual(["That is not allowed yet."]);
    expect(store.box.saves).toBe(0);
  });

  it("a failed save is reported as a list of errors", async () => {
    const store = memoryStore(null, { failSave: "Storage is full." });
    const done = await recordInSavedHistory(store, (v) => printDrafts(v, ctxOf(jobOf())));
    expect(done.ok).toBe(false);
    expect(Array.isArray(done.errors)).toBe(true);
    expect(done.errors[0]).toBe("Storage is full.");
  });

  it("events this version cannot read stay in the saved history", async () => {
    const later = {
      id: "ev-from-a-later-version",
      type: "a-later-event",
      jobId: "J-LATER",
      at: "2027-01-01T00:00:00.000Z",
    };
    const store = memoryStore({ version: JOB_HISTORY_VERSION, events: [later] });
    const done = await recordInSavedHistory(store, (v) => printDrafts(v, ctxOf(jobOf())));
    expect(done.ok).toBe(true);
    expect(store.box.value.events.length).toBe(3);
    expect(store.box.value.events[0]).toEqual(later);
  });
});

it("blocks repeat dispatch while waiting for the same revision and permits retry after cancellation", () => {
  const job = jobOf(),
    ctx = ctxOf(job),
    first = printDrafts(deriveHistory([]), ctx);
  let events = apply([], first.drafts);
  expect(printReadiness(events, deriveHistory(events), ctx).ok).toBe(false);
  expect(printDrafts(deriveHistory(events), ctx).errors[0]).toContain("waiting");
  events = apply(events, printEndDrafts(job.jobId, first.result.revisionId, job.keys, "print_cancelled").drafts);
  expect(printReadiness(events, deriveHistory(events), ctx).ok).toBe(true);
});

it("queue warning allows already-confirmed local prints, keeps the old status on cancellation, and audits a successful repeat", () => {
  const job = jobOf({ count: 1 }),
    ctx = ctxOf(job, { allowLocalRepeat: true });
  let events = printedEvents(job);
  const key = job.keys[0];
  events = apply(events, stepDrafts(deriveHistory(events), job.jobId, "applied").drafts);
  const before = deriveHistory(events).labels.get(key);
  const ready = printReadiness(events, deriveHistory(events), ctx);
  expect(ready.ok).toBe(true);
  expect(ready.warnings).toEqual([key]);
  let again = printDrafts(deriveHistory(events), ctx);
  events = apply(events, again.drafts);
  expect(deriveHistory(events).labels.get(key).status).toBe("applied");
  events = apply(events, printEndDrafts(job.jobId, again.result.revisionId, [key], "print_cancelled").drafts);
  expect(deriveHistory(events).labels.get(key).printedAt).toBe(before.printedAt);
  expect(deriveHistory(events).labels.get(key).status).toBe("applied");
  again = printDrafts(deriveHistory(events), ctx);
  events = apply(events, again.drafts);
  events = apply(events, resultDrafts(deriveHistory(events), "printed", [key]).drafts);
  expect(deriveHistory(events).labels.get(key).status).toBe("printed");
  expect(deriveHistory(events).labels.get(key).printedAt).not.toBe(before.printedAt);
  expect(events.filter((e) => e.type === "printed")).toHaveLength(2);
});
it("prints a conflicting local owner with a new occurrence without replacing the earlier record", () => {
  const oldJob = jobOf({ count: 1 });
  let events = printedEvents(oldJob);
  const key = oldJob.keys[0];
  const before = deriveHistory(events).labels.get(key);
  const job = jobOf({ queue: [line({ ...fx3, id: "another-local-owner" }, TEMPLATE, 1)] });
  const ctx = ctxOf(job, { allowLocalRepeat: true });
  expect(printReadiness(events, deriveHistory(events), ctx).ok).toBe(true);
  let made = printDrafts(deriveHistory(events), ctx);
  expect(made.result.keys).toEqual([key + ".2"]);
  events = apply(events, made.drafts);
  events = apply(
    events,
    printEndDrafts(job.jobId, made.result.revisionId, made.result.keys, "print_cancelled").drafts
  );
  expect(deriveHistory(events).labels.get(key).printedIn).toBe(before.printedIn);
  made = printDrafts(deriveHistory(events), ctx);
  events = apply(events, made.drafts);
  events = apply(events, resultDrafts(deriveHistory(events), "printed", made.result.keys).drafts);
  const view = deriveHistory(events);
  expect(view.labels.get(key).printedIn).toBe(before.printedIn);
  expect(view.labels.get(made.result.keys[0]).status).toBe("printed");
  expect(view.totals.goodLabels).toBe(2);
});

it("does not permit the warning-only local route to bypass Rental OS receipt reprint rules", () => {
  const unit = {
    id: "os-unit:unit1",
    osUnitId: "unit1",
    osProductId: "product1",
    osAssetTag: "UNIT-001",
    productCode: "PRODUCT-1",
    sku: "UNIT-001",
    name: "OS unit",
    category: "Camera",
  };
  const job = jobOf({ queue: [line(unit, TEMPLATE, 1)] }),
    ctx = ctxOf(job, { allowLocalRepeat: true });
  const events = printedEvents(job);
  expect(printReadiness(events, deriveHistory(events), ctx).ok).toBe(false);
});

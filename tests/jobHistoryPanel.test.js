import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AwaitingPrints, JobHistoryPanel, ReprintNotice } from "../src/components/print/JobHistoryPanel.jsx";
import { appendHistoryEvents, deriveHistory, labelKeysOfPlan } from "../src/utils/jobHistory.js";
import { printDrafts, resultDrafts } from "../src/utils/jobHistoryActions.js";
import { planJob } from "../src/utils/jobPlanner.js";

// The panel is rendered to markup only: the clicks are covered by the builder tests, and the screens by the app.
const h = React.createElement;
const markup = (element) => renderToStaticMarkup(element);
const noop = () => {};
const TEMPLATE = "t2x";
const H1 = "a1".repeat(32);
const fixedNow = new Date("2026-12-09T10:00:00Z");
const fx3 = { id: "i1", sku: "CAM-FX3-01", name: "Sony FX3", category: "Camera" };

// A planned job of three labels of one SKU, not yet printed.
function planned() {
  const queue = [
    {
      item: fx3,
      templateId: TEMPLATE,
      qty: 3,
      sequenceConfig: { enabled: true },
      options: { theme: "light", codeType: "qr" },
    },
  ];
  const plan = planJob(queue, { paperSize: "A4", items: [fx3], now: fixedNow, cutter: null });
  return { queue, plan, keys: labelKeysOfPlan(plan).keys };
}

// The events of that job after it was sent to the printer, and after the operator confirmed the print.
function printedEvents() {
  const { queue, plan, keys } = planned();
  const ctx = { plan, geometryHash: H1, queue, keys, cutter: false };
  let events = appendHistoryEvents([], printDrafts(deriveHistory([]), ctx).drafts).events;
  events = appendHistoryEvents(events, resultDrafts(deriveHistory(events), "printed").drafts).events;
  return { plan, events };
}

// The same job, sent to the printer and still waiting for its result.
function submittedEvents() {
  const { queue, plan, keys } = planned();
  const ctx = { plan, geometryHash: H1, queue, keys, cutter: false };
  return {
    plan,
    events: appendHistoryEvents([], printDrafts(deriveHistory([]), ctx).drafts).events,
  };
}

// A history view the panel can render, as the screens build it.
function readyWith(events, extra = {}) {
  return {
    status: "ready",
    error: null,
    events,
    view: deriveHistory(events),
    skipped: 0,
    recordAll: async () => ({ ok: true, ids: [], errors: [], result: null, events }),
    ...extra,
  };
}

describe("job history panel", () => {
  it("shows that the history is loading, and why it cannot be read", () => {
    expect(markup(h(JobHistoryPanel, { history: { status: "loading" }, showToast: noop }))).toMatch(
      /Loading the job history/
    );
    const broken = { status: "error", error: "The saved job history could not be read." };
    expect(markup(h(JobHistoryPanel, { history: broken, showToast: noop }))).toMatch(/could not be read/);
  });

  it("says so when no job has been printed or exported", () => {
    const html = markup(h(JobHistoryPanel, { history: readyWith([]), showToast: noop }));
    expect(html).toMatch(/0 jobs/);
    expect(html).toMatch(/No job has been printed or exported yet/);
  });

  it("shows a printed job with its stage and the reprint action", () => {
    const { plan, events } = printedEvents();
    const html = markup(
      h(JobHistoryPanel, {
        history: readyWith(events),
        showToast: noop,
        paperSize: "A4",
        cutterOn: false,
      })
    );
    expect(html.includes(plan.jobId)).toBe(true);
    expect(html).toMatch(/printed/);
    expect(html).toMatch(/Reprint/);
  });

  it("says why a reprint is blocked when the paper format differs from the job's", () => {
    const { events } = printedEvents();
    const html = markup(
      h(JobHistoryPanel, {
        history: readyWith(events),
        showToast: noop,
        paperSize: "Roll",
        cutterOn: false,
      })
    );
    expect(html).toMatch(/Set Paper Format to match first/);
  });

  it("blocks a reprint of a landscape job until the sheet is landscape too", () => {
    const queue = [
      {
        item: fx3,
        templateId: TEMPLATE,
        qty: 3,
        sequenceConfig: { enabled: true },
        options: { theme: "light", codeType: "qr" },
      },
    ];
    const plan = planJob(queue, {
      paperSize: "A4",
      orientation: "landscape",
      items: [fx3],
      now: fixedNow,
      cutter: null,
    });
    const keys = labelKeysOfPlan(plan).keys;
    const ctx = { plan, geometryHash: H1, queue, keys, cutter: false };
    let events = appendHistoryEvents([], printDrafts(deriveHistory([]), ctx).drafts).events;
    events = appendHistoryEvents(events, resultDrafts(deriveHistory(events), "printed").drafts).events;
    expect(deriveHistory(events).jobs[0].latestOrientation).toBe("landscape");

    const panel = (orientation) =>
      markup(
        h(JobHistoryPanel, {
          history: readyWith(events),
          showToast: noop,
          paperSize: "A4",
          cutterOn: false,
          orientation,
        })
      );
    const portrait = panel("portrait");
    expect(portrait).toMatch(/print on A4 sheet, landscape/);
    expect(portrait).toMatch(/Set Sheet Orientation to match first/);
    expect(panel("landscape")).not.toMatch(/to match first/);
  });

  it("counts a print sent to the printer as unknown until confirmed, not as printed", () => {
    const { events } = submittedEvents();
    const html = markup(
      h(JobHistoryPanel, {
        history: readyWith(events),
        showToast: noop,
        paperSize: "A4",
        cutterOn: false,
      })
    );
    expect(html).toMatch(/0 labels confirmed printed/);
    expect(html).toMatch(/3 unknown until confirmed/);
  });

  it("says how many saved entries do not fit the history", () => {
    const stray = {
      id: "ev-stray",
      type: "print_submitted",
      jobId: "J-20261209-abc123",
      revisionId: "ev-missing",
      labels: ["CAM-FX3-01#1"],
      at: "2026-12-09T10:05:00.000Z",
    };
    const html = markup(h(JobHistoryPanel, { history: readyWith([stray]), showToast: noop }));
    expect(html).toMatch(/does not fit the history/);
  });
});

describe("awaiting prints and reprint notice", () => {
  it("asks the operator to confirm each label sent to the printer", () => {
    const { events } = submittedEvents();
    const html = markup(h(AwaitingPrints, { history: readyWith(events), showToast: noop }));
    expect(html).toMatch(/3 labels sent to the printer/);
    expect(html).toMatch(/Confirm printed \(3\)/);
    expect(html).toMatch(/Did not print \(0\)/);
  });

  it("shows nothing when no print is waiting for a result", () => {
    expect(markup(h(AwaitingPrints, { history: readyWith([]), showToast: noop }))).toBe("");
  });

  it("names the reprint in progress, its reason and its labels", () => {
    const reprint = {
      reprintJobId: "J-20261209-abc123-R1",
      parentJobId: "J-20261209-abc123",
      reason: "smudged",
      keys: ["CAM-FX3-01#2"],
    };
    const html = markup(h(ReprintNotice, { reprint, onCancel: noop }));
    expect(html).toMatch(/Reprint J-20261209-abc123-R1: 1 label from job J-20261209-abc123/);
    expect(html).toMatch(/smudged/);
    expect(html).toMatch(/CAM-FX3-01, copy 2/);
  });
});

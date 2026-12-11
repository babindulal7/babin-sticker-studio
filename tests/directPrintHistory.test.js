import { describe, it, expect } from "vitest";
import { directPrintContext } from "../src/utils/directPrintHistory.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { appendHistoryEvents, deriveHistory } from "../src/utils/jobHistory.js";
import { printDrafts, printEndDrafts } from "../src/utils/jobHistoryActions.js";

// Every fixture is synthetic: the plan comes from the real planner, and nothing is printed.
const TEMPLATE = "t2x"; // 51 x 25 mm equipment tag
const fx3 = { id: "i1", sku: "CAM-FX3-01", name: "Sony FX3", category: "Camera" };
const now = new Date("2026-12-11T10:00:00Z");
const queue = [
  {
    item: fx3,
    templateId: TEMPLATE,
    qty: 2,
    sequenceConfig: { enabled: false },
    options: { theme: "light", codeType: "qr" },
    copies: true,
  },
];
const planOf = () => planJob(queue, { paperSize: "Roll", items: [fx3], now });

// Adds drafts to a history, or throws with the refusal, so each test reads as one step.
function record(events, drafts) {
  const result = appendHistoryEvents(events, drafts);
  if (!result.ok) throw new Error(result.errors.join("; "));
  return result.events;
}

describe("Print Now job history", () => {
  it("records a Print Now print as submitted, with no label counted as printed", () => {
    const plan = planOf();
    expect(plan.ok).toBe(true);
    const built = directPrintContext({ plan, queue, settings: { brand: "Babin" } });
    expect(built.ok).toBe(true);
    expect(built.ctx.keys).toHaveLength(2);

    const draft = printDrafts(deriveHistory([]), built.ctx);
    expect(draft.errors).toBeUndefined();
    const job = deriveHistory(record([], draft.drafts)).jobs[0];
    expect(job.counts.submitted).toBe(2);
    expect(job.counts.good).toBe(0);
  });

  it("counts nothing when the operator cancels the print dialog", () => {
    const plan = planOf();
    const built = directPrintContext({ plan, queue, settings: null });
    const sent = printDrafts(deriveHistory([]), built.ctx);
    const events = record([], sent.drafts);
    const ended = printEndDrafts(plan.jobId, sent.result.revisionId, built.ctx.keys, "print_cancelled");
    const job = deriveHistory(record(events, ended.drafts)).jobs[0];
    expect(job.counts.submitted).toBe(0);
    expect(job.counts.good).toBe(0);
  });

  it("refuses a repeat while a print is unknown, so uncertain output is never sent again automatically", () => {
    const plan = planOf();
    const built = directPrintContext({ plan, queue, settings: null });
    const events = record([], printDrafts(deriveHistory([]), built.ctx).drafts);
    const again = printDrafts(deriveHistory(events), built.ctx);
    expect(again.errors?.[0]).toMatch(/waiting for the printer result/);
  });

  it("says why a plan with problems cannot be recorded", () => {
    const built = directPrintContext({ plan: { ok: false, errors: ["bad"] }, queue });
    expect(built.ok).toBe(false);
    expect(built.error).toMatch(/problems to fix/);
  });
});

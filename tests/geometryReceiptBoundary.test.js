import { describe, it, expect } from "vitest";
import { planJob } from "../src/utils/jobPlanner.js";
import { customTemplateId } from "../src/utils/customTemplate.js";
import { revisionDraft, acceptedHistoryEvents } from "../src/utils/jobHistory.js";
import { buildOsHistoryReceipt } from "../src/utils/osHistoryReceipt.js";
describe("geometry proof and receipt boundary", () => {
  it("does not admit a synthetic preview revision into the accepted ledger", () => {
    const queue = [
      {
        item: { id: "demo", sku: "DEMO-CUSTOM", name: "Synthetic" },
        templateId: customTemplateId({ shape: "rect", w: 55.5, h: 26 }),
        qty: 1,
      },
    ];
    const plan = planJob(queue, { customGeometryProof: true });
    expect(plan.ok).toBe(true);
    const made = revisionDraft({ plan, queue, geometryHash: "a".repeat(64) });
    expect(made.ok).toBe(false);
    expect(made.draft).toBeNull();
    const orphan = {
      id: "ev-synthetic-submission",
      type: "print_submitted",
      jobId: "DEMO-PROOF",
      revisionId: "ev-missing",
      labels: ["DEMO-CUSTOM#1"],
      at: "2026-12-09T01:00:00.000Z",
      data: {},
    };
    expect(acceptedHistoryEvents([orphan])).toEqual([]);
    expect(buildOsHistoryReceipt([orphan], "DEMO-PROOF").events).toEqual([]);
  });
});

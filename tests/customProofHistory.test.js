import { describe, it, expect } from "vitest";
import { planJob } from "../src/utils/jobPlanner.js";
import { customTemplateId } from "../src/utils/customTemplate.js";
import { deriveHistory, revisionDraft } from "../src/utils/jobHistory.js";
import { revisionDrafts, printDrafts, exportDrafts } from "../src/utils/jobHistoryActions.js";
import { bundleGeometryHash } from "../src/utils/jobBundle.js";
describe("custom proof history barrier", () => {
  it("does not record a synthetic proof through any production history builder", () => {
    const queue = [
      {
        item: { id: "demo", sku: "DEMO-CUSTOM", name: "Synthetic" },
        templateId: customTemplateId({ shape: "rect", w: 55.5, h: 26 }),
        qty: 1,
      },
    ];
    const plan = planJob(queue, { customGeometryProof: true });
    expect(plan.ok).toBe(true);
    const ctx = { plan, queue, geometryHash: bundleGeometryHash(plan), keys: ["DEMO-CUSTOM#1"] };
    expect(revisionDraft(ctx).ok).toBe(false);
    for (const builder of [revisionDrafts, printDrafts, exportDrafts])
      expect(builder(deriveHistory([]), ctx).errors[0]).toContain("Preview-only");
  });
});

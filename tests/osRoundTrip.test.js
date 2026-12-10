import { describe, it, expect } from "vitest";
import fixture from "./fixtures/rental-os/roundtrip.v1.json";
import { appendOsLabels, previewOsFile } from "../src/utils/osUnitImport.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { revisionDraft } from "../src/utils/jobHistory.js";
import { buildOsHistoryReceipt } from "../src/utils/osHistoryReceipt.js";

describe("Synthetic OS–Studio round-trip contract", () => {
  it("plans the exact OS-selected size and exports a failed attempt followed by a distinct successful attempt", () => {
    const text = JSON.stringify(fixture.unit_export);
    const preview = previewOsFile(text, new TextEncoder().encode(text).length);
    const queue = appendOsLabels([], preview.labels, () => "t3").queue;
    expect(queue).toHaveLength(1);
    expect(queue[0].templateId).toBe("t2x");
    expect(queue[0].qty).toBe(1);
    const plan = planJob(queue, { now: new Date("2026-12-09T01:00:00Z") });
    expect(plan.ok).toBe(true);
    expect(plan.counts.placed).toBe(1);
    expect(plan.labels.map((x) => x.sku)).toEqual([fixture.unit_export.units[0].asset_tag]);
    const made = revisionDraft({
      plan,
      geometryHash: "a".repeat(64),
      queue,
      id: "ev-roundtrip-revision",
    });
    expect(made.ok).toBe(true);
    const revision = { ...made.draft, at: "2026-12-09T01:00:01.000Z" };
    const types = {
      submitted: "print_submitted",
      failed: "print_failed",
      printed: "printed",
      verified: "verified",
      applied: "applied",
    };
    const events = fixture.history_receipt.events.map((r) => ({
      id: r.source_event_id,
      type: types[r.action],
      jobId: plan.jobId,
      revisionId: revision.id,
      labels: [r.asset_tag + "#1"],
      at: r.reported_at,
      data: {},
    }));
    expect(buildOsHistoryReceipt([revision, ...events], plan.jobId)).toEqual(fixture.history_receipt);
  });
});

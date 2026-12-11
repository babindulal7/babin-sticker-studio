import { describe, it, expect } from "vitest";
import { appendOsLabels, previewOsFile } from "../src/utils/osUnitImport.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { revisionDraft } from "../src/utils/jobHistory.js";
import { buildOsHistoryReceipt, receiptUnitChoices } from "../src/utils/osHistoryReceipt.js";
import { repairMixedSizeQueue } from "../src/utils/multiSizeQueue.js";
const unit = "11111111-1111-4111-8111-111111111111";
const product = "22222222-2222-4222-8222-222222222222";
const tag = "EQ999999-09";
const row = {
  unit_id: unit,
  product_id: product,
  asset_code: "EQ999999",
  asset_tag: tag,
  name: "Synthetic camera",
  category: "Camera",
  status: "In Stock",
};
const date = (n) => new Date(Date.UTC(2026, 11, 9, 1, 0, n)).toISOString();
function fixture(localQueue = []) {
  const text = JSON.stringify({ schema: "babin.unit-labels.v1", units: [row] });
  const queue = appendOsLabels(
    localQueue,
    previewOsFile(text, new TextEncoder().encode(text).length).labels,
    () => "t3"
  ).queue;
  const plan = planJob(queue);
  expect(plan.ok).toBe(true);
  const made = revisionDraft({ plan, geometryHash: "a".repeat(64), queue, id: "ev-revision" });
  expect(made.ok).toBe(true);
  const revision = { ...made.draft, at: date(1) };
  const event = (type, n, patch = {}) => ({
    id: "ev-" + n,
    type,
    jobId: plan.jobId,
    revisionId: revision.id,
    labels: [tag + "#1"],
    at: date(n),
    data: {},
    ...patch,
  });
  return { jobId: plan.jobId, revision, event };
}
describe("Offline Rental OS history receipt", () => {
  it("exports only accepted per-unit outcomes, never inferring physical printing or verification", () => {
    const { jobId, revision, event } = fixture();
    const submitted = event("print_submitted", 2);
    const printed = event("printed", 3);
    const verified = event("verified", 4);
    const applied = event("applied", 5);
    const invalid = event("printed", 1, { id: "ev-before-submit" });
    const r = buildOsHistoryReceipt([revision, submitted, printed, verified, applied, invalid], jobId);
    expect(r.schema).toBe("babin.sticker-history.v1");
    expect(r.events.map((x) => x.action)).toEqual(["submitted", "printed", "verified", "applied"]);
    expect(r.events.every((x) => x.unit_id === unit && x.asset_tag === tag && x.source_job_id === "A-ev-2")).toBe(true);
    expect(Object.keys(r.events[0]).sort()).toEqual([
      "action",
      "asset_tag",
      "reported_at",
      "source_event_id",
      "source_job_id",
      "unit_id",
    ]);
  });
  it("never exports ordinary repeat occurrences as Rental OS units in a mixed print job", () => {
    const item = { id: "local-1", sku: "LOCAL-01", name: "Local camera", category: "Camera" };
    const first = { item, templateId: "t3", qty: 1 };
    // Two copies of one local label. A second size of the same asset would be a legacy queue, which is refused until repaired.
    const { jobId, revision, event } = fixture([first, { ...first }]);
    expect(revision.labels).toHaveLength(3);
    expect(revision.labels).toContain("LOCAL-01#1.2");
    const labels = revision.labels;
    const events = [
      revision,
      event("print_submitted", 2, { labels }),
      event("printed", 3, { labels }),
      event("verified", 4, { labels }),
      event("applied", 5, { labels }),
    ];
    const receipt = buildOsHistoryReceipt(events, jobId);
    expect(receipt.events.map((report) => report.action)).toEqual(["submitted", "printed", "verified", "applied"]);
    expect(receipt.events.every((report) => report.unit_id === unit && report.asset_tag === tag)).toBe(true);
    expect(receiptUnitChoices(events, jobId)).toEqual([{ unit_id: unit, asset_tag: tag }]);
  });
  it("never exports repaired multi-size copies of one local label as Rental OS units", () => {
    const item = { id: "local-1", sku: "LOCAL-01", name: "Local camera", category: "Camera" };
    const first = { item, templateId: "t3", qty: 1 };
    // A legacy queue of one asset at two sizes is refused until it is repaired. Repaired, each size keeps its copy range.
    const queue = repairMixedSizeQueue([first, { ...first, templateId: "t2x" }]).queue;
    const { jobId, revision, event } = fixture(queue);
    expect(revision.labels).toHaveLength(3);
    expect(revision.labels).toEqual(expect.arrayContaining(["LOCAL-01#4001", "LOCAL-01#8001"]));
    const labels = revision.labels;
    const events = [
      revision,
      event("print_submitted", 2, { labels }),
      event("printed", 3, { labels }),
      event("verified", 4, { labels }),
      event("applied", 5, { labels }),
    ];
    const receipt = buildOsHistoryReceipt(events, jobId);
    expect(receipt.events.map((report) => report.action)).toEqual(["submitted", "printed", "verified", "applied"]);
    expect(receipt.events.every((report) => report.unit_id === unit && report.asset_tag === tag)).toBe(true);
    expect(receiptUnitChoices(events, jobId)).toEqual([{ unit_id: unit, asset_tag: tag }]);
  });
  it("does not count a submitted or failed job as printed", () => {
    const { jobId, revision, event } = fixture();
    const events = [revision, event("print_submitted", 2), event("print_failed", 3)];
    expect(buildOsHistoryReceipt(events, jobId).events.map((x) => x.action)).toEqual(["submitted", "failed"]);
  });
  it("uses a different stable attempt ID after a failed print is retried", () => {
    const { jobId, revision, event } = fixture();
    const reports = buildOsHistoryReceipt(
      [
        revision,
        event("print_submitted", 2),
        event("print_failed", 3, { labels: [] }),
        event("print_submitted", 4),
        event("printed", 5),
        event("verified", 6),
      ],
      jobId
    ).events;
    expect(reports.map((x) => [x.action, x.source_job_id])).toEqual([
      ["submitted", "A-ev-2"],
      ["failed", "A-ev-2"],
      ["submitted", "A-ev-4"],
      ["printed", "A-ev-4"],
      ["verified", "A-ev-4"],
    ]);
  });
  it("does not double count a repeated pending submission", () => {
    const { jobId, revision, event } = fixture();
    const reports = buildOsHistoryReceipt(
      [revision, event("print_submitted", 2), event("print_submitted", 3), event("printed", 4)],
      jobId
    ).events;
    expect(reports.map((x) => [x.action, x.source_job_id])).toEqual([
      ["submitted", "A-ev-2"],
      ["printed", "A-ev-2"],
    ]);
  });
  it("keeps unit selection exact and handles repeated export deterministically", () => {
    const { jobId, revision, event } = fixture();
    const events = [revision, event("print_submitted", 2)];
    expect(receiptUnitChoices(events, jobId)).toEqual([{ unit_id: unit, asset_tag: tag }]);
    expect(buildOsHistoryReceipt(events, jobId, unit)).toEqual(buildOsHistoryReceipt(events, jobId));
    expect(buildOsHistoryReceipt(events, jobId, "33333333-3333-4333-8333-333333333333").events).toEqual([]);
  });
  it("refuses inconsistent saved OS identity rather than renumbering", () => {
    const { jobId, revision, event } = fixture();
    const bad = structuredClone(revision);
    bad.data.queue[0].item.osUnitId = "invalid";
    expect(() => buildOsHistoryReceipt([bad, event("print_submitted", 2)], jobId)).toThrow();
  });
});

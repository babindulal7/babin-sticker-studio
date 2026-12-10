import { describe, it, expect } from "vitest";
import { placementApplicationDrafts } from "../src/utils/placementApplication.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { revisionDraft, deriveHistory, appendHistoryEvents } from "../src/utils/jobHistory.js";
const guide = {
  itemId: "item-1",
  sku: "CAM-01",
  surface: "flat",
  widthMm: 75,
  heightMm: 35,
  avoid: [],
  choice: "candidate",
  note: "Clear panel",
  photo: null,
  marker: null,
  updatedAt: "2026-12-09T00:00:00Z",
};
function setup() {
  const queue = [{ item: { id: "item-1", sku: "CAM-01", name: "Synthetic camera" }, templateId: "t3", qty: 1 }],
    plan = planJob(queue),
    made = revisionDraft({ plan, queue, geometryHash: "a".repeat(64), id: "ev-rev" });
  expect(made.ok).toBe(true);
  const key = "CAM-01#1",
    at = (n) => new Date(Date.UTC(2026, 11, 9, 0, 0, n)).toISOString(),
    event = (type, n, extra = {}) => ({
      id: "ev-" + n,
      type,
      jobId: plan.jobId,
      revisionId: "ev-rev",
      labels: [key],
      at: at(n),
      ...extra,
    });
  const printedAt = at(3),
    events = [
      { ...made.draft, at: at(1) },
      event("print_submitted", 2),
      event("printed", 3),
      event("verified", 4),
      event("note", 5, {
        note: "Scan passed",
        data: { scan: { version: 1, key, printedAt, ok: true, observed: "CAM-01", reason: null } },
      }),
    ];
  return { events, key, printedAt };
}
describe("guided physical application", () => {
  it("records one explicit applied event through the existing reducer", () => {
    const { events, key, printedAt } = setup();
    const made = placementApplicationDrafts(deriveHistory(events), {
      guide,
      key,
      printedAt,
      confirmed: true,
    });
    expect(made.drafts).toHaveLength(1);
    const r = appendHistoryEvents(events, made.drafts);
    expect(r.ok).toBe(true);
    expect(deriveHistory(r.events).labels.get(key).status).toBe("applied");
  });
  it("refuses stale copies, no scan, wrong identity, unsafe surface and no explicit confirmation", () => {
    const { events, key, printedAt } = setup(),
      view = deriveHistory(events),
      ctx = { guide, key, printedAt, confirmed: true };
    for (const patch of [
      { confirmed: false },
      { printedAt: "old" },
      { guide: { ...guide, itemId: "other" } },
      { guide: { ...guide, widthMm: 51 } },
      { guide: { ...guide, avoid: ["vent"] } },
    ])
      expect(placementApplicationDrafts(view, { ...ctx, ...patch }).errors).toBeDefined();
    expect(placementApplicationDrafts(deriveHistory(events.slice(0, -1)), ctx).errors).toBeDefined();
  });
});

import { describe, it, expect } from "vitest";
import { appendMultiSizeQueue, sizeCopyInfo } from "../src/utils/multiSizeQueue.js";
import { planJob } from "../src/utils/jobPlanner.js";
import {
  labelKeysOfPlan,
  reprintEntriesFor,
  revisionDraft,
  deriveHistory,
  appendHistoryEvents,
} from "../src/utils/jobHistory.js";
const item = { id: "multi-1", sku: "MULTI-CAM-01", name: "Synthetic camera", category: "Camera" };
const multi = (patch = {}) => appendMultiSizeQueue([], { item, templateIds: ["t3", "t2x"], qty: 1, ...patch }).queue;
describe("multiple sticker sizes", () => {
  it("plans distinct physical keys without changing printed SKU, and preserves them for reprints", () => {
    const queue = multi(),
      plan = planJob(queue);
    expect(plan.ok).toBe(true);
    expect(plan.labels.map((l) => l.sku)).toEqual([item.sku, item.sku]);
    const keys = labelKeysOfPlan(plan);
    expect(keys.ok).toBe(true);
    expect(new Set(keys.keys).size).toBe(2);
    expect(keys.keys.map((k) => sizeCopyInfo(Number(k.split("#").pop())).templateId).sort()).toEqual(["t2x", "t3"]);
    const picked = reprintEntriesFor(queue, keys.keys);
    expect(picked.ok).toBe(true);
    expect(labelKeysOfPlan(planJob(picked.entries)).keys.sort()).toEqual(keys.keys.sort());
  });
  it("keeps stable keys across batching and supports copies per size", () => {
    const queue = multi({ qty: 2 });
    const a = labelKeysOfPlan(planJob(queue, { maxLabels: 2, batch: 0 })),
      b = labelKeysOfPlan(planJob(queue, { maxLabels: 2, batch: 1 }));
    expect(a.ok && b.ok).toBe(true);
    expect(new Set([...a.keys, ...b.keys]).size).toBe(4);
  });
  it("warns about local queue collisions but rejects OS imports and numbering on variants", () => {
    const queue = multi();
    const mixed = planJob([...queue, { item, qty: 1, templateId: "t3" }]);
    expect(mixed.ok).toBe(true);
    expect(mixed.warnings.join(" ")).toContain("ordinary or numbered");
    expect(new Set(labelKeysOfPlan(mixed).keys).size).toBe(3);
    expect(planJob([{ ...queue[0], sequenceConfig: { enabled: true } }]).ok).toBe(false);
    expect(() => multi({ item: { ...item, id: "os-unit:123", osUnitId: "123" } })).toThrow();
  });
  it("retains overlapping local size slots as separate printable copies", () => {
    const queue = multi();
    const repeated = [...queue, { ...queue[0] }];
    const plan = planJob(repeated);
    expect(plan.ok).toBe(true);
    expect(plan.warnings.join(" ")).toContain("already queued");
    expect(plan.labels.map((label) => label.sku)).toEqual([item.sku, item.sku, item.sku]);
    const keys = labelKeysOfPlan(plan);
    expect(keys.ok).toBe(true);
    expect(new Set(keys.keys).size).toBe(3);
    const picked = reprintEntriesFor(repeated, keys.keys);
    expect(picked.ok).toBe(true);
    expect(labelKeysOfPlan(planJob(picked.entries)).keys.sort()).toEqual(keys.keys.sort());
  });
  it("keeps identical retries idempotent and adds different requested settings", () => {
    const queue = multi();
    expect(appendMultiSizeQueue(queue, { item, templateIds: ["t3", "t2x"] }).added).toBe(0);
    const added = appendMultiSizeQueue(queue, { item, templateIds: ["t3", "t2x"], qty: 2 });
    expect(added.added).toBe(4);
    const plan = planJob(added.queue);
    expect(plan.ok).toBe(true);
    expect(plan.labels).toHaveLength(6);
    expect(new Set(labelKeysOfPlan(plan).keys).size).toBe(6);
  });
  it("does not let size slots bypass a previously printed legacy sticker", () => {
    const queue = [{ item, qty: 1, templateId: "t3" }],
      plan = planJob(queue),
      made = revisionDraft({ plan, queue, geometryHash: "a".repeat(64), id: "ev-first" });
    const at = (n) => new Date(Date.UTC(2026, 11, 9, 0, 0, n)).toISOString(),
      key = item.sku + "#1",
      events = [
        { ...made.draft, at: at(1) },
        {
          id: "ev-sub",
          type: "print_submitted",
          jobId: plan.jobId,
          revisionId: "ev-first",
          labels: [key],
          at: at(2),
        },
        {
          id: "ev-printed",
          type: "printed",
          jobId: plan.jobId,
          revisionId: "ev-first",
          labels: [key],
          at: at(3),
        },
      ];
    expect(deriveHistory(events).labels.get(key).status).toBe("printed");
    const q = multi(),
      p = planJob(q),
      r = revisionDraft({ plan: p, queue: q, geometryHash: "b".repeat(64), id: "ev-next" });
    expect(r.ok).toBe(true);
    expect(appendHistoryEvents(events, [r.draft]).ok).toBe(false);
  });
});

import { repairMixedSizeQueue } from "../src/utils/multiSizeQueue.js";
it("repairs only explicit legacy mixed standard sizes, preserving content and counts", () => {
  const queue = [
    { item, templateId: "t3", qty: 2, copies: true },
    { item, templateId: "t2x", qty: 1 },
  ];
  const result = repairMixedSizeQueue(queue);
  expect(result.changed).toBe(2);
  expect(result.queue.map((q) => q.qty)).toEqual([2, 1]);
  expect(planJob(result.queue).ok).toBe(true);
  expect(labelKeysOfPlan(planJob(result.queue)).keys).toHaveLength(3);
  expect(repairMixedSizeQueue([{ ...queue[0], sequenceConfig: { enabled: true } }, queue[1]]).changed).toBe(0);
  expect(repairMixedSizeQueue([queue[0], { ...queue[1], item: { ...item, id: "different" } }]).changed).toBe(0);
});

import { printDrafts, printReadiness, resultDrafts } from "../src/utils/jobHistoryActions.js";
it("explicit local warning-only mode also allows legacy same-size history aliases", () => {
  const q = [{ item, qty: 1, templateId: "t3" }],
    p = planJob(q),
    ctx = { plan: p, queue: q, keys: labelKeysOfPlan(p).keys, geometryHash: "a".repeat(64) };
  let events = appendHistoryEvents([], printDrafts(deriveHistory([]), ctx).drafts).events;
  events = appendHistoryEvents(events, resultDrafts(deriveHistory(events), "printed").drafts).events;
  const queue = multi(),
    plan = planJob(queue),
    next = {
      plan,
      queue,
      keys: labelKeysOfPlan(plan).keys,
      geometryHash: "b".repeat(64),
      allowLocalRepeat: true,
    };
  const ready = printReadiness(events, deriveHistory(events), next);
  expect(ready.ok).toBe(true);
  expect(ready.warnings).toHaveLength(1);
  expect(appendHistoryEvents(events, printDrafts(deriveHistory(events), next).drafts).ok).toBe(true);
});

import { validateSizeVariants } from "../src/utils/multiSizeQueue.js";
describe("legacy mixed-size guard and numbered labels", () => {
  const item = { id: "lns", sku: "LNS-SIG-2470", name: "Signature lens", category: "Lens" };
  it("keeps a plain body label and numbered labels of the same asset printable", () => {
    const queue = [
      { item, templateId: "t3", qty: 1 },
      { item, templateId: "t2x", qty: 2, sequenceConfig: { enabled: true, start: 1 } },
    ];
    expect(() => validateSizeVariants(queue)).not.toThrow();
  });
  it("warns about two unnumbered sizes of one asset", () => {
    const queue = [
      { item, templateId: "t3", qty: 1 },
      { item, templateId: "t2x", qty: 1 },
    ];
    expect(validateSizeVariants(queue).join(" ")).toMatch(/more than one size/);
    expect(planJob(queue).ok).toBe(true);
  });
});

import { describe, it, expect } from "vitest";
import {
  queueForSelectedKeys,
  validateQueueIdentity,
  keyOfLabel,
  queueQuantity,
  editQueueNumbering,
  editableNumbering,
  hasRecordedHistory,
  maxQueueQuantity,
} from "../src/utils/queueEditing.js";
import { appendMultiSizeQueue } from "../src/utils/multiSizeQueue.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { checkJobIdentities } from "../src/utils/assetIdentity.js";
const item = { id: "a", sku: "CAM-01", name: "Camera", category: "Camera" };
const line = { item, templateId: "t3", qty: 3, sequenceConfig: { enabled: true } };
describe("selective print and queue editing", () => {
  it("preserves selected numbered physical identity, without changing original queue", () => {
    const labels = validateQueueIdentity([line], [item]);
    const keys = labels.slice(1).map(keyOfLabel);
    const selected = queueForSelectedKeys([line], keys, [item]);
    expect(planJob(selected, { items: [item] }).labels.map(keyOfLabel)).toEqual(keys);
    expect(line.qty).toBe(3);
  });
  it("keeps selected mixed-size copy slots distinct", () => {
    const queue = appendMultiSizeQueue([], { item, templateIds: ["t3", "t2x"], qty: 2 }).queue;
    const keys = validateQueueIdentity(queue, [item])
      .filter((l) => l.copyIndex === 8001 || l.copyIndex === 4001)
      .map(keyOfLabel);
    const selected = queueForSelectedKeys(queue, keys, [item]);
    expect(validateQueueIdentity(selected, [item]).map(keyOfLabel)).toEqual(keys);
    expect(maxQueueQuantity({ ...queue[0], copyOffset: 8499 })).toBe(1);
  });
  it("selects an ordinary duplicate by its own occurrence without changing its asset code", () => {
    const local = { ...line, qty: 1, sequenceConfig: { enabled: false } };
    const queue = [local, { ...local, options: { theme: "dark" } }];
    const keys = validateQueueIdentity(queue, [item]).map(keyOfLabel);
    expect(keys).toEqual(["CAM-01#1", "CAM-01#1.2"]);
    const chosen = queueForSelectedKeys(queue, [keys[1]], [item]);
    expect(chosen[0].options.theme).toBe("dark");
    expect(validateQueueIdentity(chosen, [item]).map(keyOfLabel)).toEqual([keys[1]]);
    expect(maxQueueQuantity(chosen[0])).toBe(1);
    expect(editableNumbering(chosen[0])).toBe(false);
  });
  it("rejects duplicate or unknown keys and invalid quantities", () => {
    expect(() => queueForSelectedKeys([line], ["bad"])).toThrow();
    expect(() => queueQuantity(line, 501)).toThrow();
    expect(queueQuantity({ ...line, sequenceConfig: { enabled: false } }, 2).copies).toBe(true);
  });
  it("renumbers local lines even with prior print history, flags history overlap, and validates bounds", () => {
    const history = {
      labels: new Map([
        ["CAM-01#1", {}],
        ["CAM-009#1", {}],
      ]),
    };
    const edited = editQueueNumbering([line], 0, { enabled: true, start: 9, pad: 3 }, [item]);
    expect(planJob(edited).labels.map((l) => l.sku)).toEqual(["CAM-009", "CAM-010", "CAM-011"]);
    expect(hasRecordedHistory(edited[0], history)).toBe(true);
    expect(hasRecordedHistory(edited[0], { labels: new Map() })).toBe(false);

    const conflictingItems = [item, { id: "b", sku: "CAM-02", name: "Other" }];
    const overlapping = editQueueNumbering([line], 0, { enabled: true, start: 2, pad: 2 }, conflictingItems);
    const identity = checkJobIdentities(validateQueueIdentity(overlapping, conflictingItems), conflictingItems);
    expect(identity.errors).toEqual([]);
    expect(identity.collisions).toEqual(expect.arrayContaining([expect.objectContaining({ sku: "CAM-02" })]));
    expect(identity.warnings.join(" ")).toContain("CAM-02");

    // Invalid start/pad and serialized-copies disable are still refused cleanly
    expect(() => editQueueNumbering([line], 0, { enabled: true, start: 0, pad: 2 }, [item])).toThrow(/Start must be/);
    const serialized = {
      item: { ...item, serial_number: "SN-99" },
      templateId: "t3",
      qty: 2,
      sequenceConfig: { enabled: true },
    };
    expect(() => editQueueNumbering([serialized], 0, { enabled: false }, [serialized.item])).toThrow(/serial number/i);
  });
});

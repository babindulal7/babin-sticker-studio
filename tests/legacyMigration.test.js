import { describe, it, expect } from "vitest";
import {
  readLegacyPayload,
  previewLegacyMigration,
  exactLegacyTemplate,
  canImportLegacy,
} from "../src/utils/legacyMigration.js";
const a = { id: "old-a", name: "Legacy camera", sku: "OLD-01", category: "Camera", quantity: 2, isPrinted: true };
const q = { itemId: a.id, item: a, templateId: "t3", qty: 2 };
const data = readLegacyPayload({ br_items: JSON.stringify([a]), br_queue: JSON.stringify([q]) });
describe("legacy import gate", () => {
  it("opens for a new item or a ready queue line, and only after the review box is ticked", () => {
    expect(canImportLegacy({ addedItems: 1, addedLines: 0 }, true)).toBe(true);
    expect(canImportLegacy({ addedItems: 0, addedLines: 1 }, true)).toBe(true);
    expect(canImportLegacy({ addedItems: 0, addedLines: 0 }, true)).toBe(false);
    expect(canImportLegacy({ addedItems: 1, addedLines: 0 }, false)).toBe(false);
    expect(canImportLegacy(null, true)).toBe(false);
  });
});

describe("legacy preview", () => {
  it("keeps existing identity and does not trust old printed claims", () => {
    const r = previewLegacyMigration({ data });
    expect(r.addedItems).toBe(1);
    expect(r.items[0].isPrinted).toBe(false);
    expect(r.items[0].legacyPrintedClaim).toBe(true);
    expect(r.queue).toHaveLength(0);
    expect(previewLegacyMigration({ data, items: r.items }).addedItems).toBe(0);
  });
  it("requires measured exact dimensions before accepting a queue", () => {
    expect(exactLegacyTemplate({ w: 35, h: 15, target: "t3" })).toBeNull();
    expect(previewLegacyMigration({ data, includeQueue: true }).addedLines).toBe(0);
    const r = previewLegacyMigration({ data, includeQueue: true, mappings: { t3: { w: 70, h: 30, target: "t3" } } });
    expect(r.addedLines).toBe(1);
    expect(r.queue[0].qty).toBe(2);
    expect(r.queue[0].copies).toBe(true);
  });
  it("holds ambiguous duplicate ids/skus and smart quantity", () => {
    expect(previewLegacyMigration({ data: { items: [a, { ...a, id: "other" }], queue: [] } }).addedItems).toBe(0);
    expect(
      previewLegacyMigration({
        data: { items: [a], queue: [{ ...q, qty: 8 }] },
        includeQueue: true,
        mappings: { t3: { w: 70, h: 30, target: "t3" } },
      }).addedLines
    ).toBe(0);
  });
  it("rejects current backup and authoritative metadata", () => {
    expect(() => readLegacyPayload({ items: [a] })).toThrow();
    expect(previewLegacyMigration({ data: { items: [{ ...a, osUnitId: "u" }], queue: [] } }).addedItems).toBe(0);
  });
});

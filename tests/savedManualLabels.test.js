import { describe, it, expect } from "vitest";
import {
  SAVED_MANUAL_LIMIT,
  SAVED_MANUAL_VERSION,
  readSavedManualLabels,
  removeSavedManualLabel,
  saveManualLabel,
} from "../src/utils/savedManualLabels.js";

const items = [{ id: "a", name: "Sony FX3", sku: "CAM-FX3-01" }];
const now = new Date("2026-12-13T08:00:00Z");
const rack = { title: "Rack A, shelf 3", badge: "RACK", code: "RACK-A-03", templateId: "t2" };

describe("saved manual labels", () => {
  it("reads nothing as an empty list", () => {
    for (const raw of [null, undefined, "x", [], {}, { labels: "no" }]) {
      expect(readSavedManualLabels(raw)).toEqual({ version: SAVED_MANUAL_VERSION, labels: [] });
    }
  });

  it("saves a label with its text, code, size and time", () => {
    const store = saveManualLabel(null, rack, { items, now });
    expect(store.labels).toEqual([
      {
        title: "Rack A, shelf 3",
        badge: "RACK",
        code: "RACK-A-03",
        templateId: "t2",
        savedAt: "2026-12-13T08:00:00.000Z",
      },
    ]);
  });

  it("puts the newest first and replaces a label with the same code in any case", () => {
    let store = saveManualLabel(null, rack, { items, now });
    store = saveManualLabel(store, { title: "Case 1", code: "CASE-1" }, { items, now });
    store = saveManualLabel(store, { title: "Rack A top", code: "rack-a-03" }, { items, now });
    expect(store.labels.map((l) => l.code)).toEqual(["rack-a-03", "CASE-1"]);
    expect(store.labels[0].title).toBe("Rack A top");
  });

  it("refuses a label that could not print, with the reason", () => {
    expect(() => saveManualLabel(null, { title: "", code: "X-1" }, { items, now })).toThrow();
    expect(() => saveManualLabel(null, { title: "Shelf", code: "" }, { items, now })).toThrow();
    expect(() => saveManualLabel(null, { title: "Shelf", code: "bad code!" }, { items, now })).toThrow();
    expect(() => saveManualLabel(null, { title: "Camera shelf", code: "cam-fx3-01" }, { items, now })).toThrow(
      /already the SKU of "Sony FX3"/
    );
  });

  it("keeps only an approved size, never a custom or unknown one", () => {
    const store = saveManualLabel(null, { ...rack, templateId: "custom-40x20" }, { items, now });
    expect(store.labels[0].templateId).toBeNull();
  });

  it("stops at the limit, but still lets a saved code be updated", () => {
    let store = null;
    for (let i = 0; i < SAVED_MANUAL_LIMIT; i++)
      store = saveManualLabel(store, { title: "Bin", code: `BIN-${i}` }, { items, now });
    expect(store.labels).toHaveLength(SAVED_MANUAL_LIMIT);
    expect(() => saveManualLabel(store, { title: "One more", code: "BIN-X" }, { items, now })).toThrow(/Remove one/);
    const updated = saveManualLabel(store, { title: "Bin renamed", code: "BIN-3" }, { items, now });
    expect(updated.labels).toHaveLength(SAVED_MANUAL_LIMIT);
    expect(updated.labels[0]).toMatchObject({ code: "BIN-3", title: "Bin renamed" });
  });

  it("removes a label by code in any case", () => {
    let store = saveManualLabel(null, rack, { items, now });
    store = saveManualLabel(store, { title: "Case 1", code: "CASE-1" }, { items, now });
    expect(removeSavedManualLabel(store, "rack-a-03").labels.map((l) => l.code)).toEqual(["CASE-1"]);
    expect(removeSavedManualLabel(store, "NOPE").labels).toHaveLength(2);
  });

  it("drops bad and repeated entries from a hand-edited file", () => {
    const store = readSavedManualLabels({
      version: 1,
      labels: [
        { title: "Good", code: "GOOD-1", templateId: "t2", savedAt: "2026-12-13T08:00:00Z" },
        { title: "Same code", code: "good-1" },
        { title: "", code: "EMPTY" },
        { title: "Bad code", code: "has space" },
        "text",
        null,
        { title: "Odd date", code: "ODD-1", savedAt: "yesterday", templateId: 5 },
      ],
    });
    expect(store.labels).toEqual([
      { title: "Good", badge: "", code: "GOOD-1", templateId: "t2", savedAt: "2026-12-13T08:00:00Z" },
      { title: "Odd date", badge: "", code: "ODD-1", templateId: null, savedAt: null },
    ]);
  });
});

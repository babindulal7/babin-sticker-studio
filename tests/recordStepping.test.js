import { describe, it, expect } from "vitest";
import { neighbourRecord, recordPosition } from "../src/utils/recordStepping.js";

const items = [{ id: "a", sku: "CAM-01" }, { id: "b", sku: "CAM-02" }, { sku: "KIT-9" }];

describe("neighbourRecord", () => {
  it("steps forward and back through the list in the order it is shown", () => {
    expect(neighbourRecord(items, items[0], 1)).toBe(items[1]);
    expect(neighbourRecord(items, items[1], -1)).toBe(items[0]);
    expect(neighbourRecord(items, items[1], 1)).toBe(items[2]);
  });

  it("returns null at either end instead of wrapping around", () => {
    expect(neighbourRecord(items, items[0], -1)).toBeNull();
    expect(neighbourRecord(items, items[2], 1)).toBeNull();
  });

  it("matches a record that has no id by its SKU", () => {
    expect(neighbourRecord(items, { sku: "KIT-9" }, -1)).toBe(items[1]);
  });

  it("starts at the first record going forward and at the last going back when the current one is not listed", () => {
    const stranger = { id: "zz", sku: "OTHER-1" };
    expect(neighbourRecord(items, stranger, 1)).toBe(items[0]);
    expect(neighbourRecord(items, stranger, -1)).toBe(items[2]);
    expect(neighbourRecord(items, undefined, 1)).toBe(items[0]);
  });

  it("gives null for an empty list or a step that is neither 1 nor -1", () => {
    expect(neighbourRecord([], items[0], 1)).toBeNull();
    expect(neighbourRecord(items, items[0], 2)).toBeNull();
    expect(neighbourRecord(items, items[0], 0)).toBeNull();
    expect(neighbourRecord(undefined, items[0], 1)).toBeNull();
  });
});

describe("recordPosition", () => {
  it("gives the one-based position of the current record", () => {
    expect(recordPosition(items, items[1])).toBe("2 of 3");
    expect(recordPosition(items, items[0])).toBe("1 of 3");
  });

  it("gives an empty string when the current record is not in the list", () => {
    expect(recordPosition(items, { id: "zz", sku: "OTHER-1" })).toBe("");
    expect(recordPosition([], items[0])).toBe("");
  });
});

import { describe, expect, it } from "vitest";
import { buildWarehouseBatch, MAX_WAREHOUSE_BATCH } from "../src/utils/warehouseNumbering.js";
import { readSavedManualLabels, saveManualLabel } from "../src/utils/savedManualLabels.js";

describe("warehouse hierarchical bulk numbering", () => {
  it("generates bounded hierarchical labels with padding and metadata", () => {
    const res = buildWarehouseBatch({
      warehouse: "WH-01",
      rack: "RACK-A",
      shelf: "S02",
      prefix: "LOC-A-S02-B",
      start: 1,
      end: 3,
      padding: 2,
      badge: "BIN",
    });
    expect(res.ok).toBe(true);
    expect(res.entries).toHaveLength(3);
    expect(res.entries[0]).toMatchObject({
      code: "LOC-A-S02-B01",
      title: "WH-01 · RACK-A · S02 01",
      badge: "BIN",
      hierarchy: { warehouse: "WH-01", rack: "RACK-A", shelf: "S02" },
    });
    expect(res.entries[2].code).toBe("LOC-A-S02-B03");
  });

  it("enforces batch bounds and detects equipment SKU collisions vs saved label warnings", () => {
    expect(buildWarehouseBatch({ prefix: "LOC-", start: 5, end: 2 }).ok).toBe(false);
    expect(buildWarehouseBatch({ prefix: "LOC-", start: 1, end: MAX_WAREHOUSE_BATCH + 1 }).ok).toBe(false);

    const collision = buildWarehouseBatch(
      { prefix: "CAM-", start: 1, end: 2, padding: 2 },
      { items: [{ id: "1", sku: "CAM-01", name: "Camera" }] }
    );
    expect(collision.ok).toBe(false);

    const dupSaved = buildWarehouseBatch(
      { prefix: "LOC-", start: 1, end: 2, padding: 2 },
      { savedLabels: [{ code: "LOC-01" }] }
    );
    expect(dupSaved.ok).toBe(true);
    expect(dupSaved.warnings[0]).toMatch(/LOC-01/);
  });
});

describe("saved manual labels with rack/shelf hierarchy and marketing metadata", () => {
  it("round-trips section, category, hierarchy, and valid HTTPS marketing details", () => {
    const store = saveManualLabel(null, {
      title: "BOOK AT BABINRENTALS.COM",
      code: "BR-BOOK-01",
      badge: "BOOK NOW",
      templateId: "t3",
      section: "other",
      category: "booking",
      marketing: {
        message: "BOOK AT BABINRENTALS.COM",
        website: "https://babinrentals.com",
        campaign: "WINTER",
      },
    });
    const loaded = readSavedManualLabels(JSON.parse(JSON.stringify(store))).labels[0];
    expect(loaded.section).toBe("other");
    expect(loaded.category).toBe("booking");
    expect(loaded.marketing.website).toBe("https://babinrentals.com/");

    const locStore = saveManualLabel(null, {
      title: "RACK A · SHELF 01",
      code: "LOC-A-01",
      badge: "SHELF",
      templateId: "tsq",
      section: "location",
      category: "shelf",
      hierarchy: { warehouse: "WH-01", rack: "RACK-A", shelf: "01" },
    });
    const locLoaded = readSavedManualLabels(JSON.parse(JSON.stringify(locStore))).labels[0];
    expect(locLoaded.templateId).toBe("tsq");
    expect(locLoaded.hierarchy).toEqual({ warehouse: "WH-01", rack: "RACK-A", shelf: "01" });
  });
});

describe("warehouse numbering limits match manual labels", () => {
  it("keeps the badge within the manual label limit of 16 characters", () => {
    const res = buildWarehouseBatch({ prefix: "LOC-", badge: "ABCDEFGHIJKLMNOPQRST", start: 1, end: 1 });
    expect(res.ok).toBe(true);
    expect(res.entries[0].badge).toHaveLength(16);
    expect(res.entries[0].badge).toBe("ABCDEFGHIJKLMNOP");
  });

  it("keeps a long generated title within 60 characters with its number at the end", () => {
    const long = "W".repeat(24);
    const res = buildWarehouseBatch({
      warehouse: long,
      rack: long,
      shelf: long,
      bin: long,
      prefix: "LOC-",
      start: 1,
      end: 2,
    });
    expect(res.ok).toBe(true);
    for (const entry of res.entries) {
      expect(entry.title.length).toBeLessThanOrEqual(60);
      expect(entry.title.endsWith(` ${entry.code.slice(4)}`)).toBe(true);
    }
    expect(res.entries[0].title).not.toBe(res.entries[1].title);
  });
});

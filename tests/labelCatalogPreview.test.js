import { describe, it, expect } from "vitest";
import {
  previewLabelCatalog,
  LABEL_CATALOG_SCHEMA,
  MAX_CATALOG_ROWS,
  MAX_CATALOG_BYTES,
} from "../src/utils/labelCatalogPreview.js";
import fixture from "./fixtures/label-catalog.v1.json";
const preview = (rows) => previewLabelCatalog(JSON.stringify({ schema: LABEL_CATALOG_SCHEMA, rows }));
const rows = fixture.rows;
describe("ST-14 catalog preview", () => {
  it("recognizes all five types", () =>
    expect(preview(rows).map((r) => r.type)).toEqual(["warehouse", "rack", "kit", "equipment", "accessory"]));
  it("keeps the actual equipment, kit and accessory codes unchanged", () =>
    expect(
      preview(rows)
        .filter((r) => r.codeKind === "existing-asset-tag")
        .map((r) => r.code)
    ).toEqual(["KIT-010", "CAM-001-09", "ACC-003-04"]));
  it("separates proposed warehouse and rack identifiers", () =>
    expect(
      preview(rows)
        .slice(0, 2)
        .map((r) => r.code)
    ).toEqual(["LOC:WAREHOUSE:WH01", "LOC:RACK:R01"]));
  it("marks everything preview-only", () => expect(preview(rows).every((r) => r.previewOnly)).toBe(true));
  it("resolves parent and child relationships", () => {
    const result = preview(rows);
    expect(result[2].children).toEqual([{ id: "E01", name: "Synthetic camera", type: "equipment" }]);
    expect(result[4].parent).toEqual({ id: "E01", name: "Synthetic camera", type: "equipment" });
  });
  it("selects existing template sizes", () => {
    const result = preview(rows);
    expect(result[2].sizeMm).toEqual({ width: 100, height: 45 });
    expect(result[4].sizeMm).toEqual({ width: 51, height: 25 });
  });
  it("refuses duplicate record IDs regardless of case", () =>
    expect(() => preview([...rows, { ...rows[0], id: "wh01" }])).toThrow());
  it("refuses duplicate equipment tags regardless of case", () =>
    expect(() =>
      preview([...rows, { id: "NEW", type: "equipment", name: "Other", asset_tag: "cam-001-09" }])
    ).toThrow());
  it("refuses an asset tag colliding with a proposed location code", () =>
    expect(() =>
      preview([...rows, { id: "NEW", type: "equipment", name: "Other", asset_tag: "loc:rack:r01" }])
    ).toThrow());
  it("refuses an orphan accessory", () => expect(() => preview([{ ...rows[4], parent_id: "MISSING" }])).toThrow());
  it("refuses an accessory without a parent", () => expect(() => preview([{ ...rows[4], parent_id: null }])).toThrow());
  it("refuses a rack under an equipment item", () =>
    expect(() => preview(rows.map((r) => (r.id === "R01" ? { ...r, parent_id: "E01" } : r)))).toThrow());
  it("refuses self-parenting and cycles through incompatible types", () =>
    expect(() => preview(rows.map((r) => (r.id === "E01" ? { ...r, parent_id: "E01" } : r)))).toThrow());
  it("refuses an equipment tag on a warehouse", () =>
    expect(() => preview(rows.map((r) => (r.id === "WH01" ? { ...r, asset_tag: "E01" } : r)))).toThrow());
  it("refuses invalid location identifiers", () => expect(() => preview([{ ...rows[0], id: "bad/id" }])).toThrow());
  it("refuses missing asset tags and does not derive one from the name", () =>
    expect(() => preview([{ id: "NEW", type: "equipment", name: "Camera" }])).toThrow());
  it("does not include unknown fields or credentials in preview data or codes", () => {
    const result = preview(rows.map((r) => ({ ...r, token: "synthetic-secret", customer: "synthetic-private" })));
    expect(JSON.stringify(result)).not.toContain("synthetic-secret");
    expect(JSON.stringify(result)).not.toContain("synthetic-private");
    expect(result[3].code).toBe("CAM-001-09");
  });
  it("does not mutate input", () => {
    const before = JSON.stringify(rows);
    preview(rows);
    expect(JSON.stringify(rows)).toBe(before);
  });
  it("refuses malformed schema and oversized inputs", () => {
    expect(() => previewLabelCatalog("{}")).toThrow();
    expect(() => preview(Array(MAX_CATALOG_ROWS + 1).fill(rows[0]))).toThrow();
    expect(() => previewLabelCatalog(" ".repeat(MAX_CATALOG_BYTES + 1))).toThrow();
  });
});

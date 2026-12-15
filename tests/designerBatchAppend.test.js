import { describe, expect, it } from "vitest";
import { appendDesignerBatch } from "../src/utils/designerBatch.js";

describe("append designer selection", () => {
  it("preserves original selection order and does not duplicate item identities", () => {
    const a = { id: "a", sku: "CAM-A" };
    const b = { id: "b", sku: "LEN-B" };
    const c = { id: "c", sku: "LGT-C" };
    expect(appendDesignerBatch([a, b], [b, c, null, a])).toEqual([a, b, c]);
  });
  it("distinguishes asset records with different IDs", () => {
    const a = { id: "unit-a", sku: "CAM-A" };
    const b = { id: "unit-b", sku: "CAM-A" };
    expect(appendDesignerBatch([a], [b])).toEqual([a, b]);
  });
});

// Preview-only scope for custom sizes: the geometry proof covers rectangles and rounded
// rectangles. Cable flags validate and measure, but have no proof yet, and must not reach print.

import { describe, it, expect } from "vitest";
import { geometryProofSupports, validateCustomSize, CUSTOM_SHAPES } from "../src/utils/customDimensions.js";
import { customTemplateId } from "../src/utils/customTemplate.js";

describe("custom size preview scope", () => {
  it("supports the geometry proof for rectangles and rounded rectangles only", () => {
    expect(geometryProofSupports("rect")).toBe(true);
    expect(geometryProofSupports("rounded")).toBe(true);
    expect(geometryProofSupports("cable")).toBe(false);
    expect(geometryProofSupports(undefined)).toBe(false);
  });

  it("validates a cable flag but has no proof for it", () => {
    const size = validateCustomSize({ w: 70, h: 30, shape: "cable" });
    expect(size.ok).toBe(true);
    expect(geometryProofSupports(size.size.shape)).toBe(false);
    expect(() => customTemplateId(size.size)).toThrow();
  });

  it("every shape the panel offers is either proven or explicitly marked unsupported", () => {
    for (const shape of CUSTOM_SHAPES) {
      expect(typeof geometryProofSupports(shape)).toBe("boolean");
    }
  });
});

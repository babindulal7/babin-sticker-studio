import { describe, it, expect } from "vitest";
import { labelQrValue } from "../src/config/tokens.js";

describe("Label QR content (RULING 2026-12-08, O-31)", () => {
  it("holds the bare SKU, the same value as the barcode", () => {
    expect(labelQrValue("CAM-FX3-01")).toBe("CAM-FX3-01");
  });

  it("never holds a URL", () => {
    expect(labelQrValue("CAM-FX3-01")).not.toContain("http");
    expect(labelQrValue("CAM-FX3-01")).not.toContain("/");
  });

  it("trims stray spaces and gives an empty value for a missing SKU", () => {
    expect(labelQrValue("  CAM-FX3-01 ")).toBe("CAM-FX3-01");
    expect(labelQrValue(undefined)).toBe("");
  });
});

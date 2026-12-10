import { describe, it, expect } from "vitest";
import { placementAdvice, AVOID_ZONES } from "../src/utils/placementGuide.js";
describe("placement guide", () => {
  it("refuses every protected zone", () => {
    for (const zone of AVOID_ZONES)
      expect(placementAdvice({ surface: "flat", widthMm: 100, heightMm: 45, avoid: [zone] }).ok).toBe(false);
  });
  it("suggests the largest fitting standard label", () =>
    expect(placementAdvice({ surface: "flat", widthMm: 55, heightMm: 26 }).sizeMm).toEqual([51, 25]));
  it("provides a case alternative on a small surface", () =>
    expect(placementAdvice({ surface: "tiny", widthMm: 12, heightMm: 10 }).alternative).toContain("case"));
  it("rejects invalid measurement and unknown zones", () => {
    expect(placementAdvice({ surface: "flat", widthMm: 0, heightMm: 10 }).ok).toBe(false);
    expect(placementAdvice({ surface: "flat", widthMm: 50, heightMm: 20, avoid: ["unknown"] }).ok).toBe(false);
  });
  it("rejects a too small clear area", () =>
    expect(placementAdvice({ surface: "flat", widthMm: 31, heightMm: 9 }).ok).toBe(false));
});

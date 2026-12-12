import { describe, it, expect } from "vitest";
import { parseMm, validateCustomSize } from "../src/utils/customDimensions.js";

// Typed custom sizes: a refused entry must be reported with the field that failed, and it must never
// produce a size. The numbers stay with the caller, so a refused entry does not clear what was typed.
describe("typed custom size entry", () => {
  it("accepts typed millimetre numbers, including decimals, and keeps them as numbers", () => {
    const result = validateCustomSize({ shape: "rect", w: " 47.5 ", h: "23.5" });
    expect(result.ok).toBe(true);
    expect(result.size).toEqual({ shape: "rect", w: 47.5, h: 23.5, radius: 0 });
  });

  it("refuses zero, negative, infinite, non-numeric and comma-decimal widths", () => {
    for (const bad of [0, -5, Infinity, NaN, "abc", "", "12,5"]) {
      const result = validateCustomSize({ shape: "rect", w: bad, h: 20 });
      expect(result.ok, `width ${String(bad)}`).toBe(false);
      expect(result.errors.join(" ")).toMatch(/Width/);
      expect(result.size).toBeNull();
    }
  });

  it("refuses zero, negative, infinite and non-numeric heights", () => {
    for (const bad of [0, -5, Infinity, NaN, "abc"]) {
      const result = validateCustomSize({ shape: "rect", w: 40, h: bad });
      expect(result.ok, `height ${String(bad)}`).toBe(false);
      expect(result.errors.join(" ")).toMatch(/Height/);
      expect(result.size).toBeNull();
    }
  });

  it("requires a corner radius above zero, at most half the shorter side, for a rounded rectangle", () => {
    expect(validateCustomSize({ shape: "rounded", w: 50, h: 20, radius: 0 }).ok).toBe(false);
    expect(validateCustomSize({ shape: "rounded", w: 50, h: 20, radius: 10.5 }).ok).toBe(false);
    expect(validateCustomSize({ shape: "rounded", w: 50, h: 20, radius: 10 }).ok).toBe(true);
  });

  it("does not change the input it was given", () => {
    const typed = Object.freeze({ shape: "rect", w: "40", h: "20" });
    expect(() => validateCustomSize(typed)).not.toThrow();
    expect(typed).toEqual({ shape: "rect", w: "40", h: "20" });
  });
});

describe("parseMm", () => {
  it("reads typed numbers and rejects everything else", () => {
    expect(parseMm("  12.5 ")).toBe(12.5);
    expect(parseMm(7)).toBe(7);
    expect(parseMm("12,5")).toBeNull();
    expect(parseMm("")).toBeNull();
    expect(parseMm(Infinity)).toBeNull();
    expect(parseMm(NaN)).toBeNull();
    expect(parseMm(undefined)).toBeNull();
  });
});

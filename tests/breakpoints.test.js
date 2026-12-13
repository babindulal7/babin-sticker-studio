import { describe, it, expect } from "vitest";
import { BP_DESKTOP, BP_PHONE, isCompactWidth, isPhoneWidth, navModeFor } from "../src/config/breakpoints.js";

describe("navModeFor", () => {
  it("uses the bottom bar below 768", () => {
    expect(navModeFor(320)).toBe("bar");
    expect(navModeFor(767)).toBe("bar");
  });

  it("uses the rail from 768 up to 1279", () => {
    expect(navModeFor(768)).toBe("rail");
    expect(navModeFor(1024)).toBe("rail");
    expect(navModeFor(1279)).toBe("rail");
  });

  it("uses the full sidebar from 1280", () => {
    expect(navModeFor(1280)).toBe("full");
    expect(navModeFor(1920)).toBe("full");
  });

  it("collapses the desktop sidebar to the rail on request, but never below the rail", () => {
    expect(navModeFor(1440, true)).toBe("rail");
    expect(navModeFor(500, true)).toBe("bar");
  });
});

describe("width helpers", () => {
  it("keep to the two OS bands", () => {
    expect([BP_PHONE, BP_DESKTOP]).toEqual([768, 1280]);
    expect(isPhoneWidth(767)).toBe(true);
    expect(isPhoneWidth(768)).toBe(false);
    expect(isCompactWidth(1279)).toBe(true);
    expect(isCompactWidth(1280)).toBe(false);
  });
});

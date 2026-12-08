import { describe, it, expect } from "vitest";
import { STICKER_COLOURS, codeQuietZoneMm, blackOnThermal } from "../src/config/tokens.js";

describe("sticker colours", () => {
  it("offers white, black and yellow, with black as true black", () => {
    expect(STICKER_COLOURS.map((c) => c.id)).toEqual(["light", "dark", "warning"]);
    expect(STICKER_COLOURS.find((c) => c.id === "dark").swatch).toBe("#000000");
  });

  it("puts no extra margin round codes on white stickers", () => {
    expect(codeQuietZoneMm("light", 30)).toBe(0);
  });

  it("puts a white quiet zone round codes on black and yellow stickers", () => {
    expect(codeQuietZoneMm("dark", 30)).toBeGreaterThanOrEqual(1);
    expect(codeQuietZoneMm("warning", 45)).toBeGreaterThanOrEqual(1);
    expect(codeQuietZoneMm("dark", 10)).toBeGreaterThan(0);
  });

  it("warns only when black stickers go to the thermal roll", () => {
    expect(blackOnThermal("Roll", ["light", "dark"])).toBe(true);
    expect(blackOnThermal("A4", ["dark"])).toBe(false);
    expect(blackOnThermal("Roll", ["light", "warning"])).toBe(false);
  });
});

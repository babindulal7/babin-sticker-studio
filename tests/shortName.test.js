import { describe, it, expect } from "vitest";
import { fitsInLines } from "../src/config/fonts.js";
import { labelName } from "../src/config/tokens.js";

const LONG = "Sony FX3 Cinema Line Camera Kit";

describe("fitsInLines", () => {
  it("fits a short name on one line", () => {
    expect(fitsInLines("Camera", 3, 40, 1)).toBe(true);
  });

  it("does not fit a long name on one line", () => {
    expect(fitsInLines(LONG, 3, 40, 1)).toBe(false);
  });

  it("fits a long name once it may wrap onto a second line", () => {
    expect(fitsInLines(LONG, 3, 40, 2)).toBe(true);
  });

  it("never fits a word wider than the line, since it would be cut mid-word", () => {
    expect(fitsInLines("Supercalifragilisticexpialidocious", 3, 20, 3)).toBe(false);
  });
});

describe("labelName", () => {
  const item = { name: LONG, shortName: "FX3 Kit" };

  it("prints the full name when it fits", () => {
    expect(labelName({ name: "Tripod", shortName: "Tri" }, 3, 40, 1)).toBe("Tripod");
  });

  it("prints the short name when the full name would be cut off", () => {
    expect(labelName(item, 3, 40, 1)).toBe("FX3 Kit");
  });

  it("keeps the full name when a two-line label can still hold it", () => {
    expect(labelName(item, 3, 40, 2)).toBe(LONG);
  });

  it("prints the full name when no short name is set", () => {
    expect(labelName({ name: LONG }, 3, 40, 1)).toBe(LONG);
  });

  it("ignores a blank short name", () => {
    expect(labelName({ name: LONG, shortName: "   " }, 3, 40, 1)).toBe(LONG);
  });

  it("falls back to the default name when the item has none", () => {
    expect(labelName({}, 3, 40, 1)).toBe("Equipment Item");
  });
});

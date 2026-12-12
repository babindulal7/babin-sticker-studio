// The text a cut line prints, and the sentence the designer and the import preview say about it. The browser suite checks
// the real drawn labels; these tests use a stand-in fit check.
import { describe, it, expect } from "vitest";
import { cutShortReport, onLabelSettled, printedPrefix } from "../src/utils/textFit.js";

// A stand-in for the browser's fit check: a text fits when it is at most `max` characters long.
const upTo = (max) => (text) => text.length <= max;

describe("the text a cut line prints", () => {
  it("is the longest start of the value that fits", () => {
    expect(printedPrefix("abcdef", upTo(3))).toBe("abc");
    expect(printedPrefix("abcdef", upTo(5))).toBe("abcde");
  });

  it("counts the ellipsis in the fit when the label draws one", () => {
    expect(printedPrefix("abcdef", upTo(3), { ellipsis: true })).toBe("ab…");
  });

  it("trims the space before the ellipsis, so the printed text does not end in a gap", () => {
    // With a room of four, "ab " and its ellipsis would fit as "ab …", so only the trimmed "ab…" tells the two apart.
    expect(printedPrefix("ab cd", upTo(4), { ellipsis: true })).toBe("ab…");
    expect(printedPrefix("Sony FX3 Full", upTo(9), { ellipsis: true })).toBe("Sony FX3…");
  });

  it("is empty when nothing fits, and the ellipsis alone only when the ellipsis fits", () => {
    expect(printedPrefix("abcdef", upTo(0))).toBe("");
    expect(printedPrefix("abcdef", upTo(0), { ellipsis: true })).toBe("");
    expect(printedPrefix("abcdef", upTo(1), { ellipsis: true })).toBe("…");
  });

  it("works on whole characters, so it never ends inside a surrogate pair", () => {
    // "😀" is two UTF-16 units; a search over units would stop after its high half.
    const twoCharacters = (text) => Array.from(text).length <= 2;
    expect(printedPrefix("a😀b", twoCharacters)).toBe("a😀");
  });

  it("searches by halves, so a long value is measured in a few steps", () => {
    let calls = 0;
    const fits = (text) => {
      calls += 1;
      return text.length <= 40;
    };
    expect(printedPrefix("x".repeat(100), fits)).toBe("x".repeat(40));
    expect(calls).toBeLessThanOrEqual(8);
  });
});

describe("the sentence about text cut short", () => {
  it("says the text fits when nothing is cut", () => {
    expect(cutShortReport([])).toBe("All text fits this label.");
    expect(cutShortReport()).toBe("All text fits this label.");
  });

  it("names each cut line with the text it prints and its full value", () => {
    expect(
      cutShortReport([
        { full: "Sony FX3 Full-Frame Cinema", printed: "Sony FX3…" },
        { full: "Tripod", printed: "" },
      ])
    ).toBe(
      'Cut short on this label: "Sony FX3…" (value "Sony FX3 Full-Frame Cinema"), nothing (value "Tripod"). Shorten the value, or give this item a short name.'
    );
  });
});

describe("watching a label until it has settled", () => {
  it("returns a way to stop the watch, which is safe with no document or label to watch", () => {
    const stop = onLabelSettled(null, () => {});
    expect(typeof stop).toBe("function");
    expect(() => stop()).not.toThrow();
  });
});

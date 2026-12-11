// ST-C02 preview samples and the check for text cut short on a drawn label. The layout numbers here stand in for what
// a browser measures; the browser suite checks the real drawn label.
import { describe, it, expect } from "vitest";
import { PREVIEW_SAMPLES, previewSampleItem, widestGlyphs } from "../src/utils/previewSamples.js";
import { SHORTENED_ATTR, markShortenedText } from "../src/utils/textFit.js";
import { emWidth } from "../src/config/fonts.js";

const record = {
  id: "a",
  name: "Sony FX3",
  shortName: "FX3",
  sku: "CAM-FX3-01",
  category: "Camera",
  serial_number: "123",
  cableLength: "5 m",
};
const library = [
  record,
  {
    id: "b",
    name: "Lens 24-70mm f/2.8 GM II with hood and case",
    shortName: "24-70",
    sku: "LNS-2470-01",
    category: "Lens",
  },
  { id: "c", name: "Tripod", sku: "TRI-01", category: "Support" },
];

describe("preview samples", () => {
  it("lists the record first, then the three samples", () => {
    expect(PREVIEW_SAMPLES.map((s) => s.id)).toEqual(["record", "longest", "widest", "missing"]);
  });

  it("draws the record itself, unchanged, for the record sample and for anything unknown", () => {
    expect(previewSampleItem("record", record, library)).toBe(record);
    expect(previewSampleItem("no-such-sample", record, library)).toBe(record);
  });

  it("copies the longest name in the library with its short name, and never changes the record", () => {
    const shown = previewSampleItem("longest", record, library);
    expect(shown).toMatchObject({ id: "a", name: "Lens 24-70mm f/2.8 GM II with hood and case", shortName: "24-70" });
    expect(record.name).toBe("Sony FX3");
  });

  it("keeps the record when the library has nothing to compare with", () => {
    expect(previewSampleItem("longest", record, [])).toBe(record);
    expect(previewSampleItem("longest", record, undefined)).toBe(record);
  });

  it("uses the widest printable characters of the sticker font in a name and a code", () => {
    const glyphs = widestGlyphs(6);
    expect(glyphs).toHaveLength(6);
    const widest = emWidth(glyphs[0]);
    const printable = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i));
    expect(printable.every((c) => emWidth(c) <= widest)).toBe(true);
    const shown = previewSampleItem("widest", record, library);
    expect(shown.name).toContain(glyphs.join(""));
    expect(shown.sku).toBe(`${glyphs.join("")}-${glyphs.join("")}-${glyphs.join("")}`);
    expect(shown.serial_number).toBe("");
    expect(shown.shortName).toBe("");
  });

  it("blanks the optional fields for the missing sample, so the label shows its own fallbacks", () => {
    const shown = previewSampleItem("missing", record, library);
    expect(shown).toMatchObject({ name: "", shortName: "", serial_number: "", cableLength: "", category: "" });
    expect(shown.sku).toBe("CAM-FX3-01");
  });
});

describe("text cut short on a drawn label", () => {
  // A stand-in for a drawn element with the measurements a browser reports.
  const line = (text, { wide = false, tall = false, children = [] } = {}) => ({
    textContent: text,
    children,
    scrollWidth: wide ? 120 : 60,
    clientWidth: 60,
    scrollHeight: tall ? 30 : 10,
    clientHeight: 10,
    attributes: {},
    setAttribute(key, value) {
      this.attributes[key] = value;
    },
    removeAttribute(key) {
      delete this.attributes[key];
    },
  });
  const drawn = (elements) => ({
    querySelectorAll(selector) {
      if (selector === `[${SHORTENED_ATTR}]`) return elements.filter((el) => el.attributes[SHORTENED_ATTR]);
      if (selector.includes("overflow: hidden")) return elements;
      return [];
    },
  });

  it("names and marks each text line wider or taller than its box, once, and skips frames", () => {
    const wide = line("Sony FX3 Full-Frame Cinema", { wide: true });
    const tall = line("Second line", { tall: true });
    const fits = line("SKU-1");
    const frame = line("", { children: [wide] });
    expect(markShortenedText(drawn([wide, tall, fits, frame]))).toEqual(["Sony FX3 Full-Frame Cinema", "Second line"]);
    expect(wide.attributes[SHORTENED_ATTR]).toBe("true");
    expect(fits.attributes[SHORTENED_ATTR]).toBeUndefined();
  });

  it("clears an earlier mark once the line fits again", () => {
    const wide = line("Name", { wide: true });
    markShortenedText(drawn([wide]));
    expect(wide.attributes[SHORTENED_ATTR]).toBe("true");
    wide.scrollWidth = 60;
    expect(markShortenedText(drawn([wide]))).toEqual([]);
    expect(wide.attributes[SHORTENED_ATTR]).toBeUndefined();
  });

  it("finds nothing without a drawn label", () => {
    expect(markShortenedText(null)).toEqual([]);
    expect(markShortenedText({})).toEqual([]);
  });
});

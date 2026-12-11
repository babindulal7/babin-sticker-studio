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
    expect(markShortenedText(drawn([wide, tall, fits, frame]))).toEqual([
      { full: "Sony FX3 Full-Frame Cinema", printed: "Sony FX3 Full-Frame Cinema" },
      { full: "Second line", printed: "Second line" },
    ]);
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

  it("does not count a line as cut for the font's own metrics, only for an overhang past a quarter of its font size", () => {
    const metrics = { ...line("CAM-FX3-01"), style: { fontSize: "34px" }, scrollHeight: 13 };
    const overhang = { ...line("CAM-FX3-01"), style: { fontSize: "34px" }, scrollHeight: 20 };
    expect(markShortenedText(drawn([metrics]))).toEqual([]);
    expect(markShortenedText(drawn([overhang]))).toEqual([{ full: "CAM-FX3-01", printed: "CAM-FX3-01" }]);
  });

  // A drawn line with one text node, measured the way a browser measures it here: each character is 6 px wide, and the
  // box is 60 px wide.
  const measured = (text, { ellipsis = false, wrap = false, clamp = false, clip = false } = {}) => {
    const node = { nodeType: 3, nodeValue: text };
    let style = {};
    if (ellipsis) style = { whiteSpace: "nowrap", textOverflow: "ellipsis" };
    if (wrap) style = { whiteSpace: "normal", textOverflow: "ellipsis" };
    // The designer's name line: wrapped, and clamped to a number of lines in a -webkit-box.
    if (clamp) style = { whiteSpace: "normal", textOverflow: "ellipsis", display: "-webkit-box", webkitLineClamp: "2" };
    // The SKU line: kept as typed, and clipped at the edge with no ellipsis.
    if (clip) style = { whiteSpace: "pre", textOverflow: "clip" };
    return {
      textContent: text,
      children: [],
      childNodes: [node],
      style,
      get scrollWidth() {
        return node.nodeValue.length * 6;
      },
      clientWidth: 60,
      scrollHeight: 10,
      clientHeight: 10,
      attributes: {},
      setAttribute(key, value) {
        this.attributes[key] = value;
      },
      removeAttribute(key) {
        delete this.attributes[key];
      },
    };
  };

  it("reports the text a cut line prints: the start of the value that fits, with the ellipsis when the label draws one", () => {
    expect(markShortenedText(drawn([measured("Sony FX3 Full-Frame Cinema")]))).toEqual([
      { full: "Sony FX3 Full-Frame Cinema", printed: "Sony FX3 F" },
    ]);
    expect(markShortenedText(drawn([measured("Lens 24-70mm f/2.8 GM II", { ellipsis: true })]))).toEqual([
      { full: "Lens 24-70mm f/2.8 GM II", printed: "Lens 24-7…" },
    ]);
  });

  it("adds no ellipsis to a plain wrap, which the browser clips after its last whole line", () => {
    const [found] = markShortenedText(drawn([measured("Sony FX3 Full-Frame Cinema", { wrap: true })]));
    expect(found.printed).toBe("Sony FX3 F");
  });

  it("adds the ellipsis to a clamped name, since the browser draws one on the clamped last line", () => {
    const [found] = markShortenedText(drawn([measured("Sony FX3 Full-Frame Cinema", { clamp: true })]));
    expect(found.printed).toBe("Sony FX3…");
  });

  it("adds no ellipsis to a line that is kept as typed and clipped, such as the SKU", () => {
    const [found] = markShortenedText(drawn([measured("Sony FX3 Full-Frame Cinema", { clip: true })]));
    expect(found.printed).toBe("Sony FX3 F");
  });

  it("returns each value and printed text pair once, so a value cut at two sizes keeps the text each size prints", () => {
    const plain = measured("Sony FX3 Full-Frame Cinema");
    const dotted = measured("Sony FX3 Full-Frame Cinema", { ellipsis: true });
    const again = measured("Sony FX3 Full-Frame Cinema");
    expect(markShortenedText(drawn([plain, dotted, again]))).toEqual([
      { full: "Sony FX3 Full-Frame Cinema", printed: "Sony FX3 F" },
      { full: "Sony FX3 Full-Frame Cinema", printed: "Sony FX3…" },
    ]);
  });

  it("puts the label's own text back after measuring", () => {
    const el = measured("Sony FX3 Full-Frame Cinema", { ellipsis: true });
    markShortenedText(drawn([el]));
    expect(el.childNodes[0].nodeValue).toBe("Sony FX3 Full-Frame Cinema");
  });

  it("prints the whole value of a line whose text is not a single node", () => {
    const split = measured("Sony FX3 Full-Frame Cinema");
    split.childNodes = [
      { nodeType: 3, nodeValue: "Sony FX3 " },
      { nodeType: 3, nodeValue: "Full-Frame Cinema" },
    ];
    expect(markShortenedText(drawn([split]))).toEqual([
      { full: "Sony FX3 Full-Frame Cinema", printed: "Sony FX3 Full-Frame Cinema" },
    ]);
  });
});

import { describe, it, expect } from "vitest";
import { packSheets } from "../src/utils/sheetPacking.js";
import { cutterKeepClear, CUT_MARGIN_MM, CUT_GAP_MM } from "../src/utils/cutterUtils.js";

const many = (n, w, h) => Array.from({ length: n }, (_, i) => ({ w, h, id: `${w}x${h}-${i}` }));
const overlap = (a, b, gap) =>
  a.x < b.x + b.w + gap - 1e-6 &&
  b.x < a.x + a.w + gap - 1e-6 &&
  a.y < b.y + b.h + gap - 1e-6 &&
  b.y < a.y + a.h + gap - 1e-6;

function checkPages(pages, { pageW, pageH, margin, gap, keepClear = [] }) {
  pages.forEach((page) => {
    page.items.forEach((a, i) => {
      expect(a.x >= margin - 1e-6 && a.y >= margin - 1e-6).toBe(true);
      expect(a.x + a.w <= pageW - margin + 1e-6 && a.y + a.h <= pageH - margin + 1e-6).toBe(true);
      page.items.forEach((b, j) => {
        if (j > i) expect(overlap(a, b, gap)).toBe(false);
      });
      keepClear.forEach((k) => expect(overlap(a, k, gap)).toBe(false));
    });
  });
}

describe("packSheets", () => {
  it("places every label without overlaps, inside the margins", () => {
    const items = [
      ...many(10, 38, 19),
      ...many(6, 51, 25),
      ...many(3, 70, 30),
      ...many(6, 98, 15),
      ...many(2, 100, 45),
    ];
    const opts = { pageW: 210, pageH: 297, margin: 5, gap: 1.5, allowRotate: true };
    const { pages, unplaced } = packSheets(items, opts);
    expect(unplaced).toHaveLength(0);
    expect(pages.reduce((n, p) => n + p.items.length, 0)).toBe(items.length);
    checkPages(pages, opts);
  });

  it("fits 60 labels of 38 x 19 mm on one A4 sheet", () => {
    const { pages } = packSheets(many(60, 38, 19), {
      pageW: 210,
      pageH: 297,
      margin: 5,
      gap: 1.5,
      allowRotate: true,
    });
    expect(pages).toHaveLength(1);
  });

  it("keeps cutter marks and the ruler band clear", () => {
    const keepClear = cutterKeepClear(210, 297);
    const opts = {
      pageW: 210,
      pageH: 297,
      margin: CUT_MARGIN_MM,
      gap: CUT_GAP_MM,
      keepClear,
      allowRotate: true,
    };
    const { pages, unplaced } = packSheets(many(80, 45, 25), opts);
    expect(unplaced).toHaveLength(0);
    checkPages(pages, opts);
  });

  it("turns a label only when that helps, and swaps its footprint", () => {
    const flat = packSheets(many(4, 51, 25), { allowRotate: true });
    expect(flat.pages[0].items.every((p) => !p.rotated)).toBe(true);
    const { pages } = packSheets(many(60, 38, 19), {
      pageW: 210,
      pageH: 297,
      margin: 11,
      gap: 2,
      allowRotate: true,
    });
    pages.forEach((pg) =>
      pg.items.forEach((p) => expect(p.rotated ? p.w === 19 && p.h === 38 : p.w === 38 && p.h === 19).toBe(true))
    );
  });

  it("reports a label too big for the page instead of looping", () => {
    const { pages, unplaced } = packSheets(
      [
        { w: 300, h: 300 },
        { w: 38, h: 19 },
      ],
      { allowRotate: true }
    );
    expect(unplaced).toHaveLength(1);
    expect(pages).toHaveLength(1);
  });

  it("keeps sequenced labels of one size in queue order", () => {
    const { pages } = packSheets(many(12, 51, 25), { allowRotate: false });
    expect(pages[0].items.map((p) => p.item.id)).toEqual(many(12, 51, 25).map((i) => i.id));
  });
});

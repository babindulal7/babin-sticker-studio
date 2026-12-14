import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { THUMBNAIL_LIMIT, sheetThumbnail, thumbnailPages } from "../src/utils/sheetThumbnails.js";
import { SheetThumbnails } from "../src/components/print/SheetThumbnails.jsx";

const rect = { w: 60, h: 40 };
const round = { w: 40, h: 40, shape: "circle" };
const page = (n, t = rect) => ({
  items: Array.from({ length: n }, (_, i) => ({ x: 10, y: 10 + i * 45, w: t.w, h: t.h, t })),
});

describe("sheet thumbnails", () => {
  it("scales an A4 page to the box on its longest side", () => {
    const thumb = sheetThumbnail(page(2), { pageW: 210, pageH: 297, maxPx: 99 });
    expect(thumb.height).toBeCloseTo(99);
    expect(thumb.width).toBeCloseTo(70);
    expect(thumb.count).toBe(2);
    expect(thumb.labels[1]).toMatchObject({ round: false });
    expect(thumb.labels[1].y).toBeCloseTo(55 / 3);
    expect(thumb.labels[1].w).toBeCloseTo(20);
  });

  it("keeps a landscape sheet wider than tall and marks round labels", () => {
    const thumb = sheetThumbnail(page(1, round), { pageW: 297, pageH: 210, maxPx: 72 });
    expect(thumb.width).toBeCloseTo(72);
    expect(thumb.height).toBeLessThan(thumb.width);
    expect(thumb.labels[0].round).toBe(true);
  });

  it("shows used areas only on the first sheet", () => {
    const usedAreas = [{ x: 0, y: 0, w: 105, h: 50 }];
    expect(sheetThumbnail(page(1), { pageW: 210, pageH: 297, usedAreas, first: true }).used).toHaveLength(1);
    expect(sheetThumbnail(page(1), { pageW: 210, pageH: 297, usedAreas }).used).toHaveLength(0);
  });

  it("draws an empty or odd page without failing", () => {
    expect(sheetThumbnail(null, {}).count).toBe(0);
    expect(sheetThumbnail({ items: "x" }, { pageW: -1, pageH: 0 }).width).toBeGreaterThan(0);
  });

  it("draws up to the limit and counts the rest", () => {
    const pages = Array.from({ length: THUMBNAIL_LIMIT + 5 }, () => page(1));
    expect(thumbnailPages(pages)).toMatchObject({ hidden: 5 });
    expect(thumbnailPages(pages).shown).toHaveLength(THUMBNAIL_LIMIT);
    expect(thumbnailPages(null)).toEqual({ shown: [], hidden: 0 });
  });

  it("renders one button per page, marks the shown page and names its label count", () => {
    const html = renderToStaticMarkup(
      <SheetThumbnails pages={[page(4), page(1)]} pageW={210} pageH={297} activeIndex={1} onPick={() => {}} />
    );
    expect(html).toContain('aria-label="Page 1, 4 labels"');
    expect(html).toContain('aria-label="Page 2, 1 label"');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html.indexOf('aria-current="page"')).toBeGreaterThan(html.indexOf("Page 1, 4 labels"));
  });

  it("draws nothing for a one-page job", () => {
    expect(renderToStaticMarkup(<SheetThumbnails pages={[page(3)]} pageW={210} pageH={297} onPick={() => {}} />)).toBe(
      ""
    );
  });

  it("says how many pages are past the limit", () => {
    const pages = Array.from({ length: THUMBNAIL_LIMIT + 2 }, () => page(1));
    const html = renderToStaticMarkup(<SheetThumbnails pages={pages} pageW={210} pageH={297} onPick={() => {}} />);
    expect(html).toContain("2 more pages: use Go to page.");
  });
});

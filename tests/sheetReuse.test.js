import { describe, it, expect } from "vitest";
import { cellsToRects, rectsToCells } from "../src/components/print/SheetReuseEditor.jsx";

describe("used-area grid", () => {
  it("turns runs of used cells into rectangles clipped to the page", () => {
    const cols = 14;
    const rows = 20;
    const cells = new Array(cols * rows).fill(false);
    for (let c = 0; c < cols; c++) cells[c] = true; // whole first row
    cells[19 * cols + 13] = true; // bottom-right cell, cut short by the page edge
    const rects = cellsToRects(cells, cols, rows, 210, 297);
    expect(rects).toEqual([
      { x: 0, y: 0, w: 210, h: 15 },
      { x: 195, y: 285, w: 15, h: 12 },
    ]);
    expect(rectsToCells(rects, cols, rows)).toEqual(cells);
  });
});

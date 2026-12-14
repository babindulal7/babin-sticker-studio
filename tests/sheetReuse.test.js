import { describe, it, expect } from "vitest";
import {
  SAVED_SHEETS_READ_ERROR,
  TAP_SLOP_PX,
  cellsToRects,
  isTapMove,
  readSavedSheets,
  rectsToCells,
  touchTapsAndScrolls,
} from "../src/components/print/SheetReuseEditor.jsx";

describe("saved sheets read", () => {
  it("a successful read with nothing saved is an empty list and no error", () => {
    expect(readSavedSheets({ ok: true, value: null, error: null })).toEqual({ ok: true, list: [], error: "" });
  });

  it("a successful read returns the saved list as it is", () => {
    const list = [{ name: "Shelf sheet 3", paperSize: "A4", orientation: "portrait", used: [] }];
    expect(readSavedSheets({ ok: true, value: list, error: null })).toEqual({ ok: true, list, error: "" });
  });

  it("a failed read is not ok, shows the error, and does not pretend the saved list is empty", () => {
    const read = readSavedSheets({ ok: false, value: null, error: "The saved data could not be read (disk)." });
    expect(read.ok).toBe(false);
    expect(read.error).toBe(SAVED_SHEETS_READ_ERROR);
    expect(read.error).toMatch(/nothing is written over them/);
    expect(read.list).toEqual([]);
  });

  it("a saved value that is not a list is treated as an unreadable list, so nothing is written over it", () => {
    const read = readSavedSheets({ ok: true, value: { name: "not a list" }, error: null });
    expect(read.ok).toBe(false);
    expect(read.error).toBe(SAVED_SHEETS_READ_ERROR);
  });

  it("a missing result is not ok", () => {
    expect(readSavedSheets(undefined).ok).toBe(false);
  });
});

describe("touch tap or scroll", () => {
  const start = { x: 100, y: 100 };

  it("a touch that does not move is a tap", () => {
    expect(isTapMove(start, { x: 100, y: 100 })).toBe(false);
    expect(isTapMove(start, { x: 100 + TAP_SLOP_PX, y: 100 })).toBe(false);
  });

  it("a touch that moves past the slop is a scroll, not a tap", () => {
    expect(isTapMove(start, { x: 100, y: 100 + TAP_SLOP_PX + 1 })).toBe(true);
    expect(isTapMove(start, { x: 60, y: 60 })).toBe(true);
  });
});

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

describe("touch in the sheet grid", () => {
  it("is a tap, which may scroll, only on a coarse screen", () => {
    expect(touchTapsAndScrolls("touch", true)).toBe(true);
    expect(touchTapsAndScrolls("touch", false)).toBe(false);
  });

  it("leaves mouse and pen to paint, on any screen", () => {
    expect(touchTapsAndScrolls("mouse", true)).toBe(false);
    expect(touchTapsAndScrolls("mouse", false)).toBe(false);
    expect(touchTapsAndScrolls("pen", true)).toBe(false);
    expect(touchTapsAndScrolls("pen", false)).toBe(false);
  });
});

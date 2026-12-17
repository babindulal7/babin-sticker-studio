// Undo and redo for a whole design in the Designer: sizes, colour, code, layers and copies.
import { describe, it, expect } from "vitest";
import {
  EMPTY_HISTORY,
  HISTORY_LIMIT,
  changeKind,
  recordChange,
  redoStep,
  undoStep,
} from "../src/utils/designHistory.js";

describe("design history", () => {
  it("undoes and redoes one step at a time", () => {
    let h = recordChange(EMPTY_HISTORY, "white");
    h = recordChange(h, "black"); // the design is now yellow
    const first = undoStep(h, "yellow");
    expect(first.snapshot).toBe("black");
    const second = undoStep(first.history, "black");
    expect(second.snapshot).toBe("white");
    expect(undoStep(second.history, "white")).toBeNull();

    const redo = redoStep(second.history, "white");
    expect(redo.snapshot).toBe("black");
    expect(redoStep(redo.history, "black").snapshot).toBe("yellow");
  });

  it("has nothing to undo or redo at the start", () => {
    expect(undoStep(EMPTY_HISTORY, "white")).toBeNull();
    expect(redoStep(EMPTY_HISTORY, "white")).toBeNull();
  });

  it("forgets the redo steps after a new change", () => {
    const undone = undoStep(recordChange(EMPTY_HISTORY, "white"), "black");
    expect(undone.history.future).toEqual(["black"]);
    expect(recordChange(undone.history, "white").future).toEqual([]);
  });

  it("joins quick changes into one step that goes back to where they began", () => {
    let h = recordChange(EMPTY_HISTORY, "x=0");
    h = recordChange(h, "x=1", { merge: true });
    h = recordChange(h, "x=2", { merge: true });
    expect(h.past).toEqual(["x=0"]);
    expect(undoStep(h, "x=3").snapshot).toBe("x=0");
  });

  it("leaves no step when quick changes end where they began", () => {
    let h = recordChange(EMPTY_HISTORY, "white");
    h = recordChange(h, "black", { merge: true, present: "white" });
    expect(h.past).toEqual([]);
  });

  it("still records the first change when it is asked to join with nothing before it", () => {
    expect(recordChange(EMPTY_HISTORY, "white", { merge: true }).past).toEqual(["white"]);
  });

  it(`keeps the last ${HISTORY_LIMIT} steps`, () => {
    let h = EMPTY_HISTORY;
    for (let i = 0; i < HISTORY_LIMIT + 5; i += 1) h = recordChange(h, i);
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    expect(h.past[0]).toBe(5);
  });

  it("does not change the history it is given", () => {
    const h = recordChange(EMPTY_HISTORY, "white");
    undoStep(h, "black");
    expect(h).toEqual({ past: ["white"], future: [] });
    expect(EMPTY_HISTORY).toEqual({ past: [], future: [] });
  });
});

describe("changeKind", () => {
  it("is the same for two colours in a row, and differs from a size", () => {
    expect(changeKind({ theme: "light" }, { theme: "dark" })).toBe(changeKind({ theme: "dark" }, { theme: "warning" }));
    expect(changeKind({ theme: "light", size: "t3" }, { theme: "light", size: "t2" })).toBe("size");
  });

  it("keeps turning a layer layout on apart from moving a layer", () => {
    const on = changeKind({ artworkBySize: {} }, { artworkBySize: { t3: [1] } });
    const move = changeKind({ artworkBySize: { t3: [1] } }, { artworkBySize: { t3: [2] } });
    expect(on).not.toBe(move);
  });
});

// Regression: a canvas drag is one undo step. FreeDesignerWorkspace writes every moved document straight into
// history.present (onLiveChange), so the pointer-up commit used to find nothing new to record and the pre-drag
// document never reached the undo stack. The commit now passes the gesture's base document as `before`.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createBlankDesign, createLayer } from "../src/utils/freeDesignDoc.js";
import { createHistoryStack, moveLayers, pushHistory, redoHistory, undoHistory } from "../src/utils/freeDesignOps.js";

const source = (relative) => readFileSync(new URL(relative, import.meta.url), "utf8");

describe("Designer undo: a live drag is one undo step", () => {
  it("undo restores the pre-drag document, a second undo removes the text add, and redo re-applies the drag", () => {
    const base = createBlankDesign({ widthMm: 40, heightMm: 40, layers: [] });
    const text = createLayer("text", { id: "t1", xMm: 5, yMm: 3, widthMm: 20, heightMm: 8, text: "Hello" });
    const withText = { ...base, layers: [text] };

    // Committed step: add the text layer.
    let stack = pushHistory(createHistoryStack(base), withText);

    // Live drag: each pointer move writes the moved document into present, as onLiveChange does.
    const writeLive = (s, nextDoc) => ({ ...s, present: nextDoc });
    stack = writeLive(stack, moveLayers(withText, ["t1"], 1, 0));
    const dragged = moveLayers(withText, ["t1"], 4, 3);
    stack = writeLive(stack, dragged);

    // Pointer-up: the canvas commits the latest document and passes the gesture's base (pre-drag) document.
    stack = pushHistory(stack, dragged, { before: withText });
    expect(stack.present).toEqual(dragged);

    // One undo returns the pre-drag document: the text is still present, at its old position.
    stack = undoHistory(stack);
    expect(stack.present).toEqual(withText);
    expect(stack.present.layers[0]).toMatchObject({ id: "t1", xMm: 5, yMm: 3 });

    // Redo re-applies the drag.
    stack = redoHistory(stack);
    expect(stack.present).toEqual(dragged);
    expect(stack.present.layers[0]).toMatchObject({ id: "t1", xMm: 9, yMm: 6 });

    // Undo again, then a second undo removes the text add.
    stack = undoHistory(stack);
    expect(stack.present).toEqual(withText);
    stack = undoHistory(stack);
    expect(stack.present).toEqual(base);
    expect(stack.present.layers).toHaveLength(0);
  });
});

describe("Designer undo: the drag commit is wired to the gesture base document", () => {
  it("FreeDesignCanvas commits with the gesture base document as `before`", () => {
    const canvas = source("../src/components/designer/FreeDesignCanvas.jsx");
    expect(canvas).toMatch(/onCommitChange\?\.\(g\.latestDoc, \{ before: g\.baseDoc \}\)/);
  });

  it("FreeDesignerWorkspace forwards the commit options to pushHistory", () => {
    const workspace = source("../src/components/designer/FreeDesignerWorkspace.jsx");
    expect(workspace).toMatch(/onCommitChange=\{\(nextDoc, opts\) => commitDoc\(nextDoc, opts\)\}/);
    expect(workspace).toMatch(/setHistory\(\(prev\) => pushHistory\(prev, nextDoc, opts\)\)/);
  });
});

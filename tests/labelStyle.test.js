// ST-C04 Edit All / Edit One: the colour for all labels reaches only lines without their own edit, a line's edit
// changes only that line, and nothing here ever changes a label's identity or its designed options.
import { describe, it, expect } from "vitest";
import {
  cleanLineStyle,
  editedLineCount,
  isEditedLine,
  resetAllLineStyles,
  resetLineStyle,
  setLineStyle,
  styledEntry,
  styledQueue,
} from "../src/utils/labelStyle.js";
import { snapshotEntry } from "../src/utils/jobHistory.js";

const line = (sku, options = { theme: "light", codeType: "qr" }, extra = {}) => ({
  item: { id: sku, sku, name: sku },
  templateId: "t3",
  qty: 2,
  sequenceConfig: { enabled: false },
  options,
  ...extra,
});

describe("labelStyle", () => {
  it("keeps only allowed style keys and values", () => {
    expect(cleanLineStyle({ theme: "dark", fontScale: "large" })).toEqual({ theme: "dark", fontScale: "large" });
    expect(cleanLineStyle({ theme: "pink", sku: "X", codeType: "barcode" })).toBeNull();
    expect(cleanLineStyle(null)).toBeNull();
    expect(cleanLineStyle(["dark"])).toBeNull();
  });

  it("leaves the queue as it is when nothing is edited and all labels keep their colour", () => {
    const q = [line("A"), line("B")];
    expect(styledQueue(q, "auto")).toBe(q);
  });

  it("applies the colour for all labels only to lines without a colour of their own", () => {
    const q = [line("A"), line("B", undefined, { style: { theme: "warning" } })];
    const out = styledQueue(q, "dark");
    expect(out[0].options.theme).toBe("dark");
    expect(out[1].options.theme).toBe("warning");
    // The designed options are never written to.
    expect(q[0].options.theme).toBe("light");
    expect(q[1].options.theme).toBe("light");
  });

  it("a line's text size edit still takes the colour for all labels", () => {
    const out = styledEntry(line("A", undefined, { style: { fontScale: "large" } }), "warning");
    expect(out.options).toEqual({ theme: "warning", codeType: "qr", fontScale: "large" });
  });

  it("never changes the item, SKU, code type, quantity or numbering", () => {
    const entry = line("CAM-FX3-01", { theme: "light", codeType: "barcode" }, { style: { theme: "dark" } });
    const out = styledEntry(entry, "warning");
    expect(out.item).toBe(entry.item);
    expect(out.options.codeType).toBe("barcode");
    expect(out.qty).toBe(entry.qty);
    expect(out.sequenceConfig).toBe(entry.sequenceConfig);
  });

  it("edits one line without touching the others", () => {
    const q = [line("A"), line("B")];
    const out = setLineStyle(q, 1, { theme: "dark" });
    expect(out[0]).toBe(q[0]);
    expect(out[1].style).toEqual({ theme: "dark" });
    expect(out[1].options).toBe(q[1].options);
    expect(q[1].style).toBeUndefined();
    expect(editedLineCount(out)).toBe(1);
    expect(isEditedLine(out[1])).toBe(true);
  });

  it("removes a key set back to auto, and the edit when it is empty", () => {
    const q = setLineStyle([line("A")], 0, { theme: "dark", fontScale: "large" });
    const partly = setLineStyle(q, 0, { theme: "auto" });
    expect(partly[0].style).toEqual({ fontScale: "large" });
    const none = setLineStyle(partly, 0, { fontScale: null });
    expect("style" in none[0]).toBe(false);
  });

  it("refuses a style that is not allowed and a line that is gone", () => {
    expect(() => setLineStyle([line("A")], 0, { theme: "pink" })).toThrow(/not available/);
    expect(() => setLineStyle([line("A")], 0, { sku: "B" })).toThrow(/not available/);
    expect(() => setLineStyle([line("A")], 3, { theme: "dark" })).toThrow(/gone/);
  });

  it("resets one line or every line", () => {
    const q = setLineStyle(setLineStyle([line("A"), line("B")], 0, { theme: "dark" }), 1, { fontScale: "compact" });
    const one = resetLineStyle(q, 0);
    expect("style" in one[0]).toBe(false);
    expect(one[1]).toBe(q[1]);
    const all = resetAllLineStyles(q);
    expect(editedLineCount(all)).toBe(0);
    const clean = [line("A")];
    expect(resetAllLineStyles(clean)).toBe(clean);
    expect(resetLineStyle(clean, 0)).toBe(clean);
  });

  it("a saved job keeps the look it printed with, and a later edit does not change it", () => {
    const q = setLineStyle([line("A"), line("B")], 0, { theme: "warning" });
    const printed = styledQueue(q, "dark").map(snapshotEntry);
    expect(printed.map((e) => e.options.theme)).toEqual(["warning", "dark"]);
    // Changing the live queue afterwards leaves the saved copy as it was.
    resetAllLineStyles(q);
    setLineStyle(q, 1, { theme: "light" });
    expect(printed.map((e) => e.options.theme)).toEqual(["warning", "dark"]);
    // Printing the saved copy again, without the colour for all labels, gives the same look.
    expect(styledQueue(printed, "auto").map((e) => e.options.theme)).toEqual(["warning", "dark"]);
  });

  it("ignores a stored edit that holds something else", () => {
    const tampered = line("A", undefined, { style: { theme: "dark", item: { sku: "EVIL" } } });
    const out = styledEntry(tampered, "auto");
    expect(out.options.theme).toBe("dark");
    expect(out.item.sku).toBe("A");
    expect(out.options.item).toBeUndefined();
  });
});

import { describe, it, expect } from "vitest";
import {
  DEFAULT_LAYOUT_DRAFT,
  validateLayoutDraft,
  moveDraftElement,
  resizeDraftElement,
  setDraftLock,
  editDraftText,
  draftText,
  boundDraftText,
  adjustDraftCode,
} from "../src/utils/layoutDraft.js";
describe("layout draft", () => {
  it("default has clear code zone", () => expect(validateLayoutDraft(DEFAULT_LAYOUT_DRAFT)).toBe(true));
  it("moves on half-mm grid without mutating", () => {
    const result = moveDraftElement(DEFAULT_LAYOUT_DRAFT, "logo", 3.3, 4);
    expect(result.ok).toBe(true);
    expect(result.elements[0].x).toBe(3.5);
    expect(DEFAULT_LAYOUT_DRAFT[0].x).toBe(4);
  });
  it("rejects overlap, safe edge and locked code movement", () => {
    expect(moveDraftElement(DEFAULT_LAYOUT_DRAFT, "logo", 49, 5).ok).toBe(false);
    expect(moveDraftElement(DEFAULT_LAYOUT_DRAFT, "logo", 0, 4).ok).toBe(false);
    expect(moveDraftElement(DEFAULT_LAYOUT_DRAFT, "code", 45, 5).ok).toBe(false);
  });
  it("locks elements but cannot unlock reserved code", () => {
    const r = setDraftLock(DEFAULT_LAYOUT_DRAFT, "logo", true);
    expect(r.ok).toBe(true);
    expect(moveDraftElement(r.elements, "logo", 3, 4).ok).toBe(false);
    expect(setDraftLock(r.elements, "code", false).ok).toBe(false);
  });
  it("rejects missing elements and code zone shrink", () => {
    expect(validateLayoutDraft(DEFAULT_LAYOUT_DRAFT.slice(0, 4))).toBe(false);
    expect(validateLayoutDraft(DEFAULT_LAYOUT_DRAFT.map((e) => (e.id === "code" ? { ...e, w: 5 } : e)))).toBe(false);
  });
});

describe("editable draft text", () => {
  it("changes selected text without changing geometry, SKU identity or the original draft", () => {
    const result = editDraftText(DEFAULT_LAYOUT_DRAFT, "name", { text: "CHIOPT 75–250", fontMm: 2.5, align: "left" });
    expect(result.ok).toBe(true);
    expect(result.elements.find((e) => e.id === "name")).toMatchObject({
      x: 21,
      y: 4,
      text: "CHIOPT 75–250",
      fontMm: 2.5,
      align: "left",
    });
    expect(draftText(DEFAULT_LAYOUT_DRAFT.find((e) => e.id === "name"))).toBe("Equipment name");
    expect(result.elements.find((e) => e.id === "sku")).toEqual(DEFAULT_LAYOUT_DRAFT.find((e) => e.id === "sku"));
    expect(moveDraftElement(result.elements, "name", 21, 3.5).ok).toBe(true);
  });
  it("rejects invalid styles and attempts to alter geometry, logo or code", () => {
    for (const [id, update] of [
      ["name", { fontMm: 0 }],
      ["sku", { align: "invalid" }],
      ["name", { text: "x".repeat(81) }],
      ["logo", { text: "no logo" }],
      ["code", { text: "fake QR" }],
      ["sku", { x: 1 }],
    ]) {
      expect(editDraftText(DEFAULT_LAYOUT_DRAFT, id, update).ok).toBe(false);
    }
    const locked = setDraftLock(DEFAULT_LAYOUT_DRAFT, "sku", true).elements;
    expect(editDraftText(locked, "sku", { text: "DRAFT-02" }).ok).toBe(false);
  });
});

describe("real equipment draft preview", () => {
  it("binds the live name and SKU without modifying the reusable draft", () => {
    const edited = editDraftText(DEFAULT_LAYOUT_DRAFT, "sku", { text: "SAMPLE-ONLY" }).elements;
    const item = { name: "Synthetic lens", sku: "LEN-001" };
    const byId = (id) => edited.find((element) => element.id === id);
    expect(boundDraftText(byId("name"), item)).toBe(item.name);
    expect(boundDraftText(byId("sku"), item)).toBe(item.sku);
    expect(boundDraftText(byId("sku"))).toBe("SAMPLE-ONLY");
    expect(boundDraftText(byId("caption"), item)).toBe(draftText(byId("caption")));
    expect(boundDraftText(byId("sku"), { name: "Missing SKU" })).toBe("");
  });
});

describe("resize layout layers", () => {
  it("resizes the logo on a half-mm grid without mutating its original position", () => {
    const result = resizeDraftElement(DEFAULT_LAYOUT_DRAFT, "logo", 14.3, 9.2);
    expect(result.ok).toBe(true);
    expect(result.elements[0]).toMatchObject({ x: 4, y: 4, w: 14.5, h: 9 });
    expect(DEFAULT_LAYOUT_DRAFT[0].w).toBe(15);
  });

  it("preserves safe edges, separation, and the locked code footprint", () => {
    expect(resizeDraftElement(DEFAULT_LAYOUT_DRAFT, "logo", 24, 10).ok).toBe(false);
    expect(resizeDraftElement(DEFAULT_LAYOUT_DRAFT, "caption", 41, 20).ok).toBe(false);
    expect(resizeDraftElement(DEFAULT_LAYOUT_DRAFT, "code", 20, 20).ok).toBe(false);
    expect(resizeDraftElement(DEFAULT_LAYOUT_DRAFT, "name", 0.5, 7).ok).toBe(false);
  });
});

describe("protected QR geometry", () => {
  it("moves the reserved area explicitly without unlocking it or mutating the original", () => {
    const result = adjustDraftCode(DEFAULT_LAYOUT_DRAFT, { x: 47.5, y: 4.5, side: 19.5 });
    expect(result.ok).toBe(true);
    expect(result.elements.find((element) => element.id === "code")).toMatchObject({
      x: 47.5,
      y: 4.5,
      w: 19.5,
      h: 19.5,
      locked: true,
    });
    expect(DEFAULT_LAYOUT_DRAFT.find((element) => element.id === "code").w).toBe(19);
  });

  it("preserves geometry when adjustment would overlap, shrink or exceed the label", () => {
    for (const patch of [{ x: 40 }, { side: 18 }, { y: 10 }, { x: NaN }]) {
      const result = adjustDraftCode(DEFAULT_LAYOUT_DRAFT, patch);
      expect(result.ok).toBe(false);
      expect(result.elements).toBe(DEFAULT_LAYOUT_DRAFT);
    }
  });
});

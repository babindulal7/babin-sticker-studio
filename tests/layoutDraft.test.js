import { describe, it, expect } from "vitest";
import { DEFAULT_LAYOUT_DRAFT, validateLayoutDraft, moveDraftElement, setDraftLock } from "../src/utils/layoutDraft.js";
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

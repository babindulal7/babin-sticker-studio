import { describe, it, expect } from "vitest";
import { DEFAULT_LAYOUT_DRAFT, moveDraftElement, editDraftText } from "../src/utils/layoutDraft.js";
import {
  saveLayoutVersion,
  readLayoutLibrary,
  mergeLayoutLibraries,
  parseLayoutLibrary,
  LAYOUT_LIBRARY_SCHEMA,
} from "../src/utils/layoutLibrary.js";
const create = (raw = null, patch = {}) =>
  saveLayoutVersion(raw, {
    id: "draft-a",
    name: "Camera",
    elements: DEFAULT_LAYOUT_DRAFT,
    now: new Date("2026-12-09T00:00:00Z"),
    ...patch,
  });
describe("versioned draft library", () => {
  it("round trips and preserves immutable revisions", () => {
    const a = create(),
      m = moveDraftElement(DEFAULT_LAYOUT_DRAFT, "logo", 3.5, 4).elements,
      b = create(a, { expectedVersion: 1, elements: m });
    expect(parseLayoutLibrary(JSON.stringify(b))).toEqual(b);
    expect(b.designs[0].versions.map((v) => v.elements[0].x)).toEqual([4, 3.5]);
    expect(a.designs[0].versions).toHaveLength(1);
  });
  it("clones under a new identity and rejects duplicate names and stale writes", () => {
    const a = create();
    expect(create(a, { id: "draft-b", name: "Clone" }).designs).toHaveLength(2);
    expect(() => create(a, { id: "draft-b", name: "camera" })).toThrow();
    expect(() => create(a)).toThrow(/changed/);
  });
  it("merges a matching prefix and refuses diverged history", () => {
    const a = create(),
      b = create(a, { expectedVersion: 1 });
    expect(mergeLayoutLibraries(a, b)).toEqual(b);
    expect(() =>
      mergeLayoutLibraries(
        a,
        create(null, { elements: moveDraftElement(DEFAULT_LAYOUT_DRAFT, "logo", 3.5, 4).elements })
      )
    ).toThrow(/Conflicting/);
  });
  it("rejects unsafe geometry, unknown schema and non-draft IDs", () => {
    expect(() => create(null, { id: "t3" })).toThrow();
    expect(() => readLayoutLibrary({ schema: "v2", designs: [] })).toThrow();
    expect(() =>
      create(null, {
        elements: DEFAULT_LAYOUT_DRAFT.map((e) => (e.id === "code" ? { ...e, locked: false } : e)),
      })
    ).toThrow();
    expect(() => parseLayoutLibrary("null")).toThrow();
    expect(readLayoutLibrary(null)).toEqual({ schema: LAYOUT_LIBRARY_SCHEMA, designs: [] });
  });
});

it("retains edited text properties in saved versions and backup round trips", () => {
  const first = create();
  const changed = editDraftText(DEFAULT_LAYOUT_DRAFT, "sku", {
    text: "DEMO-02",
    fontMm: 3,
    align: "right",
  }).elements;
  const next = create(first, { expectedVersion: 1, elements: changed });
  expect(parseLayoutLibrary(JSON.stringify(next))).toEqual(next);
  expect(next.designs[0].versions[0].elements).toEqual(DEFAULT_LAYOUT_DRAFT);
  expect(next.designs[0].versions[1].elements.find((e) => e.id === "sku")).toMatchObject({
    text: "DEMO-02",
    fontMm: 3,
    align: "right",
  });
});

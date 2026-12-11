// ST-18 acceptance checks that need no hardware: the saved draft library survives reload, versions
// stay readable, clones keep their source history, and the stated limits and geometry rules refuse bad input.

import { describe, it, expect } from "vitest";
import { DEFAULT_LAYOUT_DRAFT, moveDraftElement, validateLayoutDraft } from "../src/utils/layoutDraft.js";
import {
  saveLayoutVersion,
  readLayoutLibrary,
  parseLayoutLibrary,
  MAX_LAYOUT_BYTES,
} from "../src/utils/layoutLibrary.js";

const NOW = new Date("2026-12-12T00:00:00Z");
const save = (raw, patch) =>
  saveLayoutVersion(raw, { id: "draft-a", name: "Camera", elements: DEFAULT_LAYOUT_DRAFT, now: NOW, ...patch });

describe("ST-18 saved designs", () => {
  it("reloads from exported text exactly as saved", () => {
    const lib = save(null);
    const reloaded = parseLayoutLibrary(JSON.stringify(lib));
    expect(reloaded).toEqual(lib);
    expect(reloaded.designs[0].versions[0].elements).toEqual(DEFAULT_LAYOUT_DRAFT.map((e) => ({ ...e })));
  });

  it("loads an earlier version unchanged after a later save", () => {
    const v1 = save(null);
    const moved = moveDraftElement(DEFAULT_LAYOUT_DRAFT, "logo", 4, 6).elements;
    const v2 = save(v1, { expectedVersion: 1, elements: moved });
    const versions = v2.designs[0].versions;
    expect(versions.map((v) => v.version)).toEqual([1, 2]);
    expect(versions[0].elements.find((e) => e.id === "logo")).toMatchObject({ x: 4, y: 4 });
    expect(versions[1].elements.find((e) => e.id === "logo")).toMatchObject({ x: 4, y: 6 });
  });

  it("clone keeps the source design's history untouched", () => {
    const v1 = save(null);
    const v2 = save(v1, {
      expectedVersion: 1,
      elements: moveDraftElement(DEFAULT_LAYOUT_DRAFT, "sku", 30, 13).elements,
    });
    const cloned = save(v2, { id: "draft-b", name: "Camera copy", expectedVersion: 0 });
    const source = cloned.designs.find((d) => d.id === "draft-a");
    const copy = cloned.designs.find((d) => d.id === "draft-b");
    expect(source.versions).toEqual(v2.designs[0].versions);
    expect(copy.versions).toHaveLength(1);
  });

  it("refuses a stale write and a clone name that differs only in case", () => {
    const v1 = save(null);
    const v2 = save(v1, { expectedVersion: 1 });
    expect(() => save(v2, { expectedVersion: 1 })).toThrow(/changed/);
    expect(() => save(v2, { id: "draft-b", name: "CAMERA" })).toThrow(/already exists/);
  });
});

describe("ST-18 limits", () => {
  it("refuses a 41st design", () => {
    let lib = null;
    for (let i = 0; i < 40; i++) lib = save(lib, { id: `draft-d${i}`, name: `Design ${i}` });
    expect(readLayoutLibrary(lib).designs).toHaveLength(40);
    expect(() => save(lib, { id: "draft-over", name: "Design 40" })).toThrow();
  });

  it("refuses a 21st revision of one design", () => {
    let lib = save(null);
    for (let v = 1; v < 20; v++) lib = save(lib, { expectedVersion: v });
    expect(lib.designs[0].versions).toHaveLength(20);
    expect(() => save(lib, { expectedVersion: 20 })).toThrow();
  });

  it("refuses a library over the byte limit", () => {
    const lib = save(null);
    const oversized = { ...lib, padding: "x".repeat(MAX_LAYOUT_BYTES) };
    expect(() => readLayoutLibrary(oversized)).toThrow();
    expect(() => parseLayoutLibrary(JSON.stringify(oversized))).toThrow();
  });
});

describe("ST-18 quiet zone and geometry", () => {
  it("refuses an element that overlaps the reserved code area", () => {
    expect(moveDraftElement(DEFAULT_LAYOUT_DRAFT, "caption", 40, 21).ok).toBe(false);
    const crossing = DEFAULT_LAYOUT_DRAFT.map((e) => (e.id === "caption" ? { ...e, x: 40 } : e));
    expect(validateLayoutDraft(crossing)).toBe(false);
    expect(() => save(null, { elements: crossing })).toThrow();
  });

  it("refuses an element that leaves the safe edge of the 70 x 30 mm draft", () => {
    expect(moveDraftElement(DEFAULT_LAYOUT_DRAFT, "logo", 1, 4).ok).toBe(false);
    const leaving = DEFAULT_LAYOUT_DRAFT.map((e) => (e.id === "logo" ? { ...e, x: 1 } : e));
    expect(validateLayoutDraft(leaving)).toBe(false);
  });

  it("refuses unlocking the code area, however it is saved", () => {
    const unlocked = DEFAULT_LAYOUT_DRAFT.map((e) => (e.id === "code" ? { ...e, locked: false } : e));
    expect(() => save(null, { elements: unlocked })).toThrow();
  });
});

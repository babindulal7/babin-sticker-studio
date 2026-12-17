// What "Check and add all" shows and queues: the design of every selected product, where it comes from, and why a product
// cannot be queued.
import { describe, it, expect } from "vitest";
import { batchRows, checkRows } from "../src/utils/batchReview.js";
import { appendDesignerDrafts } from "../src/utils/designerDrafts.js";
import { EMPTY_CATEGORY_DESIGNS, withCategoryLook } from "../src/utils/categoryDesigns.js";

const CAMERA = { id: "a", sku: "CAM-A", name: "Camera A", category: "Camera" };
const CAMERA_2 = { id: "a2", sku: "CAM-B", name: "Camera B", category: "Camera" };
const LENS = { id: "b", sku: "LNS-B", name: "Lens B", category: "Lens" };
const LIGHT = { id: "c", sku: "LGT-C", name: "Light C", category: "Lighting" };

const design = (theme, over = {}) => ({
  sizes: ["t3"],
  quantity: 1,
  options: { theme, codeType: "qr", logoPlacement: "left", fontScale: "standard" },
  numbered: false,
  smart: false,
  ...over,
});
const themes = (rows) => Object.fromEntries(rows.map((r) => [r.item.sku, `${r.source}:${r.draft.options.theme}`]));

const selected = [CAMERA, CAMERA_2, LENS, LIGHT];
const current = design("dark", {
  quantity: 3,
  options: {
    ...design("dark").options,
    qrConfig: { mode: "custom-url", customUrl: "https://example.test/only-camera-a" },
  },
});
const drafts = new Map([["b", design("warning", { quantity: 2 })]]);
const categoryDesigns = withCategoryLook(EMPTY_CATEGORY_DESIGNS, "Lighting", design("warning"));

describe("batchRows", () => {
  it("uses the look on screen, then a product's own design, then its category look, then the look on screen", () => {
    const rows = batchRows({ selected, drafts, current, currentKey: "a", categoryDesigns });
    expect(themes(rows)).toEqual({
      "CAM-A": "screen:dark",
      "CAM-B": "shared:dark",
      "LNS-B": "own:warning",
      "LGT-C": "category:warning",
    });
  });

  it("shares the look only: each product keeps its own copies and web address", () => {
    const rows = batchRows({ selected, drafts, current, currentKey: "a", categoryDesigns });
    const shared = rows.find((r) => r.item === CAMERA_2).draft;
    expect(shared.quantity).toBe(1);
    expect(JSON.stringify(shared)).not.toContain("example.test");
    expect(rows[0].draft).toBe(current);
  });

  it("puts the look on screen on every product when asked, keeps their copies, and leaves saved designs alone", () => {
    const before = JSON.stringify([...drafts]);
    const rows = batchRows({ selected, drafts, current, currentKey: "a", categoryDesigns, sameForAll: true });
    expect(themes(rows)).toEqual({
      "CAM-A": "screen:dark",
      "CAM-B": "shared:dark",
      "LNS-B": "shared:dark",
      "LGT-C": "shared:dark",
    });
    expect(rows.find((r) => r.item === LENS).draft.quantity).toBe(2);
    expect(JSON.stringify([...drafts])).toBe(before);
  });
});

describe("checkRows", () => {
  const rowsFor = (items, map = new Map()) =>
    batchRows({ selected: items, drafts: map, current, currentKey: items[0].id, categoryDesigns: null });

  it("counts the labels of each product: copies for every size", () => {
    const own = new Map([["b", design("light", { sizes: ["t3", "t2x"], quantity: 2 })]]);
    const rows = checkRows({ queue: [], rows: rowsFor([CAMERA, LENS], own), items: selected });
    expect(rows.map((r) => [r.item.sku, r.labels, r.problem])).toEqual([
      ["CAM-A", 3, null],
      ["LNS-B", 4, null],
    ]);
  });

  it("says why one product cannot be queued, and still passes the ones after it", () => {
    const serial = { ...LENS, serial: "SN-1", units: [{ serial: "SN-1" }] };
    const own = new Map([["b", design("light", { quantity: 501 })]]);
    const rows = checkRows({ queue: [], rows: rowsFor([CAMERA, serial, LIGHT], own), items: [CAMERA, serial, LIGHT] });
    expect(rows[0].problem).toBeNull();
    expect(rows[1].problem).toMatch(/copies/);
    expect(rows[2].problem).toBeNull();
  });

  it("does not queue a product that has left the Library", () => {
    const rows = checkRows({ queue: [], rows: rowsFor([CAMERA, LENS]), items: [CAMERA] });
    expect(rows[1].problem).toMatch(/identity/);
  });

  it("marks a product the queue already holds with this design", () => {
    const rows = rowsFor([CAMERA, LENS]);
    const { queue } = appendDesignerDrafts([], [CAMERA], new Map([["a", current]]), selected);
    expect(checkRows({ queue, rows, items: selected }).map((r) => r.already)).toEqual([true, false]);
  });

  it("does not change the queue it is given", () => {
    const queue = [];
    checkRows({ queue, rows: rowsFor([CAMERA]), items: selected });
    expect(queue).toEqual([]);
  });
});

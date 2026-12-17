// What "Check and add all" shows and queues: the design of every selected product, where it comes from, and why a product
// cannot be queued.
import { describe, it, expect } from "vitest";
import { batchRows, checkRows, lookOf, wearLook } from "../src/utils/batchReview.js";
import { appendDesignerDrafts } from "../src/utils/designerDrafts.js";
import { DEFAULT_LAYOUT_DRAFT } from "../src/utils/layoutDraft.js";
import { designProblems } from "../src/utils/qrCheck.js";
import { EMPTY_CATEGORY_DESIGNS, withCategoryLook } from "../src/utils/categoryDesigns.js";

const CAMERA = { id: "a", sku: "CAM-A", name: "Camera A", category: "Camera" };
const CAMERA_2 = { id: "a2", sku: "CAM-B", name: "Camera B", category: "Camera" };
const LENS = { id: "b", sku: "LNS-B", name: "Lens B", category: "Lens" };
const LIGHT = { id: "c", sku: "LGT-C", name: "Light C", category: "Lighting" };
const CABLE = { id: "d", sku: "CBL-D", name: "SDI cable", category: "Cables" };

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
const look = lookOf(CAMERA, current);
const categoryDesigns = withCategoryLook(EMPTY_CATEGORY_DESIGNS, "Lighting", design("warning"));

describe("batchRows", () => {
  it("uses the look on screen, then a product's own design, then its category look, then the look on screen", () => {
    const rows = batchRows({ selected, drafts, current, currentKey: "a", look, categoryDesigns });
    expect(themes(rows)).toEqual({
      "CAM-A": "screen:dark",
      "CAM-B": "shared:dark",
      "LNS-B": "own:warning",
      "LGT-C": "category:warning",
    });
  });

  it("shares the look only: each product keeps its own copies and web address", () => {
    const rows = batchRows({ selected, drafts, current, currentKey: "a", look, categoryDesigns });
    const shared = rows.find((r) => r.item === CAMERA_2).draft;
    expect(shared.quantity).toBe(1);
    expect(JSON.stringify(shared)).not.toContain("example.test");
    expect(rows[0].draft).toBe(current);
  });

  it("puts the look on screen on every product when asked, keeps their copies, and leaves saved designs alone", () => {
    const before = JSON.stringify([...drafts]);
    const rows = batchRows({ selected, drafts, current, currentKey: "a", look, categoryDesigns, sameForAll: true });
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

describe("the look of a batch", () => {
  it("leaves every product its own suggested size while the size is only the suggestion", () => {
    expect(look.suggested).toBe(true);
    const rows = batchRows({ selected: [CAMERA, LENS, CABLE], drafts: new Map(), current, currentKey: "a", look });
    expect(rows.map((r) => r.draft.sizes)).toEqual([["t3"], ["t2x"], ["tc"]]);
    expect(rows.every((r) => r.draft.options.theme === "dark")).toBe(true);
  });

  it("shares a size chosen by hand, and several sizes", () => {
    const round = lookOf(CAMERA, design("dark", { sizes: ["tcr"] }));
    expect(round.suggested).toBe(false);
    expect(wearLook(round, CABLE).sizes).toEqual(["tcr"]);
    expect(wearLook(lookOf(CAMERA, design("dark", { sizes: ["t3", "t2x"] })), CABLE).sizes).toEqual(["t3", "t2x"]);
  });

  it("stays with the product that set it while another one is on screen", () => {
    const yellow = design("warning");
    const rows = batchRows({ selected, drafts: new Map(), current: yellow, currentKey: "b", look });
    expect(themes(rows)).toEqual({
      "CAM-A": "look:dark",
      "CAM-B": "shared:dark",
      "LNS-B": "screen:warning",
      "LGT-C": "shared:dark",
    });
    expect(rows.find((r) => r.item === LIGHT).lookName).toBe("Camera A");
  });

  it("uses the exact sizes on screen when one look is asked for all", () => {
    const rows = batchRows({
      selected: [CAMERA, CABLE],
      drafts: new Map(),
      current,
      currentKey: "a",
      look,
      sameForAll: true,
    });
    expect(rows[1].draft.sizes).toEqual(["t3"]);
  });
});

describe("checkRows", () => {
  const rowsFor = (items, map = new Map()) =>
    batchRows({ selected: items, drafts: map, current, currentKey: items[0].id, look: lookOf(items[0], current) });

  it("counts the labels of each product: copies for every size", () => {
    const own = new Map([["b", design("light", { sizes: ["t3", "t2x"], quantity: 2 })]]);
    const { rows } = checkRows({ queue: [], rows: rowsFor([CAMERA, LENS], own), items: selected });
    expect(rows.map((r) => [r.item.sku, r.labels, r.problem])).toEqual([
      ["CAM-A", 3, null],
      ["LNS-B", 4, null],
    ]);
  });

  it("says why one product cannot be queued, and still passes the ones after it", () => {
    const serial = { ...LENS, serial: "SN-1", units: [{ serial: "SN-1" }] };
    const own = new Map([["b", design("light", { quantity: 501 })]]);
    const { rows } = checkRows({
      queue: [],
      rows: rowsFor([CAMERA, serial, LIGHT], own),
      items: [CAMERA, serial, LIGHT],
    });
    expect(rows[0].problem).toBeNull();
    expect(rows[1].problem).toMatch(/copies/);
    expect(rows[2].problem).toBeNull();
  });

  it("refuses a custom layout whose text would stop the whole print job, and passes the rest", () => {
    const tiny = DEFAULT_LAYOUT_DRAFT.map((layer) => (layer.id === "name" ? { ...layer, w: 8, h: 2 } : layer));
    const long = { ...CAMERA_2, name: "Cinema camera package with every accessory we own included" };
    const custom = design("light");
    custom.options.editableArtworkBySize = { t3: tiny };
    const { rows } = checkRows({
      queue: [],
      rows: rowsFor([LENS, long, LIGHT], new Map([["a2", custom]])),
      items: [LENS, long, LIGHT],
    });
    expect(rows.map((r) => Boolean(r.problem))).toEqual([false, true, false]);
    expect(rows[1].problem).toMatch(/does not fit at the smallest readable size/);
  });

  it("warns about squares too small to scan, and not about a code that is only dense", () => {
    const linked = { ...CAMERA, product_url: "https://babinrentals.com/products/a-fairly-long-product-name-here" };
    const onSheet = designProblems({ item: linked, draft: design("light"), settings: { paperSize: "A4" } });
    expect(onSheet.scan).toEqual([]);
    expect(onSheet.advice.join(" ")).toMatch(/Dense QR/);
    const small = design("light", { sizes: ["t1"] });
    const settings = { paperSize: "Roll", codeOnSmallLabels: true };
    expect(designProblems({ item: linked, draft: small, settings }).scan.join(" ")).toMatch(/QR squares are/);
    const off = design("light", {
      sizes: ["t1"],
      options: { ...design("light").options, qrConfig: { showQr: false } },
    });
    expect(designProblems({ item: linked, draft: off, settings })).toEqual({ blocking: [], scan: [], advice: [] });
  });

  it("does not queue a product that has left the Library", () => {
    const { rows } = checkRows({ queue: [], rows: rowsFor([CAMERA, LENS]), items: [CAMERA] });
    expect(rows[1].problem).toMatch(/identity/);
  });

  it("marks a product the queue already holds with this design", () => {
    const rows = rowsFor([CAMERA, LENS]);
    const { queue } = appendDesignerDrafts([], [CAMERA], new Map([["a", current]]), selected);
    expect(checkRows({ queue, rows, items: selected }).rows.map((r) => r.already)).toEqual([true, false]);
  });

  it("gives the same answer group by group as all at once, and the queue the real add makes", () => {
    const items = Array.from({ length: 30 }, (_, i) => ({
      ...CAMERA,
      id: `n${i}`,
      sku: `N-${i}`,
      name: `Camera ${i}`,
    }));
    const rows = rowsFor(items, new Map([["n7", design("light", { quantity: 501 })]]));
    const whole = checkRows({ queue: [], rows, items });
    const first = checkRows({ queue: [], rows: rows.slice(0, 12), items });
    const rest = checkRows({ queue: first.queue, rows: rows.slice(12), items });
    expect([...first.rows, ...rest.rows]).toEqual(whole.rows);
    const ok = whole.rows.filter((r) => !r.problem);
    expect(ok).toHaveLength(29);
    const real = appendDesignerDrafts(
      [],
      ok.map((r) => r.item),
      new Map(ok.map((r) => [r.key, r.draft])),
      items
    );
    expect(rest.queue).toEqual(real.queue);
  });

  it("finds the one product that breaks a rule of the whole queue, and passes the rest", () => {
    // 9,990 labels are waiting, so a product with 20 copies goes over the limit of 10,000.
    const filler = Array.from({ length: 20 }, (_, i) => ({
      id: `f${i}`,
      sku: `F-${i}`,
      name: `Filler ${i}`,
      category: "Camera",
    }));
    const queue = filler.map((item, i) => ({ item, templateId: "t3", qty: i ? 500 : 490, copies: true, options: {} }));
    const own = new Map([["b", design("light", { quantity: 20 })]]);
    const { rows } = checkRows({
      queue,
      rows: rowsFor([{ ...CAMERA }, LENS, LIGHT], own).map((r) => ({
        ...r,
        draft: { ...r.draft, quantity: r.key === "b" ? 20 : 1 },
      })),
      items: [...filler, ...selected],
    });
    expect(rows.map((r) => r.problem)).toEqual([null, expect.stringMatching(/10,000/), null]);
  });

  it("does not change the queue it is given", () => {
    const queue = [];
    checkRows({ queue, rows: rowsFor([CAMERA]), items: selected });
    expect(queue).toEqual([]);
  });
});

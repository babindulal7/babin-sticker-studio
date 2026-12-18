// Category looks outside the Designer: the Library's queue buttons, Quick Search and the import's copies.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QuickSearchModal } from "../src/components/common/QuickSearchModal.jsx";
import { ImportLabelPreview } from "../src/components/import/ImportLabelPreview.jsx";
import { LibraryView } from "../src/components/library/LibraryView.jsx";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";
import { queueImportedCopies } from "../src/utils/importCopies.js";
import { analyzeImport, mergeImportedItems } from "../src/utils/importUtils.js";
import { EMPTY_CATEGORY_DESIGNS, withCategoryLook } from "../src/utils/categoryDesigns.js";
import { appendDesignerDrafts } from "../src/utils/designerDrafts.js";
import { DEFAULT_LAYOUT_DRAFT } from "../src/utils/layoutDraft.js";
import { appendLibraryBatch, rowQueueRequest } from "../src/utils/libraryBatch.js";
import { defaultQueueOptions } from "../src/utils/queueAdd.js";
import { appendLibraryLooks, libraryDesign, libraryOptions, librarySizes } from "../src/utils/libraryLooks.js";

const CAMERA = { id: "a", sku: "CAM-A", name: "Camera A", category: "Camera", quantity: 1 };
const CAMERA_2 = { id: "b", sku: "CAM-B", name: "Camera B", category: "Camera", quantity: 1 };
const LENS = { id: "c", sku: "LNS-C", name: "Lens C", category: "Lens", quantity: 1 };
const items = [CAMERA, CAMERA_2, LENS];
const settings = { defaultTheme: "light", defaultCodeType: "qr" };
const look = (theme, sizes = ["t2x"], more = {}) => ({
  sizes,
  quantity: 1,
  options: { theme, codeType: "qr", logoPlacement: "hidden", fontScale: "large", ...more },
});
const categoryDesigns = withCategoryLook(EMPTY_CATEGORY_DESIGNS, "Camera", look("dark"));
const designFor = (item) => libraryDesign(item, { categoryDesigns, drafts: new Map() });
const layoutLook = withCategoryLook(
  EMPTY_CATEGORY_DESIGNS,
  "Camera",
  look("dark", ["t3"], { editableArtworkBySize: { t3: DEFAULT_LAYOUT_DRAFT } })
);
const layoutFor = (item) => libraryDesign(item, { categoryDesigns: layoutLook, drafts: new Map() });

describe("libraryDesign", () => {
  it("gives a product its category's look, and nothing where the category has none", () => {
    expect(designFor(CAMERA).options.theme).toBe("dark");
    expect(designFor(LENS)).toBeNull();
    expect(libraryDesign(CAMERA, {})).toBeNull();
  });

  it("puts a product's own saved design before the look, as the Designer does", () => {
    const drafts = new Map([["a", { ...look("warning", ["tcr"]), quantity: 4 }]]);
    expect(libraryDesign(CAMERA, { categoryDesigns, drafts }).options.theme).toBe("warning");
    expect(libraryDesign(CAMERA_2, { categoryDesigns, drafts }).options.theme).toBe("dark");
  });

  it("leaves a category without a look as it was, also for a product with its own design", () => {
    const drafts = new Map([["c", look("warning")]]);
    expect(libraryDesign(LENS, { categoryDesigns, drafts })).toBeNull();
  });

  it("never restyles a Rental OS unit", () => {
    expect(designFor({ ...CAMERA, osUnitId: "os-1" })).toBeNull();
  });
});

describe("librarySizes", () => {
  it("uses the sizes chosen on the row, then the look's, then the suggestion", () => {
    expect(librarySizes({ ...CAMERA, preferredStickerSizes: ["tcr"] }, designFor(CAMERA))).toEqual(["tcr"]);
    expect(librarySizes(CAMERA, designFor(CAMERA))).toEqual(["t2x"]);
    expect(librarySizes(CAMERA, null)).toEqual(["t3"]);
    expect(librarySizes({ ...CAMERA, preferredStickerSizes: ["no-such-size"] }, designFor(CAMERA))).toEqual(["t2x"]);
  });
});

describe("libraryOptions", () => {
  it("is the saved default without a look, and the look's appearance with one", () => {
    expect(libraryOptions({ item: LENS, templateId: "t2x", design: null, settings })).toEqual(
      defaultQueueOptions(settings)
    );
    expect(libraryOptions({ item: CAMERA, templateId: "t2x", design: designFor(CAMERA), settings })).toMatchObject({
      theme: "dark",
      logoPlacement: "hidden",
      fontScale: "large",
    });
  });

  it("uses a custom layer layout only for its own size, and never on numbered labels", () => {
    const line = { item: CAMERA, design: layoutFor(CAMERA), settings };
    expect(libraryOptions({ ...line, templateId: "t3" }).editableArtwork).toHaveLength(DEFAULT_LAYOUT_DRAFT.length);
    for (const other of [{ templateId: "t2x" }, { templateId: "t3", numbered: true }]) {
      const options = libraryOptions({ ...line, ...other });
      expect(options).not.toHaveProperty("editableArtwork");
      expect(options).not.toHaveProperty("editableArtworkBySize");
      expect(options.theme).toBe("dark");
    }
  });

  it("refuses a layout that would stop the whole print job, and names the product", () => {
    const long = {
      ...CAMERA,
      name: "Extraordinarily Long Cinema Camera Package With Every Accessory ".repeat(3).trim(),
    };
    expect(() => libraryOptions({ item: long, templateId: "t3", design: layoutFor(long), settings })).toThrow(
      /^Extraordinarily Long.*Custom layout: some text does not fit/
    );
  });
});

describe("appendLibraryLooks", () => {
  const request = (item, sizes = librarySizes(item, designFor(item))) => rowQueueRequest(item, sizes);

  it("queues each product in its own category's look, in the order given", () => {
    const { queue, added } = appendLibraryLooks([], [request(CAMERA), request(LENS), request(CAMERA_2)], {
      settings,
      items,
      designFor,
    });
    expect(added).toBe(3);
    expect(queue.map((e) => [e.item.sku, e.templateId, e.options.theme])).toEqual([
      ["CAM-A", "t2x", "dark"],
      ["LNS-C", "t2x", "light"],
      ["CAM-B", "t2x", "dark"],
    ]);
  });

  it("makes the line the Designer makes, so a product added from both places is queued once", () => {
    const draft = { ...designFor(CAMERA), quantity: 1 };
    const fromDesigner = appendDesignerDrafts([], [CAMERA], new Map([["a", draft]]), items).queue;
    const again = appendLibraryLooks(fromDesigner, [request(CAMERA)], { settings, items, designFor });
    expect(again.added).toBe(0);
    expect(again.queue).toHaveLength(1);
  });

  it("keeps the number of units owned, numbered for one size and as copies for several", () => {
    const three = { ...CAMERA, quantity: 3 };
    const one = appendLibraryLooks([], [request(three)], { settings, items: [three], designFor }).queue;
    expect(one).toHaveLength(1);
    expect(one[0]).toMatchObject({ qty: 3, sequenceConfig: { enabled: true }, options: { theme: "dark" } });
    const two = appendLibraryLooks([], [request(three, ["t3", "t2x"])], { settings, items: [three], designFor }).queue;
    expect(two.map((e) => [e.templateId, e.qty, e.options.theme])).toEqual([
      ["t3", 3, "dark"],
      ["t2x", 3, "dark"],
    ]);
  });

  it("gives a layout to its own size when a product has several", () => {
    const { queue } = appendLibraryLooks([], [request(CAMERA, ["t3", "t2x"])], {
      settings,
      items,
      designFor: layoutFor,
    });
    expect(queue.map((e) => [e.templateId, Boolean(e.options.editableArtwork), e.options.theme])).toEqual([
      ["t3", true, "dark"],
      ["t2x", false, "dark"],
    ]);
    expect(
      appendLibraryLooks(queue, [request(CAMERA, ["t3", "t2x"])], { settings, items, designFor: layoutFor }).added
    ).toBe(0);
  });

  it("queues all or nothing, and refuses a product given twice", () => {
    const before = appendLibraryLooks([], [request(LENS)], { settings, items, designFor }).queue;
    const copy = structuredClone(before);
    const bad = { ...request(CAMERA_2), sizes: ["no-such-size"] };
    const go = (requests) => () => appendLibraryLooks(before, requests, { settings, items, designFor });
    expect(go([request(CAMERA), bad])).toThrow(/valid sticker sizes/);
    expect(go([request(CAMERA), request(CAMERA)])).toThrow(/repeated equipment/);
    expect(go([])).toThrow(/Select equipment first/);
    expect(before).toEqual(copy);
  });

  it("is the plain Library batch when no product has a look", () => {
    const requests = items.map((item) => rowQueueRequest(item));
    expect(appendLibraryLooks([], requests, { settings, items, designFor: () => null })).toEqual(
      appendLibraryBatch([], requests, defaultQueueOptions(settings), items)
    );
  });
});

describe("the import's copies", () => {
  it("make the line the Library makes, so an import after the Library does not print a product twice", () => {
    const rawData = [{ Name: "Camera A", SKU: "CAM-A", Category: "Camera", Copies: "" }];
    const mapping = { name: "Name", sku: "SKU", category: "Category", copies: "Copies" };
    const { preparedRows } = analyzeImport({ rawData, mapping, existingItems: [CAMERA] });
    const merged = mergeImportedItems({ existingItems: [CAMERA], preparedRows });
    const fresh = queueImportedCopies([], preparedRows, merged, settings, designFor);
    expect(fresh.queue).toMatchObject([{ templateId: "t2x", qty: 1, options: { theme: "dark" } }]);
    const library = appendLibraryLooks([], [rowQueueRequest(merged[0], ["t2x"])], {
      settings,
      items: merged,
      designFor,
    });
    expect(queueImportedCopies(library.queue, preparedRows, merged, settings, designFor).added).toBe(0);
  });
});

describe("the screens show what will print", () => {
  const html = (type, props) => renderToStaticMarkup(React.createElement(type, props));
  const noop = () => {};
  const sticker = (item, templateId, options, scale, more = {}) =>
    html(StickerRender, { item, templateId, scale, settings, ...options, ...more });

  it("the Library row shows the look's size as chosen", () => {
    const row = (props) =>
      html(LibraryView, { items: [CAMERA], setItems: noop, onAddToQueue: noop, showToast: noop, settings, ...props });
    const chosen = (out) =>
      [...out.matchAll(/aria-pressed="true"[^>]*aria-label="([^"]+) for CAM-A"/g)].map((m) => m[1]);
    const plain = chosen(row({}));
    const styled = chosen(row({ designFor }));
    expect(plain).toHaveLength(1);
    expect(styled).toHaveLength(1);
    expect(styled).not.toEqual(plain);
  });

  it("Quick Search draws the sticker it adds", () => {
    const out = html(QuickSearchModal, { isOpen: true, onClose: noop, items: [CAMERA], settings, designFor });
    const { qrConfig = null, ...options } = designFor(CAMERA).options;
    expect(out).toContain(
      sticker(CAMERA, "t2x", { ...options, qrConfig }, 3.78 * 0.55, { showCutMarks: false, outline: true })
    );
  });

  it("the import preview opens on the look's size and draws the look", () => {
    const row = { ...CAMERA, _index: 0 };
    const plain = html(ImportLabelPreview, { row, settings, onClose: noop });
    const styled = html(ImportLabelPreview, { row, settings, onClose: noop, designFor });
    expect(plain).toMatch(/<option value="t3" selected/);
    expect(styled).toMatch(/<option value="t2x" selected/);
    const { qrConfig = null, ...options } = designFor(CAMERA).options;
    expect(styled).toContain(sticker(row, "t2x", { ...options, qrConfig }));
  });
});

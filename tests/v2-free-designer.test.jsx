// V2 Master Specification acceptance tests (ST-21 through ST-29):
// Covers document schema, object editing, persistence/bundles, templates/assets,
// cut contours, Unicode & leading-zero variable batches, immutable print snapshots, and UI mount.

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_FREE_SIZE_MM,
  createBlankDesign,
  createLayer,
  inspectFreeDesignPreflight,
  mmToDpiPx,
  resizeDesignDocument,
  sanitizeSvgMarkup,
  validateDesignDocument,
} from "../src/utils/freeDesignDoc.js";
import {
  alignLayers,
  copyLayersToClipboard,
  createHistoryStack,
  deleteLayers,
  distributeLayers,
  duplicateLayers,
  groupLayers,
  moveLayers,
  pasteLayersFromClipboard,
  pushHistory,
  redoHistory,
  reorderLayer,
  undoHistory,
  ungroupLayer,
  updateLayer,
} from "../src/utils/freeDesignOps.js";
import {
  BUILT_IN_FREE_TEMPLATES,
  addAssetDedup,
  duplicateProject,
  exportProjectBundle,
  findAssetReferences,
  importProjectBundle,
  instantiateTemplate,
} from "../src/utils/freeDesignStore.js";
import { renderDesignToSvgString } from "../src/utils/freeDesignSvg.js";
import {
  extractVariableTokens,
  findLongestRowSample,
  generateSequenceRows,
  parseVariableBatchCsv,
  resolveDesignVariables,
} from "../src/utils/freeDesignVariables.js";
import { createFreeDesignQueueEntry, getFreeDesignSnapshot } from "../src/utils/freeDesignPrintAdapter.js";
import { layoutTemplate } from "../src/config/tokens.js";
import { FreeDesignerWorkspace } from "../src/components/designer/FreeDesignerWorkspace.jsx";

describe("ST-22: Independent Free Design document & geometry", () => {
  it("defaults to 40x40 mm square, validates cleanly, and converts 40mm @ 300 DPI to 472px", () => {
    const doc = createBlankDesign();
    expect(doc.widthMm).toBe(DEFAULT_FREE_SIZE_MM.widthMm);
    expect(doc.heightMm).toBe(DEFAULT_FREE_SIZE_MM.heightMm);
    expect(doc.widthMm).toBe(40);
    expect(mmToDpiPx(40, 300)).toBe(472);
    expect(validateDesignDocument(doc)).toEqual({ ok: true, readOnly: false, errors: [] });
  });

  it("applies explicit resize policies (scale vs preserve) and opens future schema versions read-only", () => {
    const lyr = createLayer("text", { xMm: 10, yMm: 10, widthMm: 20, heightMm: 10, fontSizePt: 10 });
    const doc = createBlankDesign({ widthMm: 40, heightMm: 40, layers: [lyr] });

    const scaled = resizeDesignDocument(doc, { widthMm: 80, heightMm: 80, policy: "scale" });
    expect(scaled.layers[0].xMm).toBe(20);
    expect(scaled.layers[0].widthMm).toBe(40);
    expect(scaled.layers[0].fontSizePt).toBe(20);

    const preserved = resizeDesignDocument(doc, { widthMm: 80, heightMm: 80, policy: "preserve" });
    expect(preserved.layers[0].xMm).toBe(10);
    expect(preserved.layers[0].widthMm).toBe(20);

    const futureCheck = validateDesignDocument({ ...doc, schemaVersion: 99 });
    expect(futureCheck.ok).toBe(true);
    expect(futureCheck.readOnly).toBe(true);
  });
});

describe("ST-23: Object editing, locking, grouping, alignment, and coalesced undo/redo", () => {
  it("moves, locks, groups/ungroups, aligns, distributes, copies/pastes, and coalesces drag undo", () => {
    const a = createLayer("text", { id: "a", xMm: 2, yMm: 4, widthMm: 10, heightMm: 6, text: "A" });
    const b = createLayer("shape", { id: "b", xMm: 14, yMm: 10, widthMm: 8, heightMm: 6 });
    const c = createLayer("qr", { id: "c", xMm: 28, yMm: 4, widthMm: 12, heightMm: 12 });
    const doc0 = createBlankDesign({ widthMm: 50, heightMm: 40, layers: [a, b, c] });

    // Coalesced drag undo
    let stack = createHistoryStack(doc0);
    stack = pushHistory(stack, moveLayers(stack.present, ["a"], 2, 0), { coalesceKey: "drag-1" });
    stack = pushHistory(stack, moveLayers(stack.present, ["a"], 3, 0), { coalesceKey: "drag-1" });
    expect(stack.present.layers.find((l) => l.id === "a").xMm).toBe(7);
    stack = undoHistory(stack);
    expect(stack.present.layers.find((l) => l.id === "a").xMm).toBe(2);
    stack = redoHistory(stack);
    expect(stack.present.layers.find((l) => l.id === "a").xMm).toBe(7);

    // Locked layer cannot move or be deleted
    const lockedDoc = updateLayer(doc0, "a", { locked: true });
    expect(moveLayers(lockedDoc, ["a"], 5, 5).layers[0].xMm).toBe(2);
    expect(deleteLayers(lockedDoc, ["a"]).layers.some((l) => l.id === "a")).toBe(true);

    // QR aspect ratio lock
    const resizedQr = updateLayer(doc0, "c", { widthMm: 16 });
    expect(resizedQr.layers.find((l) => l.id === "c").heightMm).toBe(16);

    // Group & ungroup + reorder + align + distribute + duplicate + clipboard
    const { doc: grouped, groupId } = groupLayers(doc0, ["a", "b"]);
    expect(groupId).toBeTruthy();
    expect(validateDesignDocument(grouped).ok).toBe(true);
    const ungrouped = ungroupLayer(grouped, groupId);
    expect(ungrouped.layers.some((l) => l.type === "group")).toBe(false);

    const reordered = reorderLayer(doc0, "a", "top");
    expect(reordered.layers[reordered.layers.length - 1].id).toBe("a");

    const aligned = alignLayers(doc0, ["a", "b"], "left");
    expect(aligned.layers.find((l) => l.id === "b").xMm).toBe(2);

    const dist = distributeLayers(doc0, ["a", "b", "c"], "horizontal");
    expect(dist.layers.find((l) => l.id === "b").xMm).toBe(16);

    const dup = duplicateLayers(doc0, ["a"]);
    expect(dup.createdIds).toHaveLength(1);
    const clip = copyLayersToClipboard(doc0, ["a"]);
    const pasted = pasteLayersFromClipboard(doc0, clip);
    expect(pasted.createdIds).toHaveLength(1);
  });
});

describe("ST-24 / ST-25 / ST-26: Persistence, templates, assets, security & cut contours", () => {
  it("instantiates independent template copies, deduplicates assets, sanitizes SVG, and separates cut contours", () => {
    const tpl = BUILT_IN_FREE_TEMPLATES.find((t) => t.id === "tpl-brand-sq40");
    const copy1 = instantiateTemplate(tpl, { name: "Custom Copy" });
    copy1.layers[0].xMm = 99;
    expect(tpl.doc.layers[0].xMm).not.toBe(99);

    const copy2 = duplicateProject(copy1);
    expect(copy2.id).not.toBe(copy1.id);

    // Malicious SVG sanitization & asset deduplication
    const dirtySvg = '<svg onload="alert(1)"><script>evil()</script><rect width="10" height="10"/></svg>';
    const clean = sanitizeSvgMarkup(dirtySvg);
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("onload");

    const { assets: a1, asset } = addAssetDedup([], {
      name: "badge.svg",
      mimeType: "image/svg+xml",
      dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(dirtySvg)}`,
    });
    const { assets: a2, deduplicated } = addAssetDedup(a1, {
      name: "badge-dup.svg",
      mimeType: "image/svg+xml",
      dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(dirtySvg)}`,
    });
    expect(deduplicated).toBe(true);
    expect(a2).toHaveLength(1);

    const projWithAsset = createBlankDesign({
      layers: [
        createLayer("image", { assetId: asset.id, src: asset.dataUrl }),
        createLayer("logo", { widthMm: 10, heightMm: 4 }), // triggers text fallback
        createLayer("path", { name: "Custom Cut", pathData: "M 0 0 L 40 0 L 40 40 Z", isCutContour: true }),
      ],
    });
    expect(findAssetReferences(asset.id, [projWithAsset])).toHaveLength(1);

    // Compact logo fallback + separate cut-contour layer in canonical SVG
    const svg = renderDesignToSvgString(projWithAsset, { includeCutContour: true });
    expect(svg).toContain('width="40mm" height="40mm"');
    expect(svg).toContain("Babin Rentals");
    expect(svg).toContain('id="cut-contour"');
    expect(inspectFreeDesignPreflight(projWithAsset).some((w) => w.code === "LOGO_FALLBACK")).toBe(true);

    // Portable bundle round-trip + invalid JSON rejection
    const bundle = exportProjectBundle(projWithAsset, a2);
    const imported = importProjectBundle(bundle);
    expect(imported.ok).toBe(true);
    expect(imported.document.layers).toHaveLength(3);
    expect(importProjectBundle("{not-json").ok).toBe(false);
  });
});

describe("Free Designer SVG pictures: base64 and percent-encoded data URLs", () => {
  // FreeDesignerWorkspace reads a picture with FileReader.readAsDataURL, which writes "data:image/svg+xml;base64,...".
  const badgeMarkup =
    '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" onload="alert(1)"><script>evil()</script><rect width="10" height="10"/></svg>';
  const base64DataUrl = (markup) => `data:image/svg+xml;base64,${Buffer.from(markup, "utf8").toString("base64")}`;
  const payloadOf = (dataUrl) => decodeURIComponent(dataUrl.slice(dataUrl.indexOf(",") + 1));

  it("stores a base64 SVG picture as the sanitised markup its data URL decodes to", () => {
    const { asset } = addAssetDedup([], {
      name: "badge.svg",
      mimeType: "image/svg+xml",
      dataUrl: base64DataUrl(badgeMarkup),
    });
    expect(asset.dataUrl.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
    expect(payloadOf(asset.dataUrl)).toBe(sanitizeSvgMarkup(badgeMarkup));
  });

  it("decodes base64 SVG bytes as UTF-8, so non-ASCII text in the picture survives", () => {
    const markup =
      '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="10"><text x="0" y="8">बबिन रेन्टल्स</text></svg>';
    const { asset } = addAssetDedup([], {
      name: "label.svg",
      mimeType: "image/svg+xml",
      dataUrl: base64DataUrl(markup),
    });
    expect(payloadOf(asset.dataUrl)).toBe(markup);
  });

  it("stores the same picture identically whether its data URL is base64 or percent-encoded", () => {
    const fromPercent = addAssetDedup([], {
      name: "badge.svg",
      mimeType: "image/svg+xml",
      dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(badgeMarkup)}`,
    });
    const fromBase64 = addAssetDedup([], {
      name: "badge.svg",
      mimeType: "image/svg+xml",
      dataUrl: base64DataUrl(badgeMarkup),
    });
    expect(fromBase64.asset.dataUrl).toBe(fromPercent.asset.dataUrl);
    expect(fromBase64.asset.hash).toBe(fromPercent.asset.hash);
  });

  it("re-importing a bundle that holds a base64 SVG picture keeps the sanitised markup", () => {
    const bundle = JSON.stringify({
      bundleVersion: 1,
      document: createBlankDesign({
        layers: [createLayer("image", { assetId: "asset-svg", src: base64DataUrl(badgeMarkup) })],
      }),
      assets: [
        {
          id: "asset-svg",
          hash: "ast-test",
          name: "badge.svg",
          mimeType: "image/svg+xml",
          dataUrl: base64DataUrl(badgeMarkup),
        },
      ],
    });
    const imported = importProjectBundle(bundle);
    expect(imported.ok).toBe(true);
    expect(payloadOf(imported.assets[0].dataUrl)).toBe(sanitizeSvgMarkup(badgeMarkup));
  });

  it("a malformed base64 picture in a bundle is stored empty and does not stop the import", () => {
    const bundle = JSON.stringify({
      bundleVersion: 1,
      document: createBlankDesign(),
      assets: [
        {
          id: "asset-bad",
          hash: "ast-bad",
          name: "bad.svg",
          mimeType: "image/svg+xml",
          dataUrl: "data:image/svg+xml;base64,@@not-base64@@",
        },
      ],
    });
    const imported = importProjectBundle(bundle);
    expect(imported.ok).toBe(true);
    expect(imported.assets).toHaveLength(1);
    expect(payloadOf(imported.assets[0].dataUrl)).toBe("");
  });

  it("exports a base64-sourced SVG picture as an image whose data URL decodes to the markup", () => {
    const { asset } = addAssetDedup([], {
      name: "badge.svg",
      mimeType: "image/svg+xml",
      dataUrl: base64DataUrl(badgeMarkup),
    });
    const doc = createBlankDesign({ layers: [createLayer("image", { assetId: asset.id, src: asset.dataUrl })] });
    const href = /<image href="([^"]+)"/.exec(renderDesignToSvgString(doc))?.[1];
    expect(href).toBeDefined();
    expect(payloadOf(href)).toBe(sanitizeSvgMarkup(badgeMarkup));
  });
});

describe("ST-27 / ST-28: Variables, Unicode, 200-row batch & immutable Print Queue snapshots", () => {
  it("preserves leading zeros and Nepali Unicode, isolates bad CSV rows, and creates immutable queue snapshots", () => {
    const csv = ["sku,name,copies", "0012,बबिन रेन्टल्स FX3,2", "0013,Bad Row,notanumber", "0014,Aputure 600d Pro,3"].join(
      "\n"
    );
    const parsed = parseVariableBatchCsv(csv);
    expect(parsed.validRows).toHaveLength(2);
    expect(parsed.rejectedRows).toHaveLength(1);
    expect(parsed.validRows[0].row.sku).toBe("0012");
    expect(parsed.validRows[0].row.name).toBe("बबिन रेन्टल्स FX3");
    expect(findLongestRowSample(parsed.validRows).name).toBe("बबिन रेन्टल्स FX3");

    const seq200 = generateSequenceRows({ prefix: "A-", start: 1, end: 200, pad: 3, copies: 2 });
    expect(seq200).toHaveLength(200);
    expect(seq200[0].row.location).toBe("A-001");
    expect(seq200[199].row.location).toBe("A-200");

    // Variable resolution + immutable snapshot
    const doc = createBlankDesign({
      name: "Kit Label",
      widthMm: 40,
      heightMm: 40,
      layers: [createLayer("variable", { id: "v1", text: "{{name}} ({{sku}})", token: "{{name}}" })],
    });
    expect(extractVariableTokens(doc)).toEqual(["name", "sku"]);
    const resolved = resolveDesignVariables(doc, parsed.validRows[0].row);
    expect(resolved.layers[0].text).toBe("बबिन रेन्टल्स FX3 (0012)");

    const queueEntry = createFreeDesignQueueEntry(doc, { qty: 2, variables: parsed.validRows[0].row });
    // Mutating original document MUST NOT affect queued snapshot
    doc.name = "Mutated Later";
    doc.layers[0].text = "MUTATED";
    const snap = getFreeDesignSnapshot(queueEntry);
    expect(snap.name).toBe("Kit Label");
    expect(snap.layers[0].text).toBe("बबिन रेन्टल्स FX3 (0012)");

    // layoutTemplate resolves free-400x400 to 40x40 mm for mixed-size A4 sheet packing
    const tpl = layoutTemplate(queueEntry.templateId);
    expect(tpl.w).toBe(40);
    expect(tpl.h).toBe(40);
  });
});

describe("ST-22 / ST-29: FreeDesignerWorkspace SSR render without library data", () => {
  it("renders a blank 40x40 canvas, tools, layers, inspector, and queue action without library items", () => {
    const html = renderToStaticMarkup(<FreeDesignerWorkspace settings={{}} onQueueFreeEntries={() => {}} />);
    expect(html).toContain('data-testid="free-designer-workspace"');
    expect(html).toContain('data-testid="free-design-artboard"');
    expect(html).toContain('data-testid="free-design-add-queue"');
    expect(html).toContain("40 × 40 mm");
    expect(html).toContain("Templates");
    expect(html).toContain("My Designs");
    expect(html).toContain("Variables &amp; Batch");
  });
});

describe("ST-23–ST-28 Extended Pro Designer Capabilities", () => {
  it("supports official Babin Rentals category icons, flipX/flipY, and physical-mm PDF MediaBox", async () => {
    const { createBlankDesign, createLayer, CATEGORY_ICON_NAMES, BRAND_KIT } =
      await import("../src/utils/freeDesignDoc.js");
    const { flipLayers, computeMoveWithSnapGuides, selectLayersInRect, replaceTextAndLogosBatch } =
      await import("../src/utils/freeDesignOps.js");
    const { renderDesignToSvgString, buildPhysicalMmPdfBytes } = await import("../src/utils/freeDesignSvg.js");

    expect(CATEGORY_ICON_NAMES).toContain("Camera");
    expect(CATEGORY_ICON_NAMES).toContain("Battery / Power");
    expect(BRAND_KIT.colors.length).toBeGreaterThanOrEqual(6);

    let doc = createBlankDesign({ widthMm: 40, heightMm: 40 });
    const iconLyr = createLayer("icon", { xMm: 4, yMm: 4, widthMm: 8, heightMm: 8, iconName: "Camera" });
    const textLyr = createLayer("text", { xMm: 14, yMm: 4, widthMm: 20, heightMm: 6, text: "Old Brand" });
    doc = { ...doc, layers: [iconLyr, textLyr] };

    // Flip X
    doc = flipLayers(doc, [iconLyr.id], "x");
    expect(doc.layers[0].flipX).toBe(true);
    const svg = renderDesignToSvgString(doc);
    expect(svg).toContain("scale(-1 1)");
    expect(svg).toContain("M4.5 7H19.5"); // Camera icon SVG path

    // Neighbor snap guides (moving textLyr left edge near iconLyr right edge = 12 mm)
    const snapped = computeMoveWithSnapGuides(doc, [textLyr.id], -1.8, 0, { snapGridMm: 0, snapNeighbors: true });
    expect(snapped.doc.layers[1].xMm).toBe(12);
    expect(snapped.guides.some((g) => g.axis === "x" && g.posMm === 12)).toBe(true);

    // Alt override disables snapping
    const unsnapped = computeMoveWithSnapGuides(doc, [textLyr.id], -1.8, 0, {
      snapGridMm: 1,
      snapNeighbors: true,
      disableSnap: true,
    });
    expect(unsnapped.doc.layers[1].xMm).toBe(12.2);
    expect(unsnapped.guides).toHaveLength(0);

    // Marquee selection
    const hit = selectLayersInRect(doc, { x1: 0, y1: 0, x2: 13, y2: 13 });
    expect(hit).toEqual([iconLyr.id]);

    // Batch text replace
    const replaced = replaceTextAndLogosBatch(doc, { findText: "Old Brand", replaceText: "Babin Rentals" });
    expect(replaced.layers[1].text).toBe("Babin Rentals");

    // Physical-mm PDF MediaBox exact point verification (40mm = 113.386 pt)
    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const pdfBytes = buildPhysicalMmPdfBytes(fakeJpeg, 472, 472, 40, 40);
    const pdfText = new TextDecoder().decode(pdfBytes);
    expect(pdfText.startsWith("%PDF-1.4")).toBe(true);
    expect(pdfText).toContain("/MediaBox [0 0 113.386 113.386]");
    expect(pdfText).toContain("/TrimBox [0 0 113.386 113.386]");
    expect(pdfText).toContain("%%EOF");
  });

  it("maps Library equipment items into non-mutating variable batch rows with serial overrides and copies", async () => {
    const { equipmentItemsToBatchRows, resolveDesignVariables } = await import("../src/utils/freeDesignVariables.js");
    const { createBlankDesign, createLayer } = await import("../src/utils/freeDesignDoc.js");

    const sampleItems = [
      {
        id: "eq-1",
        sku: "CAM-FX6-01",
        name: "Sony FX6 Cinema Camera",
        category: "Camera",
        serial_number: "SN-900",
        qr_url: "https://babinrentals.com/p/cam-fx6-01",
      },
    ];
    const rows = equipmentItemsToBatchRows(sampleItems, {
      serialOverrides: { "eq-1": "SN-900" },
      copiesOverrides: { "eq-1": 2 },
    });
    expect(rows).toHaveLength(2);
    expect(rows[0].sku).toBe("CAM-FX6-01");
    expect(rows[0].serial).toBe("SN-900-01");
    expect(rows[1].serial).toBe("SN-900-02");
    expect(rows[0].url).toBe("https://babinrentals.com/p/cam-fx6-01");
    // Original item untouched
    expect(sampleItems[0].serial_number).toBe("SN-900");

    let doc = createBlankDesign();
    doc = {
      ...doc,
      layers: [
        createLayer("text", { text: "{{sku}} · {{serial}}" }),
        createLayer("icon", { iconName: "Other", bindCategory: true }),
      ],
    };
    const resolved = resolveDesignVariables(doc, rows[0]);
    expect(resolved.layers[0].text).toBe("CAM-FX6-01 · SN-900-01");
    expect(resolved.layers[1].iconName).toBe("Camera");
  });
});

describe("ST-39 / ST-41 / ST-42 Whole-System Experience (Focus Mode, Settings Search, Command Palette)", () => {
  it("renders CommandPalette with navigation, Free Designer, My Designs, and equipment items", async () => {
    const { CommandPalette } = await import("../src/components/common/CommandPalette.jsx");
    const html = renderToStaticMarkup(
      <CommandPalette
        open={true}
        onClose={() => {}}
        items={[{ id: "eq-99", sku: "CAM-FX9-01", name: "Sony FX9 Cinema Camera", category: "Camera" }]}
      />
    );
    expect(html).toContain('data-testid="command-palette"');
    expect(html).toContain("Open Free Designer (40×40 mm)");
    expect(html).toContain("Open My Designs");
    expect(html).toContain("CAM-FX9-01");
  });

  it("renders distraction-free Focus Mode toggle inside FreeDesignerWorkspace", async () => {
    const { FreeDesignerWorkspace } = await import("../src/components/designer/FreeDesignerWorkspace.jsx");
    const html = renderToStaticMarkup(<FreeDesignerWorkspace settings={{}} />);
    expect(html).toContain('data-testid="free-design-focus-toggle"');
    expect(html).toContain("Focus");
  });
});

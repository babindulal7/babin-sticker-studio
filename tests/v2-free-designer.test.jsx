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

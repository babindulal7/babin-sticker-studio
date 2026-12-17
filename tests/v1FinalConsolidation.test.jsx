import React from "react";
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TEMPLATE_IDS, TEMPLATES } from "../src/config/tokens.js";
import { DEFAULT_LAYOUT_DRAFT } from "../src/utils/layoutDraft.js";
import {
  artworkCapabilities,
  artworkGeometry,
  artworkPlan,
  validateArtworkForTemplate,
} from "../src/utils/layoutArtwork.js";
import { addToQueue } from "../src/utils/queueAdd.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { buildPrintDocumentHtml } from "../src/utils/printUtils.js";
import { customTemplateId, customTemplateDescriptor } from "../src/utils/customTemplate.js";
import { buildJobBundle } from "../src/utils/jobBundle.js";
import { revisionDraft } from "../src/utils/jobHistory.js";
import { buildWarehouseBatch } from "../src/utils/warehouseNumbering.js";
import { resolveQrPayload } from "../src/utils/qrIdentity.js";
import { collectProfileBackupWithNotes, applyProfileBackup } from "../src/utils/profileBackup.js";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";
import { PlacedSticker } from "../src/components/print/PlacedSticker.jsx";

const COMPACT_ITEM = {
  id: "eq-v1-final",
  sku: "FX6",
  name: "FX6",
  category: "Camera",
  qr_url: "https://babinrentals.com/products/fx6",
};

function isStandardRect(templateId) {
  const t = TEMPLATES[templateId];
  return t.h > 20 && t.shape !== "circle" && t.shape !== "oval";
}

function editableForTemplate(templateId) {
  if (isStandardRect(templateId)) {
    return artworkPlan(DEFAULT_LAYOUT_DRAFT, ITEM, null, templateId).master;
  }
  const compactMaster = DEFAULT_LAYOUT_DRAFT.map((el) => {
    if (el.id === "name") return { ...el, y: 2.5, h: 8 };
    if (el.id === "sku") return { ...el, y: 11, h: 8 };
    if (el.id === "caption") return { ...el, y: 19.5, h: 8, text: "BR" };
    return el;
  });
  return artworkPlan(compactMaster, COMPACT_ITEM, null, templateId).master;
}

const ITEM = {
  id: "eq-v1-final",
  sku: "CAM-FX6-V1",
  name: "Sony FX6",
  category: "Camera",
  qr_url: "https://babinrentals.com/products/sony-fx6?tab=specs",
};

describe("Sticker Studio V1 Final Consolidation", () => {
  it("verifies every editable sticker format through Designer, queue, preview, and print rendering", () => {
    // 14 shared presets plus the 15 owner-approved presets added in wave 3B.
    expect(TEMPLATE_IDS).toHaveLength(29);
    for (const templateId of TEMPLATE_IDS) {
      const testItem = isStandardRect(templateId) ? ITEM : COMPACT_ITEM;
      const caps = artworkCapabilities(templateId);
      expect(caps.supported).toBe(true);

      const geom = artworkGeometry(DEFAULT_LAYOUT_DRAFT, templateId);
      expect(geom.w).toBe(TEMPLATES[templateId].w);
      expect(geom.h).toBe(TEMPLATES[templateId].h);

      const valid = validateArtworkForTemplate(DEFAULT_LAYOUT_DRAFT, testItem, null, templateId);
      expect(valid.ok).toBe(true);

      const master = editableForTemplate(templateId);
      const { queue, added } = addToQueue([], {
        item: testItem,
        templateId,
        count: 1,
        sequenceConfig: { enabled: false },
        options: { theme: "light", codeType: "qr", editableArtwork: master },
      });
      expect(added).toBe(1);
      expect(queue).toHaveLength(1);

      const job = planJob(queue, { paperSize: "A4" });
      expect(job.ok).toBe(true);
      expect(job.counts.placed).toBe(1);

      const previewHtml = renderToStaticMarkup(
        <StickerRender
          templateId={templateId}
          item={testItem}
          scale={2}
          theme="light"
          codeType="qr"
          editableArtwork={queue[0].options.editableArtwork}
        />
      );
      // A SKU set on two lines (40 x 25 and 25 x 25 defaults) still prints in full: only the line break is ignored.
      expect(previewHtml.replace(/\n/g, "")).toContain(testItem.sku);

      const placedHtml = renderToStaticMarkup(
        <PlacedSticker
          placed={job.pages[0].items[0]}
          k={3.7795275591}
          entry={queue[0]}
          theme="light"
          codeType="qr"
          editableArtwork={queue[0].options.editableArtwork}
        />
      );
      const printDoc = buildPrintDocumentHtml({
        contentHtml: `<div class="page-sheet">${placedHtml}</div>`,
        paperSize: "A4",
        paperDims: { w: job.pageW, h: job.pageH },
        suppressWindowPrint: true,
        autoClose: false,
      });
      expect(printDoc.replace(/\n/g, "")).toContain(testItem.sku);
      expect(printDoc).toContain("page-sheet");
    }
    // 29 sizes: about 1.5 s alone, but over the default 5 s when the machine is busy.
  }, 20_000);

  it("retains physical approval gates for custom-size printing while supporting proof rendering", () => {
    const customId = customTemplateId({ shape: "rounded", w: 60, h: 30, radius: 1.5 });
    expect(customTemplateDescriptor({ shape: "circle", w: 50, h: 50 }).ok).toBe(true);
    expect(() =>
      addToQueue([], {
        item: ITEM,
        templateId: customId,
        count: 1,
        sequenceConfig: { enabled: false },
        options: { theme: "light", codeType: "qr" },
      })
    ).toThrow(/preview-only/i);

    const queue = [
      {
        item: ITEM,
        templateId: customId,
        qty: 1,
        options: { theme: "light", codeType: "qr" },
      },
    ];
    expect(planJob(queue, { paperSize: "A4" }).ok).toBe(false);

    const proof = planJob(queue, { paperSize: "Roll", customGeometryProof: true });
    expect(proof.ok).toBe(true);
    expect(proof.previewOnly).toBe(true);
    expect(buildJobBundle({ plan: proof, pdfBytes: new Uint8Array([1]) }).ok).toBe(false);
    expect(revisionDraft({ plan: proof, queue, geometryHash: "a".repeat(64) }).ok).toBe(false);
  });

  it("keeps duplicate printing warning-only", () => {
    const job = planJob(
      [
        {
          item: ITEM,
          templateId: "t3",
          qty: 2,
          sequenceConfig: { enabled: false },
          options: { theme: "light", codeType: "qr" },
        },
      ],
      { paperSize: "A4" },
      { printedSkus: new Set(["CAM-FX6-V1"]) }
    );
    expect(job.ok).toBe(true);
    expect(job.errors).toEqual([]);
    expect(job.warnings.length).toBeGreaterThan(0);
  });

  it("verifies warehouse numbering, QR links, and backup recovery round-trip", async () => {
    const wh = buildWarehouseBatch({
      prefix: "RACK-A-",
      start: 1,
      end: 3,
      padding: 2,
      warehouse: "Main",
      rack: "A",
    });
    expect(wh.ok).toBe(true);
    expect(wh.entries.map((l) => l.code)).toEqual(["RACK-A-01", "RACK-A-02", "RACK-A-03"]);

    expect(
      resolveQrPayload({
        item: ITEM,
        templateId: "t3",
        qrConfig: { mode: "dual-purpose" },
      })
    ).toBe("https://babinrentals.com/products/sony-fx6?tab=specs&sku=CAM-FX6-V1");

    const store = new Map();
    const load = async (k) => store.get(k) ?? null;
    const save = async (k, v) => {
      store.set(k, v);
      return { ok: true };
    };
    const loadChecked = async (k) => ({ ok: true, value: store.get(k) ?? null });
    const collected = await collectProfileBackupWithNotes(load, loadChecked);
    expect(collected.dropped).toEqual({ printer: 0, cutter: 0 });
    const restored = await applyProfileBackup(collected.backup, "merge", { load, save, loadChecked });
    expect(restored.skipped).toEqual([]);
  });
});

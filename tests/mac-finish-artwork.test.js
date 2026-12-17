import { describe, it, expect } from "vitest";
import { TEMPLATE_IDS, TEMPLATES } from "../src/config/tokens.js";
import { DEFAULT_LAYOUT_DRAFT } from "../src/utils/layoutDraft.js";
import {
  ARTWORK_CONTRACT_VERSION,
  ARTWORK_TEMPLATE,
  ARTWORK_TEMPLATES,
  artworkCapabilities,
  artworkGeometry,
  artworkPlan,
  artworkTemplateSupported,
  artworkTextFit,
  migrateArtworkSnapshot,
  validateArtworkForTemplate,
} from "../src/utils/layoutArtwork.js";
import { customTemplateDescriptor, customGeometryWithinBounds } from "../src/utils/customTemplate.js";
import { resolveQrPayload } from "../src/utils/qrIdentity.js";
import { planJob } from "../src/utils/jobPlanner.js";

const SAMPLE_ITEM = {
  id: "eq-01",
  sku: "CAM-FX6-001",
  name: "Sony FX6 Full-Frame Cinema Camera",
  qr_url: "https://babinrentals.com/products/sony-fx6?view=gear#frag",
};

describe("MAC-01 & MAC-02: shared artwork contract and preset matrix", () => {
  it("derives ARTWORK_TEMPLATES from TEMPLATE_IDS for every preset", () => {
    expect(ARTWORK_CONTRACT_VERSION).toBe(2);
    expect(ARTWORK_TEMPLATES).toEqual(TEMPLATE_IDS);
    // 14 shared presets plus the 15 owner-approved presets added in wave 3B.
    expect(ARTWORK_TEMPLATES).toHaveLength(29);
    for (const id of TEMPLATE_IDS) {
      expect(artworkTemplateSupported(id)).toBe(true);
      const caps = artworkCapabilities(id);
      expect(caps.supported).toBe(true);
      expect(caps.contractVersion).toBe(2);
      expect(caps.w).toBe(TEMPLATES[id].w);
      expect(caps.h).toBe(TEMPLATES[id].h);
    }
  });

  it("migrates legacy 70x30 arrays and v2 objects without losing geometry", () => {
    const legacy = migrateArtworkSnapshot(DEFAULT_LAYOUT_DRAFT, "t3");
    expect(legacy.legacy).toBe(true);
    expect(legacy.master).toHaveLength(5);

    const v2 = migrateArtworkSnapshot({ version: 2, templateId: "t2x", layers: DEFAULT_LAYOUT_DRAFT }, "t2x");
    expect(v2.legacy).toBe(false);
    expect(v2.templateId).toBe("t2x");
    expect(v2.master).toEqual(legacy.master);
  });

  it("maps geometry cleanly across every preset including curved, cable, and prep layouts", () => {
    for (const id of TEMPLATE_IDS) {
      const target = TEMPLATES[id];
      const geom = artworkGeometry(DEFAULT_LAYOUT_DRAFT, id);
      expect(geom.w).toBe(target.w);
      expect(geom.h).toBe(target.h);
      const code = geom.layers.find((l) => l.id === "code");
      expect(code).toBeTruthy();
      expect(Math.abs(code.w - code.h)).toBeLessThan(1e-6);

      if (target.shape === "circle" || target.shape === "oval") {
        expect(customGeometryWithinBounds(geom.layers, target)).toBe(true);
      }
      if (id === "tc") {
        expect(code.x).toBeGreaterThanOrEqual(target.w / 2);
        for (const layer of geom.layers.filter((l) => l.id !== "code")) {
          expect(layer.x + layer.w).toBeLessThanOrEqual(target.w / 2);
        }
      }
      if (id === "tq") {
        for (const layer of geom.layers) {
          expect(layer.y + layer.h).toBeLessThanOrEqual(target.h - target.safe - 4.9);
        }
      }

      const validation = validateArtworkForTemplate(DEFAULT_LAYOUT_DRAFT, SAMPLE_ITEM, null, id);
      expect(validation.ok).toBe(true);
      expect(validation.plan?.w).toBe(target.w);
    }
  });

  it("wraps long names on word boundaries without silently truncating SKU", () => {
    const skuLayer = { id: "sku", x: 21, y: 12, w: 24, h: 6, locked: false };
    const skuFit = artworkTextFit(skuLayer, { ...SAMPLE_ITEM, sku: "CAM-FX6-SERIAL-001" });
    expect(skuFit.truncated).toBe(false);
    expect(skuFit.text.replace(/\n/g, "")).toContain("CAM-FX6-SERIAL-001");

    const nameLayer = { id: "name", x: 21, y: 4, w: 24, h: 8, locked: false };
    const nameFit = artworkTextFit(nameLayer, SAMPLE_ITEM);
    expect(nameFit.truncated).toBe(false);
    expect(nameFit.text.replace(/\n/g, " ")).toContain("Sony");
  });
});

describe("MAC-03: custom template descriptors, boundaries, and 40x40 preservation", () => {
  it("validates all required boundary custom sizes and rejects out-of-range sizes", () => {
    const validCases = [
      { shape: "rect", w: 45, h: 25 },
      { shape: "rect", w: 120, h: 100 },
      { shape: "rect", w: 45, h: 100 },
      { shape: "rect", w: 120, h: 25 },
      { shape: "rect", w: 45, h: 45 },
      { shape: "rect", w: 100, h: 100 },
      { shape: "circle", w: 45, h: 45 },
      { shape: "circle", w: 100, h: 100 },
      { shape: "oval", w: 45, h: 25 },
      { shape: "oval", w: 120, h: 100 },
      { shape: "rounded", w: 55.5, h: 26, radius: 0.1 },
      { shape: "rounded", w: 70, h: 35, radius: 2 },
    ];
    for (const c of validCases) {
      const res = customTemplateDescriptor(c);
      expect(res.ok).toBe(true);
      expect(res.descriptor?.version).toBe(2);
      const geom = artworkGeometry(DEFAULT_LAYOUT_DRAFT, res.descriptor.id);
      expect(customGeometryWithinBounds(geom.layers, res.descriptor)).toBe(true);
    }

    expect(TEMPLATES.tsq.w).toBe(40);
    expect(TEMPLATES.tsq.h).toBe(40);
    expect(customTemplateDescriptor({ shape: "rect", w: 40, h: 40 }).ok).toBe(false);
    expect(customTemplateDescriptor({ shape: "rect", w: 120.1, h: 50 }).ok).toBe(false);
  });
});

describe("MAC-04: Booqable QR payload, safe fallback, and warning-only duplicate printing", () => {
  it("preserves existing query params, strips fragments, and falls back to SKU on invalid URL", () => {
    const url = resolveQrPayload({
      item: SAMPLE_ITEM,
      templateId: ARTWORK_TEMPLATE,
      qrConfig: { mode: "dual-purpose" },
    });
    expect(url).toBe("https://babinrentals.com/products/sony-fx6?view=gear&sku=CAM-FX6-001");

    const fallback = resolveQrPayload({
      item: { ...SAMPLE_ITEM, qr_url: "https://evil.example/products/sony-fx6" },
      templateId: ARTWORK_TEMPLATE,
      qrConfig: { mode: "dual-purpose" },
    });
    expect(fallback).toBe("CAM-FX6-001");
  });

  it("keeps duplicate printing warning-only without blocking valid editable artwork jobs", () => {
    const plan = artworkPlan(DEFAULT_LAYOUT_DRAFT, SAMPLE_ITEM, null, "t3");
    const job = planJob(
      [
        {
          item: SAMPLE_ITEM,
          templateId: "t3",
          qty: 2,
          sequenceConfig: { enabled: false },
          options: { theme: "light", codeType: "qr", editableArtwork: plan.master },
        },
      ],
      { paper: "A4" },
      { printedSkus: new Set(["CAM-FX6-001"]) }
    );
    expect(job.ok).toBe(true);
    expect(job.errors).toEqual([]);
    expect(job.warnings.length).toBeGreaterThan(0);
  });
});

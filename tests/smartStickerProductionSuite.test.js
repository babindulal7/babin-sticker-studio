import { describe, expect, it } from "vitest";
import { TEMPLATES } from "../src/config/tokens.js";
import { customTemplateId, parseCustomTemplate } from "../src/utils/customTemplate.js";
import { addToQueue } from "../src/utils/queueAdd.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { buildJobBundle, expectedCutPath } from "../src/utils/jobBundle.js";
import {
  buildSheetCutSvg,
  buildSheetHpgl,
  cutterMmToPage,
  markCentres,
  pageToCutterMm,
  sheetCutPaths,
} from "../src/utils/cutterUtils.js";
import { brandingNumberAt, smartStickerLayout } from "../src/utils/smartStickerLayout.js";
import {
  applySmartOverrides,
  deleteSmartPreset,
  exportSmartPresetsJson,
  importSmartPresetsJson,
  proofPresetList,
  saveSmartPreset,
  SMART_PROOF_SCHEMA,
} from "../src/utils/smartStickerEdits.js";
import { planSmartProofBatch, smartProofArtwork } from "../src/utils/smartStickerPrintProof.js";

describe("AG-07 all-size adaptive layout matrix & AG-03 branding", () => {
  it("supports every shipped template from TEMPLATES across all 15 nonempty element combinations", () => {
    const templateIds = Object.keys(TEMPLATES);
    expect(templateIds.length).toBeGreaterThan(0);

    for (const id of templateIds) {
      const t = TEMPLATES[id];
      const w = t.w;
      const h = t.h;
      const shape = t.shape === "circle" ? "circle" : t.shape === "oval" ? "oval" : "rect";
      const inset = Math.min(w, h) <= 15 ? 1 : h <= 30 ? 2.5 : 4;

      for (let mask = 1; mask <= 15; mask++) {
        const logo = Boolean(mask & 1);
        const name = mask & 2 ? "Sony FX5 Cinema Camera" : "";
        const sku = mask & 4 ? "CAM-FX5-01" : "";
        const qr = mask & 8 ? "https://babinrentals.com/p/CAM-FX5-01" : "";

        const plan = smartStickerLayout({
          w: shape === "circle" ? Math.min(w, h) : w,
          h: shape === "circle" ? Math.min(w, h) : h,
          shape,
          inset,
          logo,
          name,
          sku,
          qr,
          mode: "equipment",
        });
        expect(plan.layers.length).toBeGreaterThan(0);
        const logoLayer = plan.layers.find((l) => l.id === "logo");
        if (logoLayer) {
          expect(Math.abs(logoLayer.w / logoLayer.h - 600 / 393)).toBeLessThan(1e-6);
        }
        const qrLayer = plan.layers.find((l) => l.id === "qr");
        if (qrLayer) {
          expect(Math.abs(qrLayer.w - qrLayer.h)).toBeLessThan(1e-6);
        }
      }
    }
  });

  it("refuses empty elements and invalid custom dimensions", () => {
    expect(() => smartStickerLayout({ w: 40, h: 40, logo: false })).toThrow(/at least one visible/i);
    expect(() => smartProofArtwork({ mode: "branding", shape: "rect", width: "9", height: "8", logo: true })).toThrow(
      /10–120/
    );
    expect(() =>
      smartProofArtwork({ mode: "branding", shape: "rect", width: "121", height: "40", logo: true })
    ).toThrow(/10–120/);
    expect(() => smartStickerLayout({ w: 40, h: 30, shape: "circle", logo: true })).toThrow(/Invalid sticker geometry/);
    expect(() => smartStickerLayout({ w: 20, h: 10, shape: "rounded", radius: 6, logo: true })).toThrow(
      /Invalid sticker geometry/
    );
  });

  it("supports branding mode combinations, Unicode, and sequential numbering BR-009..BR-011", () => {
    const logoOnly = smartProofArtwork({
      mode: "branding",
      shape: "rect",
      width: "20",
      height: "10",
      logo: true,
      text: "",
      number: "",
      sequence: false,
    });
    expect(logoOnly.layers.map((l) => l.id)).toEqual(["logo"]);

    const fullBranding = smartProofArtwork({
      mode: "branding",
      shape: "oval",
      width: "100",
      height: "40",
      fontMm: "4.5",
      logo: true,
      text: "BABIN RENTALS · कैमरा",
      number: brandingNumberAt("BR-009", 1),
      sequence: true,
    });
    expect(fullBranding.layers.map((l) => l.id)).toEqual(["logo", "text", "number"]);
    expect(fullBranding.layers.find((l) => l.id === "number")?.value).toBe("BR-010");
    expect(brandingNumberAt("BR-009", 2)).toBe("BR-011");
  });

  it("flags dense QR payloads and overflowing text on small labels", () => {
    const dense = smartProofArtwork({
      mode: "equipment",
      shape: "rect",
      width: "20",
      height: "10",
      logo: true,
      name: "Very Long Equipment Name That Cannot Fit At Minimum Size",
      sku: "LONG-SKU-1234567890",
      qr: "https://babinrentals.com/equipment/extremely-long-url-payload-that-exceeds-module-density-1234567890",
      text: "",
      number: "",
      sequence: false,
    });
    expect(dense.errors.length).toBeGreaterThan(0);
    expect(dense.errors.some((e) => e.includes("QR is too dense"))).toBe(true);
  });

  it("rejects out-of-bounds, overlapping, and aspect-distorting manual overrides", () => {
    const auto = smartStickerLayout({ w: 50, h: 20, inset: 2.5, logo: true, name: "Sony FX5", sku: "CAM-01" });
    const logo = auto.layers.find((l) => l.id === "logo");
    expect(() => applySmartOverrides(auto, { logo: { ...logo, w: logo.w * 1.5 } }, 2.5)).toThrow(/proportions/i);
    expect(() => applySmartOverrides(auto, { logo: { ...logo, x: 0.1 } }, 2.5)).toThrow(/safe print area/i);
  });
});

describe("AG-04, AG-05, AG-06 production boundaries & cutter safety", () => {
  it("keeps custom templates blocked in queueAdd and normal planJob, and rejects previewOnly plans in buildJobBundle", () => {
    const customId = customTemplateId({ shape: "rect", w: 50, h: 25, radius: 0 });
    expect(parseCustomTemplate(customId)).not.toBeNull();
    expect(() =>
      addToQueue([], {
        item: { id: "1", sku: "CAM-01", name: "Sony FX5", category: "Camera" },
        templateId: customId,
        count: 1,
        sequenceConfig: { enabled: false },
        options: { theme: "light", codeType: "qr" },
      })
    ).toThrow(/preview-only/i);

    const blockedPlan = planJob(
      [{ item: { id: "1", sku: "CAM-01", name: "Sony FX5", category: "Camera" }, templateId: customId, qty: 1 }],
      { paperSize: "A4" }
    );
    expect(blockedPlan.ok).toBe(false);

    const proofPlan = planJob(
      [{ item: { id: "1", sku: "CAM-01", name: "Sony FX5", category: "Camera" }, templateId: customId, qty: 1 }],
      { paperSize: "A4", customGeometryProof: true }
    );
    expect(proofPlan.ok).toBe(true);
    expect(proofPlan.previewOnly).toBe(true);

    const bundleResult = buildJobBundle({
      plan: proofPlan,
      pdfBytes: new Uint8Array([37, 80, 68, 70]),
      artworkPages: [],
    });
    expect(bundleResult.ok).toBe(false);
    expect(bundleResult.errors[0]).toMatch(/Preview-only/i);
  });

  it("verifies rectangular/rounded cut paths and blocks round/oval cutter paths", () => {
    const page = {
      items: [{ x: 20, y: 20, w: 50, h: 25, templateId: "t3", labelH: 25, shape: "rect" }],
    };
    const paths = sheetCutPaths(page, { pageW: 210, pageH: 297, corner: "bottom-right" });
    expect(paths.length).toBe(1);
    const hpgl = buildSheetHpgl(page, { pageW: 210, pageH: 297, corner: "bottom-right" });
    expect(hpgl).toContain("IN;");
    expect(hpgl).toContain("PU0,0;");
    const svg = buildSheetCutSvg(page, { pageW: 210, pageH: 297, jobId: "TEST-1", pageId: "S1" });
    expect(svg).toContain("<path");

    // Round-trip cutter coordinate check
    const origin = markCentres(210, 297)["bottom-right"];
    const pt = expectedCutPath({ x: 20, y: 20, w: 50, h: 25, templateId: "t3" }, 0)[0];
    const cutterPt = pageToCutterMm(pt, origin, "bottom-right");
    const back = cutterMmToPage(cutterPt, origin, "bottom-right");
    expect(Math.abs(back.x - pt.x)).toBeLessThan(1e-6);
    expect(Math.abs(back.y - pt.y)).toBeLessThan(1e-6);

    // Circle & oval cutter paths must stay blocked
    const circlePage = {
      items: [{ x: 20, y: 20, w: 40, h: 40, templateId: "custom-circle-450-450-0", shape: "circle" }],
    };
    expect(() => sheetCutPaths(circlePage, { pageW: 210, pageH: 297 })).toThrow(/not verified/i);
    expect(() => buildSheetCutSvg(circlePage, { pageW: 210, pageH: 297 })).toThrow(/not verified/i);
  });
});

describe("AG-08 saved smart designs, versioning, export/import & corruption refusal", () => {
  const baseSettings = {
    mode: "branding",
    shape: "rounded",
    width: "50",
    height: "20",
    radius: "1.5",
    fontMm: "4.5",
    logo: true,
    name: "",
    sku: "",
    qr: "",
    text: "BABIN RENTALS",
    number: "BR-001",
    sequence: true,
  };

  it("supports versioned save, update, conflict detection, export/import, and delete", () => {
    const s1 = saveSmartPreset(null, { title: "Logo 50x20", settings: baseSettings });
    expect(s1.presets[0].version).toBe(1);

    expect(() => saveSmartPreset(s1, { title: "Logo 50x20", settings: baseSettings, overwrite: false })).toThrow(
      /already exists/i
    );

    const s2 = saveSmartPreset(s1, {
      title: "Logo 50x20",
      settings: { ...baseSettings, text: "BABIN STUDIO" },
      overwrite: true,
      expectedVersion: 1,
    });
    expect(s2.presets[0].version).toBe(2);

    expect(() =>
      saveSmartPreset(s2, { title: "Logo 50x20", settings: baseSettings, overwrite: true, expectedVersion: 1 })
    ).toThrow(/modified elsewhere/i);

    const json = exportSmartPresetsJson(s2.presets);
    const skipped = importSmartPresetsJson(s2, json, { strategy: "skip" });
    expect(skipped.added).toBe(0);
    expect(skipped.skipped).toBe(1);

    const renamed = importSmartPresetsJson(s2, json, { strategy: "rename" });
    expect(renamed.added).toBe(1);
    expect(renamed.store.presets.map((p) => p.title)).toEqual(["Logo 50x20", "Logo 50x20 (2)"]);

    const deleted = deleteSmartPreset(renamed.store, "Logo 50x20 (2)");
    expect(deleted.presets.length).toBe(1);
  });

  it("refuses corrupt storage or malformed import JSON without overwriting", () => {
    expect(() => proofPresetList({ schema: "wrong", presets: [] })).toThrow(/Invalid smart design library/);
    expect(() => importSmartPresetsJson(null, "{bad json")).toThrow(/not valid JSON/i);
    expect(() =>
      saveSmartPreset({ schema: SMART_PROOF_SCHEMA, presets: "corrupt" }, { title: "X", settings: baseSettings })
    ).toThrow(/Invalid smart design library/);
  });
});

describe("AG-09 mixed sizes & sequential numbering batch preflight", () => {
  it("packs mixed custom sizes with sequential branding numbers on A4, A3, and Roll", () => {
    const drafts = [
      {
        settings: {
          mode: "branding",
          shape: "rect",
          width: "20",
          height: "10",
          logo: true,
          name: "",
          sku: "",
          qr: "",
          text: "",
          number: "",
          sequence: false,
        },
        overrides: {},
        qty: 3,
      },
      {
        settings: {
          mode: "branding",
          shape: "rect",
          width: "50",
          height: "20",
          logo: true,
          name: "",
          sku: "",
          qr: "",
          text: "BABIN RENTALS",
          number: "BR-009",
          sequence: true,
        },
        overrides: {},
        qty: 3,
      },
      {
        settings: {
          mode: "equipment",
          shape: "rect",
          width: "40",
          height: "40",
          logo: true,
          name: "Sony FX5",
          sku: "CAM-FX5-01",
          qr: "CAM-FX5-01",
          text: "",
          number: "",
          sequence: false,
        },
        overrides: {},
        qty: 2,
      },
    ];

    const a4 = planSmartProofBatch(drafts, { paper: "A4", orientation: "portrait" });
    expect(a4.ok).toBe(true);
    expect(a4.previewOnly).toBe(true);
    expect(a4.requested).toBe(8);
    expect(a4.placed).toBe(8);
    const numbers = a4.pages
      .flatMap((p) => p.items)
      .filter((item) => item.item.id.startsWith("2-"))
      .map((item) => item.item.art.layers.find((l) => l.id === "number")?.value);
    expect(numbers).toEqual(["BR-009", "BR-010", "BR-011"]);

    const a3 = planSmartProofBatch(drafts, { paper: "A3", orientation: "landscape" });
    expect(a3.ok).toBe(true);
    expect(a3.pages[0].widthMm).toBe(420);
    expect(a3.pages[0].heightMm).toBe(297);

    const roll = planSmartProofBatch(drafts, { paper: "Roll", rollWidth: 60, rollDpi: 300 });
    expect(roll.ok).toBe(true);
    expect(roll.rollLengthMm).toBeGreaterThan(0);

    const narrowRoll = planSmartProofBatch(drafts, { paper: "Roll", rollWidth: 30, rollDpi: 203 });
    expect(narrowRoll.ok).toBe(false);
    expect(narrowRoll.errors.some((e) => e.includes("wider than the selected roll"))).toBe(true);
  });
});

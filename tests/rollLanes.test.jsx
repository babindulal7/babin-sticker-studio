// ST-R03: labels side by side across a die-cut thermal roll. One label across stays the default and prints as before.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  presetMediaProfiles,
  validateMediaProfile,
  normalizeMediaProfile,
  describeMedia,
  rowWidthOf,
  rollLanesOf,
} from "../src/utils/mediaProfiles.js";
import { planJob } from "../src/utils/jobPlanner.js";
import {
  ARTWORK_PX_PER_MM,
  buildJobBundle,
  bundleGeometryHash,
  planSheets,
  readArtworkPages,
  verifyBundle,
} from "../src/utils/jobBundle.js";
import { buildPrintDocumentHtml, rollRowPageName, rollRowPageRule } from "../src/utils/printUtils.js";
import { StockProfileEditor } from "../src/components/print/StockProfileEditor.jsx";

const now = new Date("2026-12-15T10:00:00Z");
const enc = new TextEncoder();
const PT_PER_MM = 72 / 25.4;
const dieCut = presetMediaProfiles().find((p) => p.id === "media-thermal-62x29-die-cut");
const twoAcross = {
  ...dieCut,
  id: "media-two-across",
  name: "51 x 25, two across",
  rollWidthMm: 51,
  labelLengthMm: 25,
  lanes: 2,
  laneGapMm: 2,
};
const cable = { id: "c1", sku: "CBL-HDMI-01", name: "HDMI cable", category: "Cable" };
const line = (qty, options = {}) => ({
  item: cable,
  templateId: "t2x",
  qty,
  sequenceConfig: { enabled: qty > 1 },
  options: { theme: "light", codeType: "qr", ...options },
});

describe("stock with labels across the roll", () => {
  it("keeps one label across for every shipped stock", () => {
    for (const p of presetMediaProfiles()) {
      expect(p.lanes).toBe(1);
      expect(p.laneGapMm).toBe(null);
    }
    expect(rollLanesOf(dieCut)).toEqual({ count: 1, gapMm: 0 });
  });

  it("accepts two across with a gap, and says so in plain words", () => {
    expect(validateMediaProfile(twoAcross)).toEqual([]);
    expect(rowWidthOf(twoAcross)).toBe(104);
    expect(rollLanesOf(normalizeMediaProfile(twoAcross))).toEqual({ count: 2, gapMm: 2 });
    expect(describeMedia(normalizeMediaProfile(twoAcross))).toContain("2 across with 2 mm between them");
  });

  it("refuses lanes it cannot print", () => {
    expect(validateMediaProfile({ ...twoAcross, lanes: 7 }).join(" ")).toMatch(/Labels across the roll/);
    expect(validateMediaProfile({ ...twoAcross, lanes: 1.5 }).join(" ")).toMatch(/whole number/);
    expect(validateMediaProfile({ ...twoAcross, laneGapMm: null }).join(" ")).toMatch(/give the gap between them/);
    expect(validateMediaProfile({ ...twoAcross, rollWidthMm: 62 }).join(" ")).toMatch(
      /126 mm row, wider than the 120 mm/
    );
  });

  it("has no lanes on a continuous roll or a sheet", () => {
    const continuous = normalizeMediaProfile({ ...presetMediaProfiles()[0], lanes: 3, laneGapMm: 2 });
    expect(continuous.lanes).toBe(1);
    const roll = normalizeMediaProfile({ ...twoAcross, geometry: "continuous", rollWidthMm: 104 });
    expect(roll.lanes).toBe(1);
    expect(roll.laneGapMm).toBe(null);
  });
});

describe("planning a roll with labels side by side", () => {
  it("lays out one row per page, left to right, and leaves the last lane blank when the count is odd", () => {
    const plan = planJob([line(5)], { paperSize: "Roll", media: twoAcross, now, items: [cable] });
    expect(plan.errors).toEqual([]);
    expect(plan.ok).toBe(true);
    expect(plan.lanes).toEqual({ count: 2, gapMm: 2, rowWidthMm: 104 });
    expect(plan.pages.map((p) => p.items.map((a) => a.x))).toEqual([[0, 53], [0, 53], [0]]);
    expect(plan.pages.flatMap((p) => p.items.map((a) => a.entry.sku))).toEqual([
      "CBL-HDMI-01",
      "CBL-HDMI-02",
      "CBL-HDMI-03",
      "CBL-HDMI-04",
      "CBL-HDMI-05",
    ]);
    expect(plan.manifest.media).toMatchObject({ lanes: 2, laneGapMm: 2 });
    expect(plan.stats.perPageFill).toEqual([1, 1, 0.5]);
    expect(plan.manifest.stats.utilization).toBeCloseTo(5 / 6, 4);
    // The roll is three rows long, not five labels.
    expect(plan.rollLengthMm).toBe(3 * 25);
  });

  it("plans one label per page exactly as before when the stock has one across", () => {
    const one = planJob([line(3)], {
      paperSize: "Roll",
      media: { ...twoAcross, lanes: 1, laneGapMm: null },
      now,
      items: [cable],
    });
    expect(one.lanes).toBe(null);
    expect(one.pages).toHaveLength(3);
    expect(one.manifest.media).not.toHaveProperty("lanes");
    const legacy = planJob([line(3)], {
      paperSize: "Roll",
      media: (() => {
        const { lanes: _l, laneGapMm: _g, ...rest } = twoAcross;
        return rest;
      })(),
      now,
      items: [cable],
    });
    expect(bundleGeometryHash(one)).toBe(bundleGeometryHash(legacy));
  });

  it("prints the same queue on one, two or three across, with each roll saved as its own stock", () => {
    const compact = { ...cable, sku: "CBL-XLR-01" };
    const queue = [{ ...line(7), item: compact, templateId: "t2" }];
    const stock = (lanes) => ({
      ...dieCut,
      id: `media-38x19-${lanes}`,
      name: `38 x 19, ${lanes} across`,
      rollWidthMm: 38,
      labelLengthMm: 19,
      lanes,
      laneGapMm: lanes > 1 ? 2 : null,
    });
    for (const lanes of [1, 2, 3]) expect(validateMediaProfile(stock(lanes))).toEqual([]);
    const plans = [1, 2, 3].map((lanes) =>
      planJob(queue, { paperSize: "Roll", media: normalizeMediaProfile(stock(lanes)), now, items: [compact] })
    );
    expect(plans.map((p) => p.ok)).toEqual([true, true, true]);
    expect(plans.map((p) => p.pages.length)).toEqual([7, 4, 3]);
    expect(plans.map((p) => p.lanes?.rowWidthMm ?? null)).toEqual([null, 78, 118]);
    expect(plans[2].pages.map((p) => p.items.map((a) => a.x))).toEqual([[0, 40, 80], [0, 40, 80], [0]]);
    // Every plan holds the same seven labels in the same order.
    for (const plan of plans)
      expect(plan.pages.flatMap((p) => p.items.map((a) => a.entry.sku))).toEqual(
        Array.from({ length: 7 }, (_, i) => `CBL-XLR-0${i + 1}`)
      );
  });

  it("still holds a label of another size on a two-across stock", () => {
    const plan = planJob([{ ...line(1), templateId: "t3" }], {
      paperSize: "Roll",
      media: twoAcross,
      now,
      items: [cable],
    });
    expect(plan.ok).toBe(false);
  });

  it("gives each row page the row's width for the export check", () => {
    const plan = planJob([line(3)], { paperSize: "Roll", media: twoAcross, now, items: [cable] });
    expect(planSheets(plan).map((s) => [s.widthMm, s.heightMm])).toEqual([
      [104, 25],
      [104, 25],
    ]);
  });
});

describe("printing rows across the roll", () => {
  it("names a page as wide as the row and adds its rule to the print document", () => {
    expect(rollRowPageName("t2x", 104)).toBe("br-t2x-row-104000");
    expect(rollRowPageRule("t2x", 104)).toBe("@page br-t2x-row-104000 { size: 104mm 25mm; margin: 0mm; }");
    const html = buildPrintDocumentHtml({ paperSize: "Roll", rollTemplateIds: ["t2x"], rollRowWidthMm: 104 });
    expect(html).toContain("@page br-t2x-row-104000 { size: 104mm 25mm; margin: 0mm; }");
    expect(buildPrintDocumentHtml({ paperSize: "Roll", rollTemplateIds: ["t2x"] })).not.toContain("-row-");
  });

  it("reads each label of a row back from the artwork and makes a bundle that verifies", () => {
    const plan = planJob([line(3)], { paperSize: "Roll", media: twoAcross, now, items: [cable] });
    const fakeEl = (attrs, style = {}) => ({ getAttribute: (n) => (n in attrs ? attrs[n] : null), style });
    // As PrintView draws it: a .roll-label row with no SKU of its own, holding each label at its place.
    const sheets = plan.pages.map((page) => {
      const labels = page.items.map((pl) =>
        fakeEl(
          { "data-sku": pl.entry.sku, "data-template-id": pl.entry.templateId },
          {
            left: `${pl.x * ARTWORK_PX_PER_MM}px`,
            top: `${pl.y * ARTWORK_PX_PER_MM}px`,
            width: `${pl.w * ARTWORK_PX_PER_MM}px`,
            height: `${pl.h * ARTWORK_PX_PER_MM}px`,
          }
        )
      );
      return { getAttribute: () => null, querySelectorAll: () => labels };
    });
    const artworkPages = readArtworkPages(sheets);
    expect(artworkPages.map((p) => p.map((a) => Math.round(a.x)))).toEqual([[0, 53], [0]]);
    const kids = plan.pages.map((_, i) => `${3 + i} 0 R`).join(" ");
    const pages = plan.pages
      .map(
        (_, i) =>
          `${3 + i} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${(104 * PT_PER_MM).toFixed(3)} ${(25 * PT_PER_MM).toFixed(3)}] >>\nendobj\n`
      )
      .join("");
    const pdfBytes = enc.encode(
      `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${plan.pages.length} >>\nendobj\n${pages}%%EOF\n`
    );
    const bundle = buildJobBundle({ plan, pdfBytes, artworkPages, cutterOn: false, createdAt: now.toISOString() });
    expect(bundle.errors ?? []).toEqual([]);
    expect(bundle.ok).toBe(true);
    expect(verifyBundle(bundle.zip).ok).toBe(true);
    expect(bundle.manifest.profiles.media).toMatchObject({ lanes: 2, laneGapMm: 2 });
  });
});

describe("stock editor", () => {
  it("offers labels across for a die-cut roll only", () => {
    const html = (media) =>
      renderToStaticMarkup(
        <StockProfileEditor media={media} profiles={[media]} onChoose={() => {}} onSave={() => {}} />
      );
    expect(html(dieCut)).toContain("Labels across the roll");
    expect(html(dieCut)).not.toContain("Gap between labels across, mm");
    expect(html(normalizeMediaProfile(twoAcross))).toContain("Gap between labels across, mm");
    expect(html(presetMediaProfiles().find((p) => p.id === "media-thermal-continuous"))).not.toContain(
      "Labels across the roll"
    );
  });
});

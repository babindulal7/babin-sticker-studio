// The codes on a label must scan: they decode back to the SKU, and each keeps its blank quiet zone.
// QR: 4 modules of white on labels 25 mm and taller, 2 on smaller ones. Code 128: 10 bars at each end.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import JsBarcode from "jsbarcode";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";
import { barcodeOptions, barcodeValue } from "../src/components/sticker/BarcodeSvg.jsx";
import {
  DEFAULT_SETTINGS,
  TEMPLATE_IDS,
  labelQrContent,
  layoutTemplate,
  resolveCodeType,
} from "../src/config/tokens.js";
import { normalizeScan } from "../src/utils/scanSession.js";
import {
  BARCODE_QUIET_MODULES,
  code128Modules,
  labelBarcodeGeometry,
  labelQrGeometry,
  minBarMm,
  qrMarginModules,
  qrQuietTarget,
  SCANNABLE_BAR_MM,
  barcodeTooThin,
  labelCodeType,
} from "../src/utils/codeGeometry.js";
import { decodeCode128Svg, decodeQrMatrix, matrixFromQrSvg, qrSvgMarginModules } from "../src/utils/codeDecode.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { fakeSvgDocument } from "./helpers/fakeSvgDocument.js";

const SKUS = ["CAM-FX3-01", "LEN-2470-01", "GRP-10-10-SKM-KIT", "VID-TX-RX-CVSDI2-ACC", "aud-rode-ntg5_03", "0007"];
const THEMES = ["light", "dark", "warning"];
const ALL_CODES = { ...DEFAULT_SETTINGS, codeOnSmallLabels: true };

function luminance(color) {
  const named = { white: "#ffffff", black: "#000000" };
  let hex = (named[String(color).toLowerCase()] ?? String(color)).replace("#", "");
  if (hex.length === 3) hex = [...hex].map((c) => c + c).join("");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function qrSvgFrom(markup) {
  const m = markup.match(/<svg[^>]*aria-label="Scan QR"[^>]*>[\s\S]*?<\/svg>/);
  return m ? m[0] : null;
}

describe("barcode SKUs Code 128 cannot carry (QP-01, QP-03)", () => {
  const barcodeRequest = { templateId: "t3", requested: "barcode", settings: DEFAULT_SETTINGS };

  it("prints a QR for a SKU with non-ASCII characters, not a barcode of its stripped value", () => {
    expect(labelCodeType({ ...barcodeRequest, sku: "LNS-É01" })).toBe("qr");
    expect(labelCodeType({ ...barcodeRequest, sku: "CÁM-Ω-01" })).toBe("qr");
    expect(labelCodeType({ ...barcodeRequest, sku: "LNS–01" })).toBe("qr");
  });

  it("still prints a barcode for an ASCII SKU that scans", () => {
    expect(labelCodeType({ ...barcodeRequest, sku: "LNS-01" })).toBe("barcode");
  });

  it("prints a QR, not an empty barcode, when the SKU is empty", () => {
    expect(labelCodeType({ ...barcodeRequest, sku: "   " })).toBe("qr");
  });
});

describe("QR quiet zone", () => {
  it("asks for 4 modules on labels 25 mm and taller, 2 below", () => {
    expect(qrQuietTarget(25)).toBe(4);
    expect(qrQuietTarget(45)).toBe(4);
    expect(qrQuietTarget(19)).toBe(2);
    expect(qrQuietTarget(10)).toBe(2);
  });

  it("adds the smallest margin that reaches the target", () => {
    // No white gap: the margin itself is the whole quiet zone.
    expect(qrMarginModules({ drawMm: 20, gapMm: 0, modules: 21, target: 4 })).toBe(4);
    // A wide white gap already does it.
    expect(qrMarginModules({ drawMm: 20, gapMm: 5, modules: 21, target: 4 })).toBe(0);
    // 1.2 mm of white is about 1.3 squares of a 21-square code in 20 mm, so 3 more are drawn.
    expect(qrMarginModules({ drawMm: 20, gapMm: 1.2, modules: 21, target: 4 })).toBe(3);
    expect(qrMarginModules({ drawMm: 0, gapMm: 0, modules: 21, target: 4 })).toBe(0);
  });

  it("every label size and colour keeps its target quiet zone", () => {
    for (const id of TEMPLATE_IDS) {
      for (const theme of THEMES) {
        for (const sku of SKUS) {
          const g = labelQrGeometry(id, sku, { theme });
          if (!g) continue;
          expect(g.quietModules).toBeGreaterThanOrEqual(qrQuietTarget(layoutTemplate(id).h) - 1e-9);
        }
      }
    }
  });

  it(
    "the QR drawn on every label scans to the SKU (or its shop link) and carries the margin the geometry asks for",
    { timeout: 30000 },
    () => {
      let checked = 0;
      for (const templateId of TEMPLATE_IDS) {
        if (resolveCodeType({ templateId, requested: "qr", settings: ALL_CODES }) !== "qr") continue;
        for (const theme of THEMES) {
          for (const sku of SKUS) {
            const markup = renderToStaticMarkup(
              React.createElement(StickerRender, {
                templateId,
                item: { sku, name: "Test item", category: "Camera" },
                theme,
                codeType: "qr",
                settings: ALL_CODES,
              })
            );
            const svg = qrSvgFrom(markup);
            expect(svg, `${templateId} ${theme}`).not.toBeNull();
            const content = labelQrContent({ sku, name: "Test item" }, templateId, { website: ALL_CODES.website });
            const text = decodeQrMatrix(matrixFromQrSvg(svg)).text;
            expect(text).toBe(content);
            expect(normalizeScan(text)).toBe(sku);
            expect(qrSvgMarginModules(svg)).toBe(labelQrGeometry(templateId, content, { theme }).marginModules);
            checked++;
          }
        }
      }
      expect(checked).toBeGreaterThan(100);
    }
  );

  it(
    "no QR square falls outside its drawing, and the squares are dark on a light panel on every label",
    { timeout: 30000 },
    () => {
      // What a test can check before printing: nothing is clipped and the contrast is high. Whether the printed
      // label scans on the shop's own scanners is checked separately with the printer test kit.
      let checked = 0;
      for (const templateId of TEMPLATE_IDS) {
        if (resolveCodeType({ templateId, requested: "qr", settings: ALL_CODES }) !== "qr") continue;
        for (const theme of THEMES) {
          for (const sku of SKUS) {
            const markup = renderToStaticMarkup(
              React.createElement(StickerRender, {
                templateId,
                item: { sku, name: "Sony FX3 Camera Body with a long name", category: "Camera" },
                theme,
                codeType: "qr",
                settings: ALL_CODES,
              })
            );
            const label = `${templateId} ${theme} ${sku}`;
            const svg = qrSvgFrom(markup);
            expect(svg, label).not.toBeNull();
            const total = Number(svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)[1]);
            const d = svg.match(/<path[^>]*\sd="([^"]*)"/)[1];
            for (const m of d.matchAll(/M([\d.-]+),([\d.-]+)h1v1h-1z/g)) {
              const x = Number(m[1]);
              const y = Number(m[2]);
              expect(x >= 0 && y >= 0 && x + 1 <= total && y + 1 <= total, `${label} square at ${x},${y}`).toBe(true);
            }
            const fill = svg.match(/<path[^>]*\sfill="([^"]+)"/)?.[1] ?? "#000000";
            const before = markup.slice(0, markup.indexOf(svg));
            const panel =
              svg.match(/<rect[^>]*\sfill="([^"]+)"/)?.[1] ??
              [...before.matchAll(/background(?:-color)?:\s*(#[0-9a-fA-F]{3,8}|white|black)\b/g)].pop()?.[1];
            expect(panel, label).toBeTruthy();
            expect(contrastRatio(fill, panel), `${label} ${fill} on ${panel}`).toBeGreaterThanOrEqual(7);
            expect(luminance(fill), label).toBeLessThan(luminance(panel));
            checked++;
          }
        }
      }
      expect(checked).toBeGreaterThan(100);
    }
  );

  it("big labels no longer press the frame against the code", () => {
    // Before: 0.7 modules of white inside the frame on a 100 x 45 label.
    const g = labelQrGeometry("t4", "CAM-FX3-01", { theme: "light" });
    expect(g.marginModules).toBeGreaterThan(0);
    expect(g.quietModules).toBeGreaterThanOrEqual(4);
  });
});

// Bars drawn by JsBarcode with BarcodeSvg's own options, as markup.
function drawBarcode(sku, width = 1.2) {
  const { doc, svg, serialize } = fakeSvgDocument();
  JsBarcode(svg, barcodeValue(sku), { ...barcodeOptions({ width, height: 24 }), xmlDocument: doc });
  return serialize(svg);
}

function barExtents(markup) {
  const width = Number(markup.match(/<svg[^>]*\swidth="([\d.]+)/)[1]);
  // JsBarcode moves the bars right by the left margin with a group transform.
  const shift = Number(markup.match(/<g[^>]*translate\(\s*([\d.]+)/)?.[1] ?? 0);
  let first = Infinity;
  let last = -Infinity;
  for (const m of markup.matchAll(/<rect\b([^>]*)>/g)) {
    const a = m[1];
    if (/fill="(transparent|#fff|#ffffff|white)"/i.test(a) || /fill:\s*(transparent|#fff\b|#ffffff|white)/i.test(a))
      continue;
    const x = Number(a.match(/\sx="([\d.-]+)"/)?.[1] ?? 0);
    const w = Number(a.match(/\swidth="([\d.]+)"/)?.[1] ?? 0);
    if (!w) continue;
    first = Math.min(first, shift + x);
    last = Math.max(last, shift + x + w);
  }
  return { width, first, last };
}

describe("Code 128 quiet zone", () => {
  it("keeps 10 blank bars at each end and still scans to the SKU", () => {
    for (const sku of SKUS) {
      for (const width of [1, 1.2]) {
        const markup = drawBarcode(sku, width);
        expect(decodeCode128Svg(markup).text).toBe(sku);
        const { width: total, first, last } = barExtents(markup);
        expect(first).toBeGreaterThanOrEqual(BARCODE_QUIET_MODULES * width - 1e-6);
        expect(total - last).toBeGreaterThanOrEqual(BARCODE_QUIET_MODULES * width - 1e-6);
        // The whole symbol is the code plus both quiet zones (JsBarcode rounds the SVG width up to a whole px).
        const expected = (code128Modules(sku) + 2 * BARCODE_QUIET_MODULES) * width;
        expect(total).toBeGreaterThanOrEqual(expected - 1e-6);
        expect(total).toBeLessThan(expected + 1);
      }
    }
  });

  it("measures bar width per label: short SKUs scan on everyday labels, long ones on small labels do not", () => {
    expect(labelBarcodeGeometry("t3", "CAM-FX3-01").barMm).toBeGreaterThanOrEqual(minBarMm());
    expect(labelBarcodeGeometry("t2x", "CAM-FX3-01").barMm).toBeGreaterThanOrEqual(minBarMm());
    expect(labelBarcodeGeometry("t1l", "VID-TX-RX-CVSDI2-ACC").barMm).toBeLessThan(minBarMm());
    const g = labelBarcodeGeometry("t3", "CAM-FX3-01");
    expect(g.quietMm).toBeCloseTo(g.barMm * BARCODE_QUIET_MODULES, 9);
  });

  it("a thermal bar is at least two printer dots", () => {
    expect(minBarMm()).toBe(0.19);
    expect(minBarMm({ roll: true, dpi: 203 })).toBe(0.25);
    expect(minBarMm({ roll: true, dpi: 300 })).toBe(0.169);
  });
});

describe("a barcode too thin to scan prints as a QR code", () => {
  // 13 Dec printer test: the app warned about a thin barcode on a small label, and the USB scanner could not
  // read it. Now such a label prints a QR code instead, so no barcode thinner than SCANNABLE_BAR_MM is printed.
  const now = new Date(2026, 11, 12);
  const plan = (sku, templateId, paperSize = "A4") => {
    const item = { id: "x", sku, name: "Test", category: "Audio" };
    return planJob([{ item, templateId, qty: 1, options: { codeType: "barcode" } }], {
      paperSize,
      settings: ALL_CODES,
      items: [item],
      now,
    });
  };
  const render = (templateId, sku, theme = "light") =>
    renderToStaticMarkup(
      React.createElement(StickerRender, {
        templateId,
        item: { sku, name: "Test item", category: "Audio" },
        theme,
        codeType: "barcode",
        settings: ALL_CODES,
      })
    );

  it("the line is two dots on a 203 dpi roll, 0.25 mm", () => {
    expect(SCANNABLE_BAR_MM).toBe(0.25);
  });

  it("keeps a barcode where its bars are wide enough", () => {
    expect(labelCodeType({ templateId: "t3", requested: "barcode", settings: ALL_CODES, sku: "CAM-FX3-01" })).toBe(
      "barcode"
    );
    expect(render("t3", "CAM-FX3-01")).not.toContain('aria-label="Scan QR"');
  });

  it("prints the barcode, and no QR code, on a 45 x 15 mini label whose barcode scans", () => {
    // A short SKU leaves the bars wide enough on the mini label; a longer one prints a QR instead.
    const svg = render("t1l", "LN1");
    expect(svg).toContain("Barcode for LN1");
    expect(svg).not.toContain('aria-label="Scan QR"');
  });

  it("switches to a QR code for a long SKU on a 45 x 15 label, and the QR scans to the SKU", () => {
    const sku = "VID-TX-RX-CVSDI2-ACC";
    expect(barcodeTooThin("t1l", sku)).toBe(true);
    expect(labelCodeType({ templateId: "t1l", requested: "barcode", settings: ALL_CODES, sku })).toBe("qr");
    const svg = qrSvgFrom(render("t1l", sku));
    expect(svg).not.toBeNull();
    expect(normalizeScan(decodeQrMatrix(matrixFromQrSvg(svg)).text)).toBe(sku);
  });

  it("never changes a QR or a label with no code", () => {
    expect(labelCodeType({ templateId: "t1l", requested: "qr", settings: ALL_CODES, sku: "X" })).toBe("qr");
    expect(labelCodeType({ templateId: "tp", requested: "barcode", settings: ALL_CODES, sku: "X" })).toBe("none");
    expect(
      labelCodeType({
        templateId: "t1l",
        requested: "barcode",
        settings: DEFAULT_SETTINGS,
        sku: "VID-TX-RX-CVSDI2-ACC",
      })
    ).toBe("none");
  });

  it(
    "every barcode the app draws, on every label, colour and SKU, has bars of at least 0.25 mm",
    { timeout: 60000 },
    () => {
      let barcodes = 0;
      let swapped = 0;
      for (const templateId of TEMPLATE_IDS) {
        for (const theme of THEMES) {
          for (const sku of [...SKUS, "TEST-0001"]) {
            const markup = render(templateId, sku, theme);
            const code = labelCodeType({ templateId, requested: "barcode", settings: ALL_CODES, sku });
            if (code === "barcode") {
              barcodes++;
              expect(labelBarcodeGeometry(templateId, sku).barMm, `${templateId} ${sku}`).toBeGreaterThanOrEqual(
                SCANNABLE_BAR_MM - 1e-9
              );
              expect(markup, `${templateId} ${theme} ${sku}`).not.toContain('aria-label="Scan QR"');
            } else if (code === "qr") {
              swapped++;
              expect(qrSvgFrom(markup), `${templateId} ${theme} ${sku}`).not.toBeNull();
            }
          }
        }
      }
      expect(barcodes).toBeGreaterThan(0);
      expect(swapped).toBeGreaterThan(0);
    }
  );

  it("the print check has no thin barcodes left to warn about, on a sheet or a 203 dpi roll", () => {
    for (const templateId of ["t1", "t1l", "t2", "t2l", "t3", "t4", "tc"]) {
      for (const sku of SKUS) {
        for (const paper of ["A4", "Roll"]) {
          const warnings = plan(sku, templateId, paper).warnings.filter((w) => w.includes("bars thinner"));
          expect(warnings, `${templateId} ${sku} ${paper}`).toEqual([]);
        }
      }
    }
  });
});

describe("the 32 x 10 mm micro label has no barcode layout, so a barcode request prints a QR code", () => {
  // StickerRender draws only a QR code on the micro label (t1). A short SKU's bars (0.26 mm for BT-01) are thick
  // enough to pass the too-thin check, so the label used to print with no code and no warning.
  it("resolves a barcode request to a QR code for short SKUs", () => {
    for (const sku of ["BT-01", "0007"]) {
      expect(labelCodeType({ templateId: "t1", requested: "barcode", settings: ALL_CODES, sku }), sku).toBe("qr");
    }
  });

  it("draws a QR that scans to the SKU on the micro label", () => {
    const markup = renderToStaticMarkup(
      React.createElement(StickerRender, {
        templateId: "t1",
        item: { sku: "BT-01", name: "Test item", category: "Audio" },
        theme: "light",
        codeType: "barcode",
        settings: ALL_CODES,
      })
    );
    const svg = qrSvgFrom(markup);
    expect(svg).not.toBeNull();
    expect(normalizeScan(decodeQrMatrix(matrixFromQrSvg(svg)).text)).toBe("BT-01");
  });
});

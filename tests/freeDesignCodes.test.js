// Free Design QR and barcode layers print real, scannable codes, never a stand-in value, and an empty or
// unencodable code stops the design from being queued.
import { describe, expect, it } from "vitest";
import { createBlankDesign, createLayer, inspectFreeDesignPreflight } from "../src/utils/freeDesignDoc.js";
import { renderDesignToSvgString } from "../src/utils/freeDesignSvg.js";
import { freeDesignBatchErrors, freeDesignQueueErrors } from "../src/utils/freeDesignPrintAdapter.js";
import { code128Pattern, freeBarcodeGeometry } from "../src/utils/freeDesignCodes.js";
import { printBitmap, scanBitmap, ROLL_DPI, SHEET_DPI } from "./helpers/printScan.js";

function designWith(layer) {
  const doc = createBlankDesign({ widthMm: 60, heightMm: 30 });
  return { ...doc, layers: [layer] };
}

/** The bars of a rendered barcode layer as [x0, x1] spans in mm, read back from the SVG path. */
function barSpans(svg) {
  const d = svg.match(/data-code128="[^"]*" d="([^"]*)"/)?.[1];
  if (!d) return [];
  return [...d.matchAll(/M([\d.]+),[\d.]+h([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[1]) + Number(m[2])]);
}

function printAndScanLayer(layer, dpi) {
  const svg = renderDesignToSvgString(designWith(layer), { includeCutContour: false });
  const spans = barSpans(svg);
  const bitmap = printBitmap({
    wMm: layer.widthMm,
    hMm: layer.heightMm * 0.6,
    isDark: (x) => spans.some(([a, b]) => x >= a && x < b),
    dpi,
    quietMm: 0,
  });
  return scanBitmap(bitmap, "CODE_128");
}

describe("Free Design barcode layer", () => {
  it.each([
    ["CAM-FX3-01", ROLL_DPI],
    ["LENS-0042", SHEET_DPI],
    ["0012345", ROLL_DPI],
  ])("prints %s as Code 128 that a scanner reads back", (value, dpi) => {
    const layer = createLayer("barcode", { payload: value, widthMm: 50, heightMm: 15 });
    expect(printAndScanLayer(layer, dpi)?.text).toBe(value);
  });

  it("keeps the 10-module quiet zone inside the layer box", () => {
    const layer = createLayer("barcode", { payload: "SKU-1", widthMm: 40, heightMm: 12 });
    const geo = freeBarcodeGeometry(layer);
    const svg = renderDesignToSvgString(designWith(layer), { includeCutContour: false });
    const spans = barSpans(svg);
    expect(spans[0][0]).toBeCloseTo(geo.quietMm, 3);
    expect(40 - spans.at(-1)[1]).toBeCloseTo(geo.quietMm, 3);
  });

  it("draws no bars and no stand-in value when the barcode is empty", () => {
    const layer = createLayer("barcode", { payload: "  ", widthMm: 40, heightMm: 12 });
    const svg = renderDesignToSvgString(designWith(layer), { includeCutContour: false });
    expect(svg).not.toContain("data-code128");
    expect(svg).not.toContain("CAM-FX3-01");
    expect(code128Pattern("")).toBeNull();
  });

  it("warns when the bars would print thinner than the scanner minimum", () => {
    const layer = createLayer("barcode", { payload: "A-VERY-LONG-SERIAL-0000000001", widthMm: 15, heightMm: 10 });
    const codes = inspectFreeDesignPreflight(designWith(layer)).map((w) => w.code);
    expect(codes).toContain("BARCODE_THIN");
  });
});

describe("Free Design codes that cannot print stop the queue", () => {
  it("reports an empty barcode and an empty QR code as errors", () => {
    const empties = [createLayer("barcode", { payload: "" }), createLayer("qr", { payload: "" })];
    for (const layer of empties) {
      const errors = freeDesignQueueErrors(designWith(layer));
      expect(errors.map((e) => e.code)).toEqual([layer.type === "qr" ? "EMPTY_QR" : "EMPTY_BARCODE"]);
    }
    const svg = renderDesignToSvgString(designWith(createLayer("qr", { payload: "" })), { includeCutContour: false });
    expect(svg).not.toContain("babinrentals.com");
  });

  it("does not block a design whose codes are filled", () => {
    const doc = designWith(createLayer("barcode", { payload: "CAM-01", widthMm: 50, heightMm: 15 }));
    expect(freeDesignQueueErrors(doc)).toEqual([]);
  });

  it("names the batch rows whose filled-in barcode would be blank", () => {
    const doc = designWith(createLayer("barcode", { payload: "{{sku}}", widthMm: 50, heightMm: 15 }));
    const rows = [
      { rowNumber: 2, row: { sku: "CAM-01" }, copies: 1 },
      { rowNumber: 3, row: { sku: "" }, copies: 1 },
      { rowNumber: 4, row: { sku: "LENS-7" }, copies: 1 },
    ];
    const blocked = freeDesignBatchErrors(doc, rows);
    expect(blocked.map((b) => b.rowNumber)).toEqual([3]);
    expect(blocked[0].errors[0].code).toBe("EMPTY_BARCODE");
  });
});

// CI ONLY: needs the real `qrcode` and `jsbarcode` packages (npm test / vitest on GitHub CI).
// The local test runner swaps both for stubs, so every test here fails locally by design.
//
// Checks that what the app draws really scans back to the bare SKU, using the independent
// decoders in src/utils/codeDecode.js:
// - QR: QRCode.create (error level M, as QrCodeSvg uses) -> module matrix -> decoder.
// - QR: the actual label markup (StickerRender in white, black and yellow) -> the QR <svg> -> decoder.
// - Code 128: JsBarcode's encoder (object form, writes `encodings`) -> bar string -> decoder.
// - Code 128: JsBarcode drawing into a minimal fake SVG element with BarcodeSvg's options -> rects -> decoder.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import QRCode from "qrcode";
import JsBarcode from "jsbarcode";
import { QrCodeSvg } from "../src/components/sticker/QrCodeSvg.jsx";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";
import { DEFAULT_SETTINGS, labelQrValue } from "../src/config/tokens.js";
import {
  decodeQrMatrix,
  matrixFromQrModel,
  matrixFromQrSvg,
  decodeCode128Binary,
  decodeCode128Svg,
} from "../src/utils/codeDecode.js";

const SKUS = [
  "CAM-FX3-01",
  "LNS-SIG-2470-01",
  "CAB-DTAP-USBC-02",
  "KIT_001",
  "A7S3-01",
  "BR0123",
  "GRP-10-10-SKM-KIT",
  "LGT-APUTURE-600D-PRO-01", // 23 characters
  "MON-ATOMOS-NINJA-V-PLUS1", // 24 characters
  "aud-rode-ntg5_03", // lower case and underscore force byte mode
  "123456789012",
];

const THEMES = ["light", "dark", "warning"];
// Sizes that carry a QR with default settings.
const QR_TEMPLATES = ["t2x", "t3", "t4"];

// The QR <svg> inside a rendered label (QrCodeSvg labels it "Scan QR").
function qrSvgFrom(markup) {
  const m = markup.match(/<svg[^>]*aria-label="Scan QR"[^>]*>[\s\S]*?<\/svg>/);
  if (!m) throw new Error("No QR svg in the markup");
  return m[0];
}

describe("QR codes scan back to the bare SKU (real qrcode package)", () => {
  it("QRCode.create with error level M decodes to each SKU", () => {
    for (const sku of SKUS) {
      const qr = QRCode.create(labelQrValue(sku), { errorCorrectionLevel: "M" });
      const out = decodeQrMatrix(matrixFromQrModel(qr));
      expect(out.text).toBe(sku);
      expect(out.ecLevel).toBe("M");
      expect(out.version).toBeLessThanOrEqual(4);
    }
  });

  it("decodes every version 1-10 at every error level", () => {
    for (const ecl of ["L", "M", "Q", "H"]) {
      for (let version = 1; version <= 10; version++) {
        const text = `SKU-${ecl}-${version}-`.padEnd(version * 3 + 6, "X");
        const qr = QRCode.create(text, { errorCorrectionLevel: ecl, version });
        expect(decodeQrMatrix(matrixFromQrModel(qr)).text).toBe(text);
      }
    }
  });

  it("decodes all eight masks", () => {
    for (let maskPattern = 0; maskPattern < 8; maskPattern++) {
      const qr = QRCode.create("CAM-FX3-01", { errorCorrectionLevel: "M", maskPattern });
      const out = decodeQrMatrix(matrixFromQrModel(qr));
      expect([out.text, out.mask]).toEqual(["CAM-FX3-01", maskPattern]);
    }
  });

  it("QrCodeSvg markup decodes to the SKU (with and without a margin)", () => {
    for (const sku of SKUS) {
      for (const margin of [0, 4]) {
        const markup = renderToStaticMarkup(
          React.createElement(QrCodeSvg, { value: sku, size: 60, margin, boxBg: "#FFFFFF" })
        );
        expect(decodeQrMatrix(matrixFromQrSvg(qrSvgFrom(markup))).text).toBe(sku);
      }
    }
  });

  it("the QR on rendered white, black and yellow labels decodes to the SKU", () => {
    for (const theme of THEMES) {
      for (const templateId of QR_TEMPLATES) {
        for (const sku of ["CAM-FX3-01", "LNS-SIG-2470-01", "MON-ATOMOS-NINJA-V-PLUS1"]) {
          const markup = renderToStaticMarkup(
            React.createElement(StickerRender, {
              templateId,
              item: { sku, name: "Test item", category: "Camera" },
              theme,
              codeType: "qr",
              settings: DEFAULT_SETTINGS,
            })
          );
          const svg = qrSvgFrom(markup);
          // Dark modules are always drawn in black on the white code panel.
          expect(svg).toContain('fill="#000000"');
          expect(decodeQrMatrix(matrixFromQrSvg(svg)).text).toBe(sku);
        }
      }
    }
  });
});

// A minimal stand-in for an SVG DOM node, enough for JsBarcode's SVG renderer, serialised to markup.
function fakeSvgDocument() {
  const make = (tag) => {
    const node = {
      nodeName: tag,
      tagName: tag,
      attributes: {},
      childNodes: [],
      style: {},
      get firstChild() {
        return node.childNodes[0] || null;
      },
      setAttribute(k, v) {
        node.attributes[k] = String(v);
      },
      getAttribute(k) {
        return k in node.attributes ? node.attributes[k] : null;
      },
      hasAttribute(k) {
        return k in node.attributes;
      },
      appendChild(child) {
        node.childNodes.push(child);
        return child;
      },
      removeChild(child) {
        node.childNodes = node.childNodes.filter((c) => c !== child);
        return child;
      },
    };
    return node;
  };
  const doc = {
    createElementNS: (_ns, tag) => make(tag),
    createElement: (tag) => make(tag),
    createTextNode: (text) => ({ nodeName: "#text", text }),
  };
  const serialize = (n) =>
    n.nodeName === "#text"
      ? n.text
      : `<${n.nodeName}${Object.entries(n.attributes)
          .map(([k, v]) => ` ${k}="${v}"`)
          .join("")}>${n.childNodes.map(serialize).join("")}</${n.nodeName}>`;
  return { doc, svg: make("svg"), serialize };
}

// BarcodeSvg cleans the value the same way before drawing.
const cleanForBarcode = (value) =>
  String(value)
    .trim()
    .replace(/[^\x20-\x7E]/g, "");

describe("Code 128 barcodes scan back to the bare SKU (real jsbarcode package)", () => {
  it("JsBarcode's encoding decodes to each SKU", () => {
    for (const sku of SKUS) {
      const target = {};
      JsBarcode(target, cleanForBarcode(sku), {
        format: "CODE128",
        margin: 0,
        displayValue: false,
      });
      expect(Array.isArray(target.encodings)).toBe(true);
      const binary = target.encodings.map((e) => e.data).join("");
      expect(decodeCode128Binary(binary).text).toBe(sku);
    }
  });

  it("JsBarcode's SVG bars, drawn with BarcodeSvg's options, decode to each SKU", () => {
    for (const sku of SKUS) {
      for (const width of [1, 1.2]) {
        const { doc, svg, serialize } = fakeSvgDocument();
        JsBarcode(svg, cleanForBarcode(sku), {
          format: "CODE128",
          width,
          height: 24,
          displayValue: false,
          margin: 0,
          background: "transparent",
          lineColor: "#000000",
          xmlDocument: doc,
        });
        const markup = serialize(svg);
        expect(markup).toContain("<rect");
        expect(decodeCode128Svg(markup).text).toBe(sku);
      }
    }
  });
});

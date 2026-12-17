// The 100 x 45 mm case label's footer fits its text column (DS-05). The cut-short check also finds text that runs past
// the frame it is drawn in, or into a QR code or logo beside it, not only text that overflows its own box.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";
import { DEFAULT_SETTINGS } from "../src/config/tokens.js";
import { emWidth } from "../src/config/fonts.js";
import { markShortenedText, SHORTENED_ATTR } from "../src/utils/textFit.js";

const SCALE = 3.78;
const ITEM = { sku: "CAM-FX3-01", name: "Sony FX3 Full-Frame Cinema", category: "Camera", serial_number: "SN12345" };

// Width in px of the column the footer lines sit in: the frame less its border and padding, the logo, the QR code and the
// gaps between them.
function footerColumnPx(markup) {
  const frameW = Number(/^<div style="width:([\d.]+)px/.exec(markup)[1]);
  const pad = Number(/padding:([\d.]+)px/.exec(markup)[1]);
  const gap = Number(/gap:([\d.]+)px/.exec(markup)[1]);
  const logoW = Number(/data-label-layer="logo" style="width:([\d.]+)px/.exec(markup)[1]);
  const qrW = Number(
    /style="width:([\d.]+)px;height:[\d.]+px;[^"]*"><svg viewBox="0 0 \d+ \d+" style="width:100%/.exec(markup)[1]
  );
  return frameW - 2 - 2 * pad - logoW - qrW - 2 * gap;
}

// The font size in px of the footer line that prints `text`.
function fontPx(markup, text) {
  const match = new RegExp(`font-size:([\\d.]+)px[^>]*>${text}<`).exec(markup);
  return match ? Number(match[1]) : null;
}

describe("the 100 x 45 mm case footer fits its text column (DS-05)", () => {
  const property =
    DEFAULT_SETTINGS.propertyText || `PROPERTY OF ${(DEFAULT_SETTINGS.brand || "Babin Rentals").toUpperCase()}`;
  for (const theme of ["light", "dark", "warning"]) {
    it(`fits the property and "if found" lines on the default t4 on ${theme}`, () => {
      const markup = renderToStaticMarkup(
        React.createElement(StickerRender, {
          templateId: "t4",
          item: ITEM,
          theme,
          codeType: "qr",
          scale: SCALE,
          settings: DEFAULT_SETTINGS,
        })
      );
      const column = footerColumnPx(markup);
      for (const line of [property, "IF FOUND, PLEASE CALL"]) {
        const size = fontPx(markup, line);
        expect(size, line).not.toBeNull();
        expect(emWidth(line) * size, `${line} on ${theme}`).toBeLessThanOrEqual(column + 0.5);
      }
    });
  }
});

// A drawn label as the cut-short check sees it: lines inside a frame that clips them, next to graphics such as a QR code.
// Each character of text is 6 px wide.
const CHAR_PX = 6;
const box = (left, top, right, bottom) => ({ left, top, right, bottom });

function textLine(text, rect) {
  const node = { nodeType: 3, nodeValue: text };
  const ownerDocument = {
    createRange() {
      let measured = null;
      return {
        selectNodeContents(target) {
          measured = target;
        },
        getBoundingClientRect() {
          return {
            left: rect.left,
            top: rect.top,
            right: rect.left + measured.nodeValue.length * CHAR_PX,
            bottom: rect.bottom,
          };
        },
      };
    },
  };
  return {
    textContent: text,
    children: [],
    childNodes: [node],
    style: { overflow: "hidden", whiteSpace: "pre", textOverflow: "clip" },
    scrollWidth: rect.right - rect.left,
    clientWidth: rect.right - rect.left,
    scrollHeight: rect.bottom - rect.top,
    clientHeight: rect.bottom - rect.top,
    attributes: {},
    ownerDocument,
    getBoundingClientRect: () => rect,
    setAttribute(key, value) {
      this.attributes[key] = value;
    },
    removeAttribute(key) {
      delete this.attributes[key];
    },
  };
}

function drawnLabel({ frame, lines, graphics = [] }) {
  const root = {
    querySelectorAll(selector) {
      if (selector === `[${SHORTENED_ATTR}]`) return lines.filter((el) => el.attributes[SHORTENED_ATTR]);
      if (selector.includes("overflow: hidden")) return lines;
      return [];
    },
  };
  const clip = {
    style: { overflow: "hidden" },
    parentElement: root,
    getBoundingClientRect: () => frame,
    querySelectorAll: (selector) => (selector === "svg, img" ? graphics : []),
  };
  for (const el of lines) el.parentElement = clip;
  return root;
}

describe("the cut-short check sees text past its frame or into a graphic beside it (DS-05)", () => {
  it("cuts a line that runs past its frame, though its own box does not overflow", () => {
    const line = textLine("Sony FX3 Full-Frame Cinema", box(60, 10, 120, 20));
    const root = drawnLabel({ frame: box(0, 0, 100, 45), lines: [line] });
    expect(markShortenedText(root)).toEqual([{ full: "Sony FX3 Full-Frame Cinema", printed: "Sony F" }]);
    expect(line.attributes[SHORTENED_ATTR]).toBe("true");
  });

  it("cuts a line that runs into the QR code beside it, and prints the text clear of the code", () => {
    const line = textLine("CAMERA CAMERA", box(20, 10, 98, 20));
    const qr = { getBoundingClientRect: () => box(70, 0, 100, 45) };
    const root = drawnLabel({ frame: box(0, 0, 100, 45), lines: [line], graphics: [qr] });
    expect(markShortenedText(root)).toEqual([{ full: "CAMERA CAMERA", printed: "CAMERA C" }]);
  });

  it("leaves a line clear of its frame and of the code beside it", () => {
    const line = textLine("CAM-FX3-01", box(10, 10, 70, 20));
    const qr = { getBoundingClientRect: () => box(75, 0, 100, 45) };
    const root = drawnLabel({ frame: box(0, 0, 100, 45), lines: [line], graphics: [qr] });
    expect(markShortenedText(root)).toEqual([]);
  });
});

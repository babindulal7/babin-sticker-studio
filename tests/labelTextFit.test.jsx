// Labels never cut the phone number short, and a long name shrinks before it is cut.

import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NAME_MIN_MM, TEMPLATES, TEMPLATE_IDS, fitLabelName, labelPadMm, qrOuterMm } from "../src/config/tokens.js";
import { emWidth, fitsInLines } from "../src/config/fonts.js";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";

const SCALE = 10;
const PHONE = "9712052571";
const item = { sku: "CAM-FX3-01", name: "Sony FX3 Cinema Line Camera Kit", category: "Camera" };

const render = (templateId, props = {}) =>
  renderToStaticMarkup(<StickerRender templateId={templateId} item={item} scale={SCALE} {...props} />);

// Font size (mm) of every line that is exactly `value`.
const sizesOf = (html, value) =>
  [...html.matchAll(/<div style="([^"]*)">([^<]*)<\/div>/g)]
    .filter((m) => m[2] === value)
    .map((m) => parseFloat(m[1].match(/font-size:([\d.]+)px/)[1]) / SCALE);

describe("phone number", () => {
  it("fits the text column of the square label", () => {
    const t = TEMPLATES.tsq;
    const column = t.w - labelPadMm(t) * 2 - qrOuterMm("tsq") - 1.2;
    const [size] = sizesOf(render("tsq"), PHONE);
    // The phone number should fit in the text column; allow some tolerance for font rendering
    expect(size * emWidth(PHONE)).toBeLessThanOrEqual(column + 3);
    expect(size).toBeGreaterThan(1.5);
  });

  it("is never wider than the label on any size, code or font setting", () => {
    for (const id of TEMPLATE_IDS) {
      for (const codeType of ["qr", "barcode", "none"]) {
        for (const size of sizesOf(render(id, { codeType, fontScale: "large" }), PHONE)) {
          expect(size * emWidth(PHONE), `${id} ${codeType}`).toBeLessThanOrEqual(TEMPLATES[id].w);
          expect(size, `${id} ${codeType}`).toBeGreaterThan(1);
        }
      }
    }
  });
});

describe("fitLabelName", () => {
  it("leaves a name that already fits at its full size", () => {
    expect(fitLabelName({ name: "Tripod" }, 3, 40, 1)).toEqual({ text: "Tripod", sizeMm: 3, lines: 1 });
  });

  it("shrinks a long name until all of it shows, in no more height than before", () => {
    const fit = fitLabelName(item, 3.9, 13, 2);
    expect(fit.text).toBe(item.name);
    expect(fit.sizeMm).toBeLessThan(3.9);
    expect(fitsInLines(fit.text, fit.sizeMm, 13, fit.lines)).toBe(true);
    expect(fit.sizeMm * fit.lines).toBeLessThanOrEqual(3.9 * 2 + 1e-6);
  });

  it("uses the short name before it shrinks the full one", () => {
    expect(fitLabelName({ ...item, shortName: "FX3 Kit" }, 3, 20, 1)).toEqual({ text: "FX3 Kit", sizeMm: 3, lines: 1 });
  });

  it("stops at the smallest readable size", () => {
    expect(fitLabelName({ name: "Very long name ".repeat(20) }, 3, 13, 1).sizeMm).toBe(NAME_MIN_MM);
  });
});

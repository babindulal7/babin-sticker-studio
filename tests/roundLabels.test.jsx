// Round and oval labels: the code square sits inside the curve, and the shapes render as round.

import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TEMPLATES, TEMPLATE_IDS, SIZE_GROUPS, isRoundTemplate, roundCodeMm, qrOuterMm } from "../src/config/tokens.js";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";

const item = { sku: "CAM-FX3-01", name: "Sony FX3 Cinema Line Camera Kit", category: "Camera" };

// Where StickerRender puts the code square in the new curved layout.
function codeRect(t) {
  const side = roundCodeMm(t);
  const left = t.shape === "circle" ? t.w * 0.3 : t.w * 0.62;
  const top = t.shape === "circle" ? t.h * 0.17 : (t.h - side) / 2;
  return { left, top, side };
}

// Every corner of the code square lies inside the label's curve.
function cornersInside(t) {
  const { left, top, side } = codeRect(t);
  const cx = t.w / 2;
  const cy = t.h / 2;
  const corners = [
    [left, top],
    [left + side, top],
    [left, top + side],
    [left + side, top + side],
  ];
  return corners.every(([x, y]) => {
    const dx = (x - cx) / (t.w / 2);
    const dy = (y - cy) / (t.h / 2);
    return dx * dx + dy * dy < 1;
  });
}

describe("round and oval templates", () => {
  it("are listed with the other sizes, and in the size groups", () => {
    for (const id of ["tcr", "tov", "tsq"]) {
      expect(TEMPLATE_IDS).toContain(id);
      expect(TEMPLATES[id]).toBeTruthy();
    }
    expect(SIZE_GROUPS.map((g) => g.templateId)).toEqual(expect.arrayContaining(["tcr", "tov", "tsq"]));
  });

  it("marks circles and ovals as round, and a square as an ordinary rectangle", () => {
    expect(isRoundTemplate(TEMPLATES.tcr)).toBe(true);
    expect(isRoundTemplate(TEMPLATES.tov)).toBe(true);
    expect(isRoundTemplate(TEMPLATES.tsq)).toBe(false);
    expect(TEMPLATES.tsq.w).toBe(TEMPLATES.tsq.h);
  });

  it("gives a code square that stays inside the curve for the circle and the oval", () => {
    expect(cornersInside(TEMPLATES.tcr)).toBe(true);
    expect(cornersInside(TEMPLATES.tov)).toBe(true);
  });

  it("sizes the QR of a round label from its code square", () => {
    expect(qrOuterMm("tcr")).toBeCloseTo(roundCodeMm(TEMPLATES.tcr));
    expect(qrOuterMm("tov")).toBeCloseTo(roundCodeMm(TEMPLATES.tov));
  });
});

describe("StickerRender for round labels", () => {
  it("draws a circle with a fully round outline and the SKU", () => {
    const html = renderToStaticMarkup(<StickerRender templateId="tcr" item={item} />);
    expect(html).toContain("border-radius:50%");
    expect(html.replace(/\r?\n/g, "")).toContain("CAM-FX3-01");
    expect(html).toContain("<svg");
  });

  it("draws an oval with the name beside the code", () => {
    const html = renderToStaticMarkup(<StickerRender templateId="tov" item={item} />);
    expect(html).toContain("border-radius:50%");
    expect(html).toContain("Sony FX3");
  });

  it("leaves a square as a rounded rectangle, not a circle", () => {
    const html = renderToStaticMarkup(<StickerRender templateId="tsq" item={item} />);
    expect(html).not.toContain("border-radius:50%");
  });

  it("omits the code when codes are turned off", () => {
    const html = renderToStaticMarkup(
      <StickerRender templateId="tcr" item={item} codeType="none" settings={{ defaultCodeType: "none" }} />
    );
    expect(html.replace(/\r?\n/g, "")).toContain("CAM-FX3-01");
    // The category icon is an SVG too, so check for the code markers themselves.
    expect(html).not.toContain('aria-label="Scan QR"');
    expect(html).not.toContain('role="img"');
    expect(html).not.toContain('shape-rendering="crispEdges"');
  });
});

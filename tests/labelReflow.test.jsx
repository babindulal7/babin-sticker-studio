import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TEMPLATE_IDS } from "../src/config/tokens.js";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";
import { DEFAULT_QR_DESIGN_CONFIG } from "../src/utils/qrIdentity.js";

const item = { sku: "CAM-FX3-01", name: "Sony FX3 Cinema Line Camera Kit", category: "Camera" };
const render = (props) => renderToStaticMarkup(<StickerRender item={item} scale={1} {...props} />);
// The font size (px at scale 1, so mm) of a labelled layer.
const layerSize = (html, layer) => {
  const tag = html.match(new RegExp(`<div[^>]*data-label-layer="${layer}"[^>]*>`))?.[0] ?? "";
  return Number(tag.match(/font-size:([\d.]+)px/)?.[1]);
};
const styleOf = (html, layer) => html.match(new RegExp(`<div[^>]*data-label-layer="${layer}"[^>]*>`))?.[0] ?? "";

describe("labels reflow when an element is removed", () => {
  for (const templateId of TEMPLATE_IDS) {
    it(`${templateId} draws no logo when the logo is hidden`, () => {
      const html = render({ templateId, logoPlacement: "hidden" });
      expect(html).not.toContain("<img");
      expect(html.replace(/\r?\n/g, "")).toContain(item.sku);
    });
  }

  for (const templateId of ["t2x", "t2l", "t2m", "t3", "tov"]) {
    it(`${templateId} sets the SKU larger once the logo and code are gone`, () => {
      const full = layerSize(render({ templateId }), "sku");
      const bare = layerSize(render({ templateId, logoPlacement: "hidden", codeType: "none" }), "sku");
      expect(full).toBeGreaterThan(0);
      expect(bare).toBeGreaterThan(full);
    });
  }

  it("the round label centres its code when the logo is hidden", () => {
    const left = (html) => Number(styleOf(html, "qr").match(/left:([\d.]+)px/)?.[1]);
    const withLogo = left(render({ templateId: "tcr" }));
    const without = left(render({ templateId: "tcr", logoPlacement: "hidden" }));
    // 30 mm circle, 16.8 mm code: centred is 6.6 mm from the left.
    expect(withLogo).toBeCloseTo(9, 1);
    expect(without).toBeCloseTo(6.6, 1);
  });

  it("the round and square labels enlarge the logo when there is no code", () => {
    const logoWidth = (html) => Number(styleOf(html, "logo").match(/width:([\d.]+)px/)?.[1]);
    for (const templateId of ["tcr", "tsq"]) {
      expect(logoWidth(render({ templateId, codeType: "none" }))).toBeGreaterThan(logoWidth(render({ templateId })));
    }
  });

  it("the name and SKU toggles apply on the standard side-logo layout", () => {
    const off = (key) => render({ templateId: "t3", qrConfig: { ...DEFAULT_QR_DESIGN_CONFIG, [key]: false } });
    expect(off("showName")).not.toContain('data-label-layer="name"');
    expect(off("showSku")).not.toContain('data-label-layer="sku"');
    expect(off("showBrand")).not.toContain("<img");
  });

  it("the Top bar logo position uses the header layout", () => {
    const side = render({ templateId: "t3" });
    const header = render({ templateId: "t3", logoPlacement: "header" });
    expect(header).not.toEqual(side);
    expect(header).toContain("<img");
  });
});

describe("label text is not cut where it can fit", () => {
  it("the micro tag keeps a SKU that fits on one line", () => {
    const html = render({ templateId: "t1" });
    expect(html).toContain(item.sku);
  });

  it("the flight case owner lines share one size that fits the column", () => {
    const html = render({ templateId: "t4" });
    const size = (label) => Number(html.match(new RegExp(`font-size:([\\d.]+)px[^>]*>${label}`))?.[1]);
    const owner = size("PROPERTY OF BABIN RENTALS");
    expect(owner).toBeGreaterThan(1.2);
    expect(size("IF FOUND, PLEASE CALL")).toBe(owner);
    // At the old fixed 3.24 mm the owner line was wider than its column and printed as "PROPERTY OF BABI…".
    expect(owner).toBeLessThan(3);
  });
});

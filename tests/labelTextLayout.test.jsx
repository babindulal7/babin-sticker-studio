// The print plan's name and SKU for a label agree with the label the renderer draws, for every size and option, so the
// warnings the plan gives describe what is printed. The special layouts (micro, prep, cable, hidden-property, compact
// and side-logo rectangles) are not mirrored: the plan returns null for them.

import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DEFAULT_SETTINGS, TEMPLATE_IDS } from "../src/config/tokens.js";
import { labelTextLayout } from "../src/utils/labelTextLayout.js";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";

const SCALE = 10;
const NAME = "CHIOPT XTREME 75–250mm T3.2 Cine Zoom";
const SHORT = "CHIOPT 75–250 T3.2";
const LONG_ITEM = { id: "lens-consistency", sku: "LEN-CH75250-01", name: NAME, shortName: SHORT, category: "Lens" };
const SPECIAL = ["t1", "t1l", "t2", "t2x", "t2l", "t2m", "t3", "tc", "tp", "tq"];

const OPTIONS = [
  { label: "defaults", codeType: "qr", fontScale: "standard", logoPlacement: "left" },
  { label: "large text", codeType: "qr", fontScale: "large", logoPlacement: "left" },
  { label: "no code", codeType: "none", fontScale: "standard", logoPlacement: "left" },
  { label: "barcode", codeType: "barcode", fontScale: "standard", logoPlacement: "left" },
  { label: "logo hidden", codeType: "qr", fontScale: "standard", logoPlacement: "hidden" },
  { label: "top bar", codeType: "qr", fontScale: "standard", logoPlacement: "header" },
  { label: "top bar, no code", codeType: "none", fontScale: "standard", logoPlacement: "header" },
];

// Each text block of the drawn label: its text, its font size (mm), and whether it is the SKU line.
function textBlocks(html) {
  return [...html.matchAll(/<div([^>]*)>([^<]*)<\/div>/g)].map((m) => {
    const style = (m[1].match(/style="([^"]*)"/) || [])[1] || "";
    const size = style.match(/font-size:([\d.]+)px/);
    return { text: m[2], sizeMm: size ? parseFloat(size[1]) / SCALE : null, sku: /line-height:1\.05/.test(style) };
  });
}

describe("labelTextLayout matches the drawn label", () => {
  for (const id of TEMPLATE_IDS) {
    for (const option of OPTIONS) {
      it(`${id}, ${option.label}`, () => {
        const layout = labelTextLayout(id, {
          item: LONG_ITEM,
          codeType: option.codeType,
          logoPlacement: option.logoPlacement,
          fontScale: option.fontScale,
          settings: DEFAULT_SETTINGS,
        });
        if (layout === null) {
          expect(SPECIAL).toContain(id);
          return;
        }
        const html = renderToStaticMarkup(
          <StickerRender
            templateId={id}
            item={LONG_ITEM}
            scale={SCALE}
            codeType={option.codeType}
            logoPlacement={option.logoPlacement}
            fontScale={option.fontScale}
            settings={DEFAULT_SETTINGS}
          />
        );
        const blocks = textBlocks(html);
        if (layout.name) {
          const drawn = blocks.find((b) => !b.sku && b.text === layout.name.text);
          expect(drawn, `${id} draws the name "${layout.name.text}"`).toBeTruthy();
          expect(drawn.sizeMm).toBeCloseTo(layout.name.sizeMm, 2);
        }
        const sku = blocks.find((b) => b.sku);
        expect(sku, `${id} draws the SKU`).toBeTruthy();
        expect(sku.sizeMm).toBeCloseTo(layout.sku.sizeMm, 2);
      });
    }
  }
});

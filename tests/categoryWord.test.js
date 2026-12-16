// The category word beside a label's badge shrinks to the room the logo and badge leave. Below CATEGORY_WORD_MIN_MM
// (1.8 mm) it is left out rather than drawn small or cut off by the label edge. The logo keeps the height it had.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";
import { DEFAULT_SETTINGS, TEMPLATE_IDS, labelPadMm, layoutTemplate } from "../src/config/tokens.js";

// StickerRender's default scale, and its px conversion: px = mm * scale.
const SCALE = 3.78;
const CATEGORY_WORD_MIN_MM = 1.8;
const CATEGORY_WORD_MIN_PX = CATEGORY_WORD_MIN_MM * SCALE;
const CATEGORIES = ["Camera", "Lens", "Lighting"];
// The 62 x 29 mm label's footer is 1.797 mm, the one size the app already prints under the minimum. Its word keeps
// that size rather than being dropped, so its floor is the footer size.
const FOOTER_FLOOR_PX = { t2m: 1.797 * SCALE };
const ITEM = { sku: "CAM-FX3-01", name: "Test item" };
// A manual label's badge is the category word itself, so a value this long cannot fit at any readable size.
const LONG_CATEGORY =
  "EXTRA LONG EQUIPMENT CATEGORY NAME THAT CANNOT FIT BESIDE THE LOGO AT ANY READABLE SIZE ON THIS LABEL";

function render(props) {
  return renderToStaticMarkup(
    React.createElement(StickerRender, { scale: SCALE, settings: DEFAULT_SETTINGS, ...props })
  );
}

// The inline style of the div whose whole text is `word`, or null when the word is not drawn.
function wordStyle(markup, word) {
  for (const m of markup.matchAll(/<div style="([^"]*)">([^<]*)<\/div>/g)) {
    if (m[2] === word) return m[1];
  }
  return null;
}

function fontSizePx(style) {
  return Number(style.match(/font-size:([\d.]+)px/)[1]);
}

// A pixel value from an element's inline style, e.g. the logo's height.
function stylePx(tag, prop) {
  const style = tag.match(/ style="([^"]*)"/)?.[1] ?? "";
  const decl = style.split(";").find((d) => d.startsWith(`${prop}:`));
  return decl ? Number(decl.slice(prop.length + 1).replace("px", "")) : NaN;
}

// The logo frame and the room round the logo, as StickerRender's logoInsetFor.
const LOGO_FRAME_MM = 0.3;
const logoInsetMm = (heightMm) => (LOGO_FRAME_MM + Math.min(2.2, Math.max(0.5, heightMm * 0.1))) * 2;

// The logo height the old code drew, logoMm * fitH, for a barcode label with its logo in the top row. Written out
// here so the test reads the logo from the render, not from the new helper.
const SLACK_MM = 1;
function oldTopLogoMm(t) {
  const logoMm = t.h * 0.21;
  if (t.h < 25) return logoMm;
  const flightCase = t.h >= 45;
  const inner = t.h - labelPadMm(t) * 2;
  const badgeMm = flightCase ? 5 : Math.min(t.h * 0.22, 4.4);
  const barcodeMm = flightCase ? 0 : t.h * 0.16;
  const footLines = flightCase ? 3 : 1;
  const scalable =
    Math.max(logoMm, badgeMm) +
    Math.max(2.2, t.h * 0.098) * 1.12 +
    t.h * 0.17 * 1.05 +
    barcodeMm +
    footLines * Math.max(2.1, t.h * 0.072) * 1.12;
  const gaps = (flightCase ? 3 : 4) * Math.min(1.5, t.h * 0.028);
  const rule = flightCase ? 1.2 : t.h >= 29 ? 0.8 : 0;
  const fitH = Math.min(1, (inner - gaps - rule - SLACK_MM - (flightCase ? 0 : 0.6)) / scalable);
  return logoMm * fitH;
}

describe("category word beside the badge and logo", () => {
  it("is drawn at least 1.8 mm, or left out, on every template, code and category", () => {
    let drawn = 0;
    for (const templateId of TEMPLATE_IDS) {
      for (const codeType of ["qr", "barcode", "none"]) {
        for (const category of CATEGORIES) {
          const markup = render({ templateId, codeType, item: { ...ITEM, category } });
          const style = wordStyle(markup, category.toUpperCase());
          if (style === null) continue;
          drawn++;
          expect(fontSizePx(style), `${templateId} ${codeType} ${category}`).toBeGreaterThanOrEqual(
            Math.min(CATEGORY_WORD_MIN_PX, FOOTER_FLOOR_PX[templateId] ?? Infinity) - 1e-9
          );
        }
      }
    }
    // Several combinations draw the word. Without this the loop could pass by drawing nothing at all.
    expect(drawn).toBeGreaterThan(0);
  });

  it("leaves a long category value out of the 62 x 29 mm label instead of drawing it below 1.8 mm", () => {
    for (const codeType of ["qr", "barcode", "none"]) {
      const markup = render({ templateId: "t2m", codeType, item: { ...ITEM, manual: true, badge: LONG_CATEGORY } });
      expect(markup, codeType).not.toContain(LONG_CATEGORY);
    }
  });

  it("keeps a short word on the 62 x 29 mm barcode label at its footer size, as the old code drew it", () => {
    // The footer on this label is 1.797 mm, just under the minimum. The word stays at that size, not dropped.
    const style = wordStyle(
      render({ templateId: "t2m", codeType: "barcode", item: { ...ITEM, category: "Camera" } }),
      "CAMERA"
    );
    expect(style).not.toBeNull();
    expect(fontSizePx(style) / SCALE).toBeCloseTo(1.797, 2);
  });

  it("on the 70 x 30 mm label, keeps a short value at 1.8 mm or more and leaves out the same long value", () => {
    const base = { templateId: "t3", codeType: "barcode", item: { ...ITEM, manual: true } };
    const short = wordStyle(render({ ...base, item: { ...base.item, badge: "LENS" } }), "LENS");
    expect(short).not.toBeNull();
    expect(fontSizePx(short)).toBeGreaterThanOrEqual(CATEGORY_WORD_MIN_PX - 1e-9);
    const long = render({ ...base, item: { ...base.item, badge: LONG_CATEGORY } });
    expect(wordStyle(long, LONG_CATEGORY)).toBeNull();
  });

  it("keeps the logo at the height the old code drew, logoMm * fitH, whether or not the word is drawn", () => {
    for (const templateId of ["t2m", "t3", "t4"]) {
      const t = layoutTemplate(templateId);
      const logoMm = oldTopLogoMm(t);
      const expected = (logoMm - logoInsetMm(logoMm)) * SCALE;
      for (const item of [
        { ...ITEM, category: "Camera" },
        { ...ITEM, manual: true, badge: LONG_CATEGORY },
      ]) {
        const markup = render({ templateId, codeType: "barcode", item });
        const img = markup.match(/<img[^>]*alt="Babin Rentals"[^>]*>/)?.[0];
        expect(img, templateId).toBeTruthy();
        expect(stylePx(img, "height"), `${templateId} ${item.category ?? item.badge}`).toBeCloseTo(expected, 6);
      }
    }
  });
});

// A custom logo's room comes from its header, so a wide logo leaves no room for the word and a square one does.
function pngLogo(width, height) {
  const bytes = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return `data:image/png;base64,${bytes.toString("base64")}`;
}

describe("category word beside a custom logo", () => {
  const base = { templateId: "t3", codeType: "barcode", item: { ...ITEM, category: "Camera" } };

  it("is left out when a 20 to 1 custom logo takes the whole top row", () => {
    const markup = render({ ...base, settings: { ...DEFAULT_SETTINGS, customLogo: pngLogo(2000, 100) } });
    expect(wordStyle(markup, "CAMERA")).toBeNull();
  });

  it("is kept, at a readable size, beside a square custom logo", () => {
    const markup = render({ ...base, settings: { ...DEFAULT_SETTINGS, customLogo: pngLogo(400, 400) } });
    const style = wordStyle(markup, "CAMERA");
    expect(style).not.toBeNull();
    expect(fontSizePx(style)).toBeGreaterThanOrEqual(CATEGORY_WORD_MIN_PX - 1e-9);
  });
});

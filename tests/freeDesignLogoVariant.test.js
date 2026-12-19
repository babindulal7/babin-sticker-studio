// Free Design logo variants. A logo layer set to the Brand Kit "dark" option is meant for light paper, so the
// built-in logo's BABIN wordmark must draw dark while its white symbol on the red tile keeps its colour.
// Before the fix the renderer ignored the variant and drew the white logo on white paper.
import { describe, expect, it } from "vitest";
import { BRAND_KIT, createBlankDesign, createLayer } from "../src/utils/freeDesignDoc.js";
import { renderDesignToSvgString } from "../src/utils/freeDesignSvg.js";

function xmlUnescape(text) {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

// The markup of the logo image that a rendered sticker draws.
function drawnLogoMarkup(svg) {
  const href = /<image href="([^"]+)"/.exec(svg)?.[1];
  if (!href) throw new Error("the sticker draws no logo image");
  const uri = xmlUnescape(href);
  return decodeURIComponent(uri.slice(uri.indexOf(",") + 1));
}

// The colour of the first element a pattern matches, as [r, g, b] channels. Tests ask "dark or light" with it,
// so they never pin one exact colour.
function inkChannels(markup, pattern, what) {
  const hex = pattern.exec(markup)?.[1];
  if (!hex) throw new Error(`the logo draws no ${what}`);
  return [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
}

const wordmarkInk = (markup) => inkChannels(markup, /<text[^>]*fill="#([0-9a-f]{6})"[^>]*>BABIN</i, "BABIN wordmark");
const symbolInk = (markup) => inkChannels(markup, /<circle[^>]*stroke="#([0-9a-f]{6})"/i, "white symbol");

function stickerWithLogo(variant) {
  return createBlankDesign({ layers: [createLayer("logo", { id: "logo", variant, widthMm: 18, heightMm: 7 })] });
}

describe("Free Design logo variants", () => {
  it("the Brand Kit dark option draws a dark wordmark and keeps the white symbol on the red tile", () => {
    const darkVariant = BRAND_KIT.logoVariants.find((option) => option.id === "dark").variant;
    const markup = drawnLogoMarkup(renderDesignToSvgString(stickerWithLogo(darkVariant)));
    expect(Math.max(...wordmarkInk(markup))).toBeLessThan(128);
    expect(Math.min(...symbolInk(markup))).toBeGreaterThan(127);
    expect(markup).toMatch(/<rect[^>]*fill="#D71920"/);
  });

  it("the white option and an unset variant still draw a light wordmark, identically", () => {
    const white = drawnLogoMarkup(renderDesignToSvgString(stickerWithLogo("white")));
    const unset = drawnLogoMarkup(renderDesignToSvgString(stickerWithLogo("default")));
    expect(Math.min(...wordmarkInk(white))).toBeGreaterThan(127);
    expect(white).toBe(unset);
  });

  it("a customer logo is drawn exactly as supplied, whatever the variant", () => {
    const custom = `data:image/svg+xml;utf8,${encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#00FF00"/></svg>'
    )}`;
    const markup = drawnLogoMarkup(renderDesignToSvgString(stickerWithLogo("dark"), { logoUri: custom }));
    expect(markup).toBe(decodeURIComponent(custom.slice(custom.indexOf(",") + 1)));
  });

  it("a dark logo on a compact label keeps the text fallback instead of the image", () => {
    const doc = createBlankDesign({
      layers: [createLayer("logo", { id: "logo", variant: "dark", widthMm: 10, heightMm: 4 })],
    });
    const svg = renderDesignToSvgString(doc);
    expect(svg).not.toContain("<image");
    expect(svg).toContain(">Babin Rentals<");
  });
});

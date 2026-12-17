// Category icons stay on the automatic QR labels that are sized for a logo and a text column (DS-02).
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";
import { DEFAULT_SETTINGS } from "../src/config/tokens.js";

const ITEM = { sku: "CAM-FX3-01", name: "Test item", category: "Camera" };

function render(props) {
  return renderToStaticMarkup(
    React.createElement(StickerRender, { scale: 3.78, settings: DEFAULT_SETTINGS, ...props })
  );
}

describe("category icon on automatic QR labels (DS-02)", () => {
  for (const templateId of ["t2x", "t2l", "t2m", "t3"]) {
    it(`shows the category icon on ${templateId} with a QR code`, () => {
      const markup = render({ templateId, codeType: "qr", item: ITEM });
      expect(markup).toContain('data-label-layer="category"');
      expect(markup).toMatch(/<div data-label-layer="category"[\s\S]*?<svg[^>]*viewBox="0 0 24 24"/);
    });
  }

  it("does not show the icon on a manual label", () => {
    const markup = render({ templateId: "t3", codeType: "qr", item: { ...ITEM, manual: true, badge: "RACK" } });
    expect(markup).not.toContain('data-label-layer="category"');
  });

  it("does not show the icon when the category badge setting is off", () => {
    const markup = render({
      templateId: "t3",
      codeType: "qr",
      item: ITEM,
      settings: { ...DEFAULT_SETTINGS, showCategoryBadge: false },
    });
    expect(markup).not.toContain('data-label-layer="category"');
  });
});

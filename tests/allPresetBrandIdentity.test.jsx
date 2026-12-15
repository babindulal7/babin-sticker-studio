import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TEMPLATE_IDS } from "../src/config/tokens.js";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";

describe("default preset identity and logo", () => {
  const item = { sku: "CAM-FX3-01", name: "Sony FX3", category: "Camera" };
  for (const templateId of TEMPLATE_IDS) {
    it(`${templateId} retains the equipment SKU and actual brand mark`, () => {
      const html = renderToStaticMarkup(<StickerRender templateId={templateId} item={item} />);
      expect(html.replace(/\r?\n/g, "")).toContain(item.sku);
      expect(html).toContain("<img");
      expect(html).toContain('alt="Babin Rentals"');
    });
  }
});

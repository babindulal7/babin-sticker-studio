import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";
import { resolveQrPayload } from "../src/utils/qrIdentity.js";

const item = { sku: "LEN-CH75250-01", name: "CHIOPT 75–250 T3.2", shortName: "CHIOPT 75–250", category: "Lens" };

describe("compact and curved layout candidate", () => {
  for (const id of ["t1", "tp", "tsq", "tcr", "tov"]) {
    it(`${id} retains its compact logo and complete SKU`, () => {
      const html = renderToStaticMarkup(<StickerRender templateId={id} item={item} codeType="none" />);
      expect(html).toContain('data-label-layer="logo"');
      expect(html.replace(/\r?\n/g, "")).toContain(item.sku);
    });
  }
  it("manual labels never inherit an equipment custom QR URL", () => {
    expect(
      resolveQrPayload({
        item: { manual: true, sku: "LOC-A-S01" },
        templateId: "t3",
        qrConfig: { mode: "custom-url", customUrl: "https://babinrentals.com/products/lens" },
      })
    ).toBe("LOC-A-S01");
  });
});

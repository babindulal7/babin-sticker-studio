import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SIDE_LOGO_TEMPLATE_IDS, sideLogoQrGeometry } from "../src/utils/codeGeometry.js";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";
import { DEFAULT_QR_DESIGN_CONFIG, validateQrPrintability } from "../src/utils/qrIdentity.js";

const item = {
  sku: "LEN-CH75250-01",
  name: "CHIOPT XTREME 75–250mm T3.2 Cine Zoom",
  shortName: "CHIOPT 75–250 T3.2",
  category: "Lens",
};

describe("approved left-middle logo equipment layout", () => {
  for (const id of SIDE_LOGO_TEMPLATE_IDS) {
    it(`${id} renders the logo, name, SKU and QR in order`, () => {
      const html = renderToStaticMarkup(
        <StickerRender
          templateId={id}
          item={item}
          qrConfig={{ ...DEFAULT_QR_DESIGN_CONFIG, mode: "sku-only" }}
        />
      );
      const positions = ["logo", "name", "sku", "qr"].map((name) => html.indexOf(`data-label-layer="${name}"`));
      expect(positions.every((position) => position >= 0)).toBe(true);
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
      expect(html).toContain(item.shortName);
      expect(html.replace(/\r?\n/g, "")).toContain(item.sku);
    });
    it(`${id} QR geometry agrees with the preflight panel`, () => {
      for (const paperSize of ["A4", "Roll"]) {
        for (const payload of [item.sku, "https://babinrentals.com/e/fMAkYXWbr1bf"]) {
          const g = sideLogoQrGeometry(id, payload, { paperSize });
          const p = validateQrPrintability({ templateId: id, payload, paperSize });
          expect(p.moduleMm).toBeCloseTo(g.moduleMm, 8);
          expect(p.quietModules).toBeCloseTo(g.quietModules, 8);
          if (g.safe) expect(g.moduleMm).toBeGreaterThanOrEqual(g.minModuleMm - 1e-6);
        }
      }
    });
  }
});

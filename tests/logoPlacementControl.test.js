// The logo position control (DS-04). "Hidden" draws no logo on any label. "Top bar" moves the logo onto the top row of
// the side-logo labels, and the control says so where a label cannot draw it. The QR panel's toggles hide and move their
// elements on the side-logo layout.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StickerRender, logoPositionKind, logoPositionNote } from "../src/components/sticker/StickerRender.jsx";
import { DEFAULT_SETTINGS, TEMPLATES } from "../src/config/tokens.js";
import { DEFAULT_QR_DESIGN_CONFIG } from "../src/utils/qrIdentity.js";

const ITEM = { sku: "CAM-FX3-01", name: "Sony FX3 Full-Frame Cinema", category: "Camera", serial_number: "SN12345" };
const TEMPLATE_IDS = Object.keys(TEMPLATES);
const SIDE_LOGO_IDS = ["t2x", "t2l", "t2m", "t3"];

function render(props) {
  return renderToStaticMarkup(
    React.createElement(StickerRender, { scale: 3.78, settings: DEFAULT_SETTINGS, item: ITEM, ...props })
  );
}

describe("logo position Hidden draws no logo (DS-04)", () => {
  it("draws the logo on every label by default", () => {
    for (const templateId of TEMPLATE_IDS) {
      expect(render({ templateId, codeType: "qr" }), templateId).toContain("<img");
    }
  });

  for (const templateId of TEMPLATE_IDS) {
    it(`draws no logo on ${templateId}, with a QR code or a barcode`, () => {
      expect(render({ templateId, codeType: "qr", logoPlacement: "hidden" })).not.toContain("<img");
      expect(render({ templateId, codeType: "barcode", logoPlacement: "hidden" })).not.toContain("<img");
    });
  }

  it("also draws no logo when the QR panel's company logo toggle is off", () => {
    const qrConfig = { ...DEFAULT_QR_DESIGN_CONFIG, showBrand: false };
    for (const templateId of TEMPLATE_IDS) {
      expect(render({ templateId, codeType: "qr", qrConfig }), templateId).not.toContain("<img");
    }
  });
});

describe("logo position Top bar moves the logo off the left column (DS-04)", () => {
  for (const templateId of [...SIDE_LOGO_IDS, "t4"]) {
    it(`draws the logo in a different place on ${templateId}`, () => {
      const left = render({ templateId, codeType: "qr", logoPlacement: "left" });
      const top = render({ templateId, codeType: "qr", logoPlacement: "header" });
      expect(top).not.toBe(left);
      expect(top).toContain("<img");
    });
  }

  it("takes the logo out of the left column on the side-logo labels", () => {
    for (const templateId of SIDE_LOGO_IDS) {
      expect(render({ templateId, codeType: "qr", logoPlacement: "left" })).toContain('data-label-layer="logo"');
      expect(render({ templateId, codeType: "qr", logoPlacement: "header" })).not.toContain('data-label-layer="logo"');
    }
  });
});

describe("the logo position control says what each label draws (DS-04)", () => {
  for (const templateId of TEMPLATE_IDS) {
    for (const codeType of ["qr", "barcode", "none"]) {
      for (const sizePreset of ["auto", "compact"]) {
        it(`${templateId} with code type ${codeType} and QR size ${sizePreset}`, () => {
          const qrConfig = { ...DEFAULT_QR_DESIGN_CONFIG, sizePreset };
          const kind = logoPositionKind({ templateId, codeType, settings: DEFAULT_SETTINGS, item: ITEM, qrConfig });
          const left = render({ templateId, codeType, qrConfig, logoPlacement: "left" });
          const top = render({ templateId, codeType, qrConfig, logoPlacement: "header" });
          // Top bar changes the label only where the layout has both positions.
          expect(top !== left).toBe(kind === "side");
          // The control's note matches: it says so where the chosen position is not drawn.
          expect(logoPositionNote(kind, "header") !== null).toBe(kind === "left");
          expect(logoPositionNote(kind, "left") !== null).toBe(kind === "top");
        });
      }
    }
  }
});

describe("QR panel toggles on the side-logo layout (DS-04)", () => {
  it("hides the name and SKU lines whose toggles are off", () => {
    const qrConfig = { ...DEFAULT_QR_DESIGN_CONFIG, showName: false, showSku: false };
    for (const templateId of SIDE_LOGO_IDS) {
      const markup = render({ templateId, codeType: "qr", qrConfig, logoPlacement: "left" });
      expect(markup, templateId).not.toContain('data-label-layer="name"');
      expect(markup, templateId).not.toContain('data-label-layer="sku"');
    }
  });

  it("hides the website when its toggle is off", () => {
    const qrConfig = { ...DEFAULT_QR_DESIGN_CONFIG, showWebsite: false };
    const website = (DEFAULT_SETTINGS.website || "babinrentals.com").replace(/^https?:\/\//, "");
    expect(render({ templateId: "t3", codeType: "qr", qrConfig, logoPlacement: "left" })).not.toContain(website);
  });

  it("puts the QR code before the logo when the QR placement is left", () => {
    const qrConfig = { ...DEFAULT_QR_DESIGN_CONFIG, placement: "left" };
    for (const templateId of ["t3", "t4"]) {
      const markup = render({ templateId, codeType: "qr", qrConfig, logoPlacement: "left" });
      expect(markup.indexOf('aria-label="Scan QR"'), templateId).toBeLessThan(
        markup.indexOf('data-label-layer="logo"')
      );
    }
  });
});

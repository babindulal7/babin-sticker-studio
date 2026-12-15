import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SmartStickerProof } from "../src/components/production/SmartStickerProof.jsx";
import { SmartBatchProof } from "../src/components/production/SmartBatchProof.jsx";

describe("SmartStickerProof & SmartBatchProof SSR UI (AG-03, AG-08, AG-09)", () => {
  it("renders SmartStickerProof with equipment/branding controls, presets, and export/import UI", () => {
    const html = renderToStaticMarkup(
      <SmartStickerProof size={{ shape: "rect", w: 50, h: 20, radius: 0 }} paper="A4" />
    );
    expect(html).toContain("Smart layout and branding proof");
    expect(html).toContain("Branding / Logo only");
    expect(html).toContain("20 × 10 mm");
    expect(html).toContain("40 × 40 mm");
    expect(html).toContain("50 × 20 mm");
    expect(html).toContain("100 × 40 mm");
    expect(html).toContain("Font target (mm)");
    expect(html).toContain("Save as new design");
    expect(html).toContain("Backup designs JSON");
    expect(html).toContain("Import (skip duplicates)");
  });

  it("renders rounded corner radius control when initial shape is rounded", () => {
    const html = renderToStaticMarkup(
      <SmartStickerProof size={{ shape: "rounded", w: 50, h: 20, radius: 1.5 }} paper="A4" />
    );
    expect(html).toContain("Corner radius (mm)");
  });

  it("renders SmartBatchProof with orientation and copies controls", () => {
    const html = renderToStaticMarkup(
      <SmartBatchProof
        settings={{
          mode: "branding",
          shape: "rect",
          width: "50",
          height: "20",
          logo: true,
          name: "",
          sku: "",
          qr: "",
          text: "BABIN RENTALS",
          number: "BR-009",
          sequence: true,
        }}
        overrides={{}}
        canAdd={true}
        paper="A4"
      />
    );
    expect(html).toContain("Mixed-size sheet and roll proof");
    expect(html).toContain("Add current design to proof");
    expect(html).toContain("Sheet orientation");
  });
});

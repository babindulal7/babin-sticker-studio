// Static checks for the Designer's Saved styles panel (ST-C10). The panel loads styles after it mounts,
// so the static markup shows its first state; the style rules themselves are in styleTemplates.test.js.

import { describe, it, expect } from "vitest";
import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { DesignerView } from "../src/components/designer/DesignerView.jsx";
import { StyleLibraryPanel, describeStyleDesign } from "../src/components/designer/StyleLibraryPanel.jsx";
import { DEFAULT_SETTINGS } from "../src/config/tokens.js";

const items = [{ id: "a", sku: "CAM-A", name: "Camera A", category: "Camera" }];

describe("Saved styles panel", () => {
  it("sits in the Designer when an item is open", () => {
    const html = renderToStaticMarkup(
      <DesignerView
        items={items}
        selectedItem={items[0]}
        batch={[]}
        templateId="t3"
        setTemplateId={() => {}}
        setSelectedItem={() => {}}
        onAddToQueue={() => {}}
        settings={DEFAULT_SETTINGS}
      />
    );
    expect(html).toContain("Saved styles");
    // Managing styles is under Advanced; choosing one is in Quick once a style is published.
    expect(html.indexOf("Saved styles")).toBeGreaterThan(html.indexOf('data-testid="designer-advanced"'));
  });

  it("is not shown with no item open", () => {
    const html = renderToStaticMarkup(
      <DesignerView
        items={[]}
        batch={[]}
        templateId="t3"
        setTemplateId={() => {}}
        setSelectedItem={() => {}}
        onAddToQueue={() => {}}
        settings={DEFAULT_SETTINGS}
      />
    );
    expect(html).not.toContain("Saved styles");
  });

  it("says plainly that old jobs keep their version", () => {
    const html = renderToStaticMarkup(<StyleLibraryPanel design={{ sizes: ["t3"], options: {} }} />);
    expect(html).toContain("Old jobs keep the version they printed with.");
  });

  it("says whether queued labels are marked with the chosen style", () => {
    const applied = { id: "style-a", version: 2, name: "Case label" };
    const on = renderToStaticMarkup(
      <StyleLibraryPanel design={{ sizes: ["t3"], options: {} }} applied={applied} appliedMatches />
    );
    expect(on).toContain("marked with Case label, version 2");
    const off = renderToStaticMarkup(<StyleLibraryPanel design={{ sizes: ["t3"], options: {} }} applied={applied} />);
    expect(off).toContain("not marked with it");
  });

  it("describes a style in plain words, using only black, white and yellow", () => {
    expect(describeStyleDesign({ sizes: ["t2x"], options: { theme: "warning", codeType: "qr" } })).toMatch(
      /yellow, QR code$/
    );
    expect(describeStyleDesign({ sizes: ["t3"], options: { theme: "dark", codeType: "barcode" } })).toMatch(
      /black, barcode$/
    );
  });

  it("adds no second primary button to the Designer", () => {
    const src = readFileSync("src/components/designer/StyleLibraryPanel.jsx", "utf8");
    expect(src).not.toContain('variant="primary"');
    expect(src).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(/i);
  });
});

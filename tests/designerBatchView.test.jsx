// Render checks for the Designer's batch list: the items opened together from the Library.

import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DesignerView } from "../src/components/designer/DesignerView.jsx";
import { DEFAULT_SETTINGS } from "../src/config/tokens.js";

const LABEL = "Items opened together from the Library";

const items = [
  { id: "a", sku: "CAM-A", name: "Camera A", category: "Camera" },
  { id: "b", sku: "LNS-B", name: "Lens B", category: "Lens" },
  { id: "c", sku: "LGT-C", name: "Light C", category: "Lighting" },
];

function renderDesigner(props) {
  return renderToStaticMarkup(
    <DesignerView
      items={items}
      templateId="t3"
      setTemplateId={() => {}}
      setSelectedItem={() => {}}
      onAddToQueue={() => {}}
      showToast={() => {}}
      settings={DEFAULT_SETTINGS}
      {...props}
    />
  );
}

describe("the Designer's batch list", () => {
  it("lists every item opened together and marks the one being shown", () => {
    const html = renderDesigner({ selectedItem: items[1], batch: items });
    expect(html).toContain(LABEL);
    const group = html.slice(html.indexOf(LABEL), html.indexOf(LABEL) + 2000);
    for (const item of items) expect(group).toContain(item.name);
    expect(group).toMatch(/aria-pressed="true"[^>]*>Lens B/);
    expect(group).toMatch(/aria-pressed="false"[^>]*>Camera A/);
  });

  it("keeps the single selected item in the dedicated selection panel", () => {
    const html = renderDesigner({ selectedItem: items[0], batch: [] });
    expect(html).toContain(LABEL);
    expect(html).toContain('data-testid="designer-selected-products"');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Camera A/);
  });

  it("shows a batch of one without requiring more than one item", () => {
    const html = renderDesigner({ selectedItem: items[0], batch: [items[0]] });
    expect(html).toContain(LABEL);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Camera A/);
  });
});

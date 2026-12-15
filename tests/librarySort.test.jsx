// Library sort headings and the phone layout order, checked in the server render. Changing a sort is a click, so the
// browser spec (tests-e2e/ui-library.spec.js) covers the reorder; this file pins the markup the layout depends on.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LibraryView } from "../src/components/library/LibraryView.jsx";

const html = (node) => renderToStaticMarkup(node);
const noop = () => {};

// Synthetic fixtures only.
const ITEMS = [
  { id: "t-1", name: "Synthetic camera body", sku: "TEST-CAM-01", category: "Camera", quantity: 1, isPrinted: true },
  { id: "t-2", name: "Synthetic lens", sku: "TEST-LENS-01", category: "Lens", quantity: 2, isPrinted: false },
];

function libraryProps(overrides = {}) {
  return {
    items: ITEMS,
    setItems: noop,
    onOpenDesigner: noop,
    onOpenDesignerBatch: noop,
    onAddToQueue: () => 1,
    showToast: noop,
    isPhone: false,
    onOpenPrintQueue: noop,
    loaded: true,
    queuedKeys: new Set(),
    ...overrides,
  };
}

// The header cell (<th>) that holds the named sort button.
function headerCell(out, name) {
  const at = out.indexOf(`title="Sort by ${name}"`);
  const start = out.lastIndexOf("<th", at);
  return out.slice(start, out.indexOf("</th>", at));
}

describe("LibraryView: sortable headings", () => {
  it("makes all five sortable headings report no sort until one is chosen", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    for (const name of ["SKU", "Item", "Category", "Units", "Status"]) {
      expect(headerCell(out, name), name).toContain('aria-sort="none"');
      expect(headerCell(out, name), name).toContain("<button");
    }
    expect(out.match(/aria-sort="none"/g)).toHaveLength(5);
  });

  it("keeps non-sortable headings free of sort buttons but allows resizing", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    for (const name of ["Sizes", "Actions"]) {
      const cell = out.match(
        new RegExp(`<th[^>]*>${name}<span[^>]*aria-label="Resize ${name} column"[^>]*>.*?</th>`)
      )?.[0];
      expect(cell, name).toBeDefined();
      expect(cell).not.toContain("aria-sort=");
      expect(cell).not.toContain("<button");
    }
  });
});

describe("LibraryView: phone layout defaults", () => {
  it("folds the category chips away on phones and puts the sort beside the category toggle", () => {
    const out = html(<LibraryView {...libraryProps({ isPhone: true })} />);
    expect(out).toContain(">Sort by</label>");
    expect(out).toMatch(/data-testid="category-toggle"[^>]*aria-expanded="false"/);
    expect(out).toMatch(/class="lib-cats"[^>]*hidden=""/);
  });

  it("starts the category chips open on the desktop filter column, with no phone row", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toMatch(/data-testid="category-toggle"[^>]*aria-expanded="true"/);
    expect(out).not.toContain("lib-phone-row");
    expect(out).not.toMatch(/class="lib-cats"[^>]*hidden=""/);
  });

  it("puts each phone card's queue action before its size chips, so it is on the first screen", () => {
    const out = html(<LibraryView {...libraryProps({ isPhone: true })} />);
    const queue = out.indexOf('data-testid="queue-item"');
    const sizes = out.indexOf('aria-label="Sticker sizes for TEST-CAM-01"');
    expect(queue).toBeGreaterThan(-1);
    expect(sizes).toBeGreaterThan(queue);
  });
});

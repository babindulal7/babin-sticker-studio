import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LibraryView } from "../src/components/library/LibraryView.jsx";

function makeSyntheticItems(count) {
  const cats = ["Camera", "Lens", "Audio", "Lighting", "Accessories", "Grip"];
  const items = new Array(count);
  for (let i = 0; i < count; i++) {
    items[i] = {
      id: `syn-${i}`,
      name: `Synthetic Equipment Item ${i}`,
      sku: `SYN-${String(i).padStart(5, "0")}`,
      category: cats[i % cats.length],
      quantity: (i % 5) + 1,
      isPrinted: i % 3 === 0,
      needsReprint: i % 11 === 0,
    };
  }
  return items;
}

const noop = () => {};
const baseProps = {
  setItems: noop,
  onOpenDesigner: noop,
  onOpenDesignerBatch: noop,
  onAddToQueue: () => 1,
  showToast: noop,
  isPhone: false,
  onOpenPrintQueue: noop,
  loaded: true,
  queuedKeys: new Set(),
};

describe("LibraryView synthetic scale benchmark", () => {
  for (const n of [1000, 5000, 10000]) {
    it(`renders ${n} synthetic records`, () => {
      const items = makeSyntheticItems(n);
      const t0 = performance.now();
      const markup = renderToStaticMarkup(<LibraryView {...baseProps} items={items} />);
      const ms = performance.now() - t0;
      console.log(`BENCH_${n}: ${ms.toFixed(1)}ms (html=${(markup.length / 1024).toFixed(0)}KB)`);
      expect(markup.length).toBeGreaterThan(0);
      // Only the first 100 rows are drawn; the rest wait behind Show more, so the page stays the same size.
      expect((markup.match(/<tr[\s>]/g) || []).length).toBeLessThanOrEqual(101);
      expect(markup).toContain(`Show more (100 of ${n})`);
    });
  }
});

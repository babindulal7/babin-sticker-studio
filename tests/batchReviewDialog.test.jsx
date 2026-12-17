// Static markup of the batch check: what it says about each product, and what its button will add. Drawing, measuring and
// queueing are covered by tests-e2e/designerQuick.spec.js.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BatchReviewDialog, BatchReviewScreen } from "../src/components/designer/BatchReviewDialog.jsx";
import { DEFAULT_SETTINGS } from "../src/config/tokens.js";

const draft = {
  sizes: ["t3"],
  quantity: 2,
  options: { theme: "light", codeType: "qr", logoPlacement: "left", fontScale: "standard" },
};
const row = (id, over = {}) => ({
  key: id,
  item: { id, sku: `SKU-${id}`, name: `Item ${id}`, category: "Camera" },
  draft,
  source: "shared",
  labels: 2,
  problem: null,
  already: false,
  codeProblems: [],
  ...over,
});
const render = (rows, props = {}) =>
  renderToStaticMarkup(
    <BatchReviewScreen
      onClose={() => {}}
      rows={rows}
      total={rows.length}
      sameForAll={false}
      onSameForAll={() => {}}
      settings={DEFAULT_SETTINGS}
      onEdit={() => {}}
      onAdd={() => {}}
      {...props}
    />
  );

describe("BatchReviewDialog", () => {
  it("renders nothing while closed", () => {
    expect(renderToStaticMarkup(<BatchReviewDialog isOpen={false} rows={[]} queue={[]} items={[]} />)).toBe("");
  });

  it("shows each product once, with its labels and where its look comes from", () => {
    const html = render([
      row("a", { source: "screen" }),
      row("b", { source: "own" }),
      row("c", { source: "category" }),
      row("d"),
    ]);
    expect(html.match(/data-testid="batch-review-card"/g)).toHaveLength(4);
    expect(render([row("a", { source: "look", lookName: "Item b" }), row("b", { lookName: "Item a" })])).toMatch(
      /Sets the look of this batch[\s\S]*Same look as Item a/
    );
    for (const text of ["On screen now", "Its own design", "Camera look", "Same look as on screen"]) {
      expect(html).toContain(text);
    }
    expect(html).toContain("Add 4 products (8 labels)");
  });

  it("names the reason a product cannot be added, and counts only the rest", () => {
    const html = render([
      row("a"),
      row("b", { labels: 0, problem: "Choose 1–500 copies per selected size." }),
      row("c"),
    ]);
    expect(html).toContain("Cannot be added");
    expect(html).toContain("Choose 1–500 copies per selected size.");
    expect(html).toContain("1 product needs attention.");
    expect(html).toContain("Add 2 of 3 products (4 labels)");
  });

  it("warns about a QR code that may not scan, and still lets the product be added", () => {
    const html = render([row("a", { codeProblems: ["QR squares are too small."] }), row("b")]);
    expect(html).toContain("QR may not scan");
    expect(html).toContain("QR squares are too small.");
    expect(html).toContain("1 product needs attention.");
    expect(html).toContain("Add 2 products (4 labels)");
  });

  it("does not add a product that is already queued with this design", () => {
    const html = render([row("a", { already: true, labels: 0 }), row("b", { already: true, labels: 0 })]);
    expect(html).toContain("All of them are already in the queue with this design.");
    expect(html).toContain("Already in the queue");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Nothing to add<\/button>/);
  });

  it("offers one look for all only when a product would keep another look", () => {
    expect(render([row("a"), row("b")])).not.toContain("look on screen for all");
    expect(render([row("a"), row("b", { source: "own" })])).toContain("Use the sizes and look on screen for all");
  });

  it("offers no Edit while every product is shown in one look, because editing would leave that look", () => {
    expect(render([row("a"), row("b")])).toContain("Edit the sticker of Item a");
    const html = render([row("a"), row("b")], { sameForAll: true });
    expect(html).not.toContain("Edit the sticker of");
    expect(html).toContain("untick this first");
  });

  it("waits for a large batch to be checked before anything can be added", () => {
    const html = render(
      Array.from({ length: 24 }, (_, i) => row(`n${i}`)),
      { total: 60 }
    );
    expect(html).toContain("Check 60 products");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Checking 24 of 60<\/button>/);
    expect(html).toContain("Checking the stickers: 24 of 60…");
  });

  it("checks the first products at once, so a small batch opens ready", () => {
    const { key, item, source } = row("a");
    const html = renderToStaticMarkup(
      <BatchReviewDialog
        isOpen
        onClose={() => {}}
        rows={[{ key, item, source, draft, lookName: null }]}
        queue={[]}
        items={[item]}
        sameForAll={false}
        onSameForAll={() => {}}
        settings={DEFAULT_SETTINGS}
        onEdit={() => {}}
        onAdd={() => {}}
      />
    );
    expect(html).toContain("Add 1 product (2 labels)");
  });
});

// The Library's Bad link chip lists items whose saved product link is not a valid HTTPS link. It sits beside the
// categories, apart from the print-state tabs, and shows only when there is something to find.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LibraryView } from "../src/components/library/LibraryView.jsx";
import { hasBadProductLink } from "../src/utils/qrIdentity.js";
import { LIBRARY_CSS } from "../src/config/css/library.js";

const noop = () => {};
const props = (items) => ({
  items,
  setItems: noop,
  onOpenDesigner: noop,
  onOpenDesignerBatch: noop,
  onAddToQueue: () => 1,
  showToast: noop,
  isPhone: false,
  onOpenPrintQueue: noop,
  loaded: true,
  queuedKeys: new Set(),
});

describe("hasBadProductLink", () => {
  it("flags a saved link that is not a valid HTTPS link", () => {
    expect(hasBadProductLink({ qr_url: "http://babinrentals.com/products/fx3" })).toBe(true);
    expect(hasBadProductLink({ qr_url: "babinrentals products fx3" })).toBe(true);
    expect(hasBadProductLink({ qr_url: "javascript:alert(1)" })).toBe(true);
    expect(hasBadProductLink({ product_url: "ftp://example.com/x" })).toBe(true);
  });

  it("does not flag a valid link or an item with no link", () => {
    expect(hasBadProductLink({ qr_url: "https://babinrentals.com/products/fx3" })).toBe(false);
    expect(hasBadProductLink({ qr_url: "" })).toBe(false);
    expect(hasBadProductLink({ qr_url: "   " })).toBe(false);
    expect(hasBadProductLink({})).toBe(false);
    expect(hasBadProductLink(null)).toBe(false);
  });

  it("lets an explicit blank qr_url win over an older product_url, as the label does", () => {
    expect(hasBadProductLink({ qr_url: "", product_url: "not a link" })).toBe(false);
  });
});

describe("Library Bad link chip", () => {
  const good = { id: "g", name: "Synthetic camera", sku: "TEST-CAM-01", category: "Camera", qr_url: "" };
  const bad = { id: "b", name: "Synthetic lens", sku: "TEST-LNS-01", category: "Lens", qr_url: "http://x.example/p" };

  it("shows with its count when an item has a bad link", () => {
    const out = renderToStaticMarkup(<LibraryView {...props([good, bad])} />);
    expect(out).toContain('data-testid="bad-link-filter"');
    expect(out).toMatch(/data-testid="bad-link-filter"[^>]*aria-pressed="false"/);
    expect(out).toMatch(/Bad link<span class="ui-n" aria-hidden="true">1<\/span>/);
  });

  it("is not shown when every link is valid or blank", () => {
    const out = renderToStaticMarkup(<LibraryView {...props([good])} />);
    expect(out).not.toContain("bad-link-filter");
  });

  it("has a full-size tap target like the category chips", () => {
    expect(LIBRARY_CSS).toContain(".lib-link-filter>.ui-chip{min-height:var(--hit)}");
  });
});

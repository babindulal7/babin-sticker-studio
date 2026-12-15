import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LayoutArtwork } from "../src/components/production/LayoutArtwork.jsx";
import { DEFAULT_LAYOUT_DRAFT, moveDraftElement } from "../src/utils/layoutDraft.js";
import { decodeQrMatrix, matrixFromQrSvg } from "../src/utils/codeDecode.js";

describe("constrained artwork proof", () => {
  const item = { name: "Synthetic lens", sku: "LENS-123" };

  it("renders actual identity, logo, and scannable SKU with moved geometry", () => {
    const elements = moveDraftElement(DEFAULT_LAYOUT_DRAFT, "logo", 3, 4).elements;
    const html = renderToStaticMarkup(<LayoutArtwork elements={elements} item={item} scale={4} />);
    expect(html).toContain("Synthetic lens");
    expect(html).toContain("LENS-123");
    expect(html).toContain('alt="Babin Rentals"');
    expect(html).toContain("left:12px");
    expect(html).toContain("width:280px");
    const svg = html.match(/<svg[\s\S]*?<\/svg>/)?.[0];
    expect(svg).toBeTruthy();
    expect(decodeQrMatrix(matrixFromQrSvg(svg)).text).toBe(item.sku);
    expect(html).toContain("cannot be queued yet");
  });

  it("does not render an invalid layout or unbound item", () => {
    expect(renderToStaticMarkup(<LayoutArtwork elements={[]} item={item} />)).toBe("");
    expect(renderToStaticMarkup(<LayoutArtwork elements={DEFAULT_LAYOUT_DRAFT} />)).toBe("");
  });
});

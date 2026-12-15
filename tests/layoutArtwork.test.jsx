import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LayoutArtwork } from "../src/components/production/LayoutArtwork.jsx";
import { DEFAULT_LAYOUT_DRAFT, moveDraftElement } from "../src/utils/layoutDraft.js";
import { decodeQrMatrix, matrixFromQrSvg } from "../src/utils/codeDecode.js";
import { addToQueue } from "../src/utils/queueAdd.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { snapshotEntry, labelKeysOfPlan, reprintEntriesFor } from "../src/utils/jobHistory.js";
import { PlacedSticker } from "../src/components/print/PlacedSticker.jsx";
import { snapshotArtwork } from "../src/utils/layoutArtwork.js";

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
    expect(html).toContain("Check text fit and physical scan quality");
  });

  it("does not render an invalid layout or unbound item", () => {
    expect(renderToStaticMarkup(<LayoutArtwork elements={[]} item={item} />)).toBe("");
    expect(renderToStaticMarkup(<LayoutArtwork elements={DEFAULT_LAYOUT_DRAFT} />)).toBe("");
  });
});

describe("editable artwork print path", () => {
  const item = {
    id: "synthetic-lens",
    name: "Synthetic lens",
    sku: "LEN-123",
    category: "Lens",
    qr_url: "https://babinrentals.com/products/synthetic-lens",
  };
  const options = { theme: "light", codeType: "qr", editableArtwork: DEFAULT_LAYOUT_DRAFT };
  const add = (patch = {}) =>
    addToQueue([], { item, templateId: "t3", count: 1, sequenceConfig: { enabled: false }, options, ...patch });

  it("uses the same bound artwork in the sheet plan and print markup", () => {
    const queue = add().queue;
    const plan = planJob(queue);
    expect(plan.ok, plan.errors?.join(" ")).toBe(true);
    const placed = plan.pages[0].items[0];
    const html = renderToStaticMarkup(
      <PlacedSticker placed={placed} k={4} entry={placed.entry} theme="light" codeType="qr" />
    );
    expect(html).toContain('data-testid="layout-artwork-proof"');
    expect(html).toContain('data-sku="LEN-123"');
    expect(html).toContain("width:280px");
    const svg = html.match(/<svg[\s\S]*?<\/svg>/)?.[0];
    expect(decodeQrMatrix(matrixFromQrSvg(svg)).text).toBe(
      "https://babinrentals.com/products/synthetic-lens?sku=LEN-123"
    );
    const saved = queue.map(snapshotEntry);
    const keys = labelKeysOfPlan(plan);
    const selected = reprintEntriesFor(saved, keys.keys);
    expect(selected.ok).toBe(true);
    expect(selected.entries[0].options.editableArtwork).toEqual(queue[0].options.editableArtwork);
  });

  it("preserves a clean snapshot and refuses unsupported geometry or serialized items", () => {
    const sample = DEFAULT_LAYOUT_DRAFT.map((layer) => (layer.id === "sku" ? { ...layer, text: "FAKE" } : layer));
    expect(snapshotArtwork(sample).find((layer) => layer.id === "sku").text).toBeUndefined();
    expect(() => add({ templateId: "t4" })).toThrow();
    expect(() => add({ item: { ...item, serial_number: "SN1" } })).toThrow();
    expect(() => add({ options: { ...options, editableArtwork: [] } })).toThrow();
    expect(planJob([{ ...add().queue[0], templateId: "t4" }]).ok).toBe(false);
  });
});

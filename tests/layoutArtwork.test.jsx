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
import { STICKER_LOGO } from "../src/config/stickerLogo.js";
import { artworkGeometry, artworkPlan, snapshotArtwork } from "../src/utils/layoutArtwork.js";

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

  // The opening tag of the element carrying a given attribute, so its own style can be checked.
  const openingTag = (html, attribute) => html.match(new RegExp(`<div[^>]*${attribute}[^>]*>`))?.[0] ?? "";

  it("clips the artwork to the label, and blends the warning background into the QR square", () => {
    const elements = moveDraftElement(DEFAULT_LAYOUT_DRAFT, "logo", 3, 4).elements;
    const warning = renderToStaticMarkup(<LayoutArtwork elements={elements} item={item} scale={4} theme="warning" />);
    expect(openingTag(warning, 'data-testid="layout-artwork-proof"')).toContain("overflow:hidden");
    expect(openingTag(warning, 'data-layout-layer="code"')).toContain("mix-blend-mode:multiply");
    const plain = renderToStaticMarkup(<LayoutArtwork elements={elements} item={item} scale={4} />);
    expect(plain).not.toContain("mix-blend-mode:multiply");
  });

  it("shows a saved custom logo as saved on the warning background, and the built-in logo multiplied", () => {
    const elements = moveDraftElement(DEFAULT_LAYOUT_DRAFT, "logo", 3, 4).elements;
    const logo = "data:image/png;base64,AAAA";
    const saved = renderToStaticMarkup(
      <LayoutArtwork elements={elements} item={item} scale={4} theme="warning" settings={{ customLogo: logo }} />
    );
    expect(saved).toContain(`src="${logo}"`);
    expect(openingTag(saved, 'data-layout-layer="logo"')).toContain("mix-blend-mode:normal");
    const built = renderToStaticMarkup(<LayoutArtwork elements={elements} item={item} scale={4} theme="warning" />);
    expect(built).toContain(`src="${STICKER_LOGO}"`);
    expect(openingTag(built, 'data-layout-layer="logo"')).toContain("mix-blend-mode:multiply");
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

  it.each([
    ["t2m", 62, 29],
    ["t2x", 51, 25],
    ["t2l", 45, 25],
    ["tsq", 40, 40],
  ])("maps master artwork to %s without distorting the QR", (templateId, w, h) => {
    const geometry = artworkGeometry(DEFAULT_LAYOUT_DRAFT, templateId);
    expect(geometry).toMatchObject({ w, h });
    const code = geometry.layers.find((layer) => layer.id === "code");
    expect(code.w).toBe(code.h);
    const safe = templateId === "t2l" ? 1.8 : 2;
    for (const layer of geometry.layers) {
      expect(layer.x).toBeGreaterThanOrEqual(safe - 1e-6);
      expect(layer.y).toBeGreaterThanOrEqual(safe - 1e-6);
      expect(layer.x + layer.w).toBeLessThanOrEqual(w - safe + 1e-6);
      expect(layer.y + layer.h).toBeLessThanOrEqual(h - safe + 1e-6);
    }
    for (const [index, a] of geometry.layers.entries()) {
      for (const b of geometry.layers.slice(index + 1)) {
        const overlap = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const vertical = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        expect(overlap <= 1e-6 || vertical <= 1e-6).toBe(true);
      }
    }
    if (templateId === "tsq") expect(code.w).toBeGreaterThan(16);
    const art = artworkPlan(DEFAULT_LAYOUT_DRAFT, item, null, templateId);
    expect(art.moduleMm).toBeGreaterThan(0.25);
    const queue = add({ templateId }).queue;
    expect(queue[0].options.editableArtwork).toEqual(snapshotArtwork(DEFAULT_LAYOUT_DRAFT));
    const plan = planJob(queue);
    expect(plan.ok, plan.errors?.join(" ")).toBe(true);
    const placed = plan.pages[0].items[0];
    const html = renderToStaticMarkup(
      <PlacedSticker placed={placed} k={4} entry={placed.entry} theme="light" codeType="qr" />
    );
    expect(html).toContain(`width:${w * 4}px`);
    expect(html).toContain(`height:${h * 4}px`);
    const svg = html.match(/<svg[\s\S]*?<\/svg>/)?.[0];
    expect(decodeQrMatrix(matrixFromQrSvg(svg)).text).toBe(art.payload);
  });

  it("preserves a clean snapshot and refuses unsupported geometry or serialized items", () => {
    const sample = DEFAULT_LAYOUT_DRAFT.map((layer) => (layer.id === "sku" ? { ...layer, text: "FAKE" } : layer));
    expect(snapshotArtwork(sample).find((layer) => layer.id === "sku").text).toBeUndefined();
    expect(() => add({ templateId: "unknown-size" })).toThrow();
    expect(() => add({ item: { ...item, serial_number: "SN1" } })).toThrow();
    expect(() => add({ options: { ...options, editableArtwork: [] } })).toThrow();
    expect(planJob([{ ...add().queue[0], templateId: "unknown-size" }]).ok).toBe(false);
  });
});

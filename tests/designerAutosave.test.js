import { describe, expect, it } from "vitest";
import { designSignature, storableDesign, withProductDesign } from "../src/utils/productDesignStore.js";

const design = {
  sizes: ["t3"],
  quantity: 1,
  options: { theme: "light", codeType: "qr", logoPlacement: "left", fontScale: "standard" },
  numbered: false,
  smart: false,
};

describe("design signature", () => {
  it("is the same for equal designs, whatever order their keys were written in", () => {
    const reordered = {
      smart: false,
      numbered: false,
      options: { fontScale: "standard", logoPlacement: "left", codeType: "qr", theme: "light" },
      quantity: 1,
      sizes: ["t3"],
    };
    expect(designSignature(reordered)).toBe(designSignature(design));
  });

  it("differs when the sizes, copies or appearance differ", () => {
    expect(designSignature({ ...design, quantity: 2 })).not.toBe(designSignature(design));
    expect(designSignature({ ...design, sizes: ["t2x"] })).not.toBe(designSignature(design));
    expect(designSignature({ ...design, options: { ...design.options, theme: "dark" } })).not.toBe(
      designSignature(design)
    );
  });
});

describe("storing one product's design", () => {
  it("returns the same Map when the product already holds an equal design, so nothing is written again", () => {
    const drafts = new Map([["a", design]]);
    expect(withProductDesign(drafts, "a", { ...design, options: { ...design.options } })).toBe(drafts);
  });

  it("replaces only the product it is given, and leaves the Map it was given unchanged", () => {
    const other = { ...design, quantity: 4 };
    const drafts = new Map([
      ["a", design],
      ["b", other],
    ]);
    const next = withProductDesign(drafts, "a", { ...design, options: { ...design.options, theme: "dark" } });
    expect(next).not.toBe(drafts);
    expect(next.get("a").options.theme).toBe("dark");
    expect(next.get("b")).toBe(other);
    expect(drafts.get("a").options.theme).toBe("light");
  });

  it("adds a product that has no design yet", () => {
    expect(withProductDesign(new Map(), "c", design).get("c")).toBe(design);
  });
});

describe("storable designs", () => {
  it("keeps a valid design, without an asset-specific custom destination", () => {
    const cleaned = storableDesign({
      ...design,
      options: { ...design.options, qrConfig: { mode: "custom-url", customUrl: "https://example.com" } },
    });
    expect(cleaned.options.qrConfig.customUrl).toBe("");
    expect(cleaned.numbered).toBe(false);
  });

  it("refuses numbered, smart-size, unknown-size and out-of-range drafts", () => {
    expect(storableDesign({ ...design, numbered: true })).toBeNull();
    expect(storableDesign({ ...design, smart: true })).toBeNull();
    expect(storableDesign({ ...design, sizes: ["unknown"] })).toBeNull();
    expect(storableDesign({ ...design, quantity: 0 })).toBeNull();
  });
});

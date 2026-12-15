import { describe, expect, it } from "vitest";
import { readProductDesigns, serializeProductDesigns, validateProductDesignStore } from "../src/utils/productDesignStore.js";

const item = { id: "a", sku: "CAM-A-01" };
const draft = {
  sizes: ["t2x", "t3"],
  quantity: 2,
  options: { theme: "dark", codeType: "qr", qrConfig: { mode: "custom-url", customUrl: "https://example.com" } },
  numbered: false,
  smart: false,
};

describe("persistent product designs", () => {
  it("round trips ordinary design settings without an asset-specific custom destination", () => {
    const stored = serializeProductDesigns(new Map([["a", draft]]), [item]);
    const loaded = readProductDesigns(JSON.parse(JSON.stringify(stored)), [item]).get("a");
    expect(loaded.sizes).toEqual(draft.sizes);
    expect(loaded.quantity).toBe(2);
    expect(loaded.options.theme).toBe("dark");
    expect(loaded.options.qrConfig.customUrl).toBe("");
    expect(loaded.options.qrConfig.mode).toBe("dual-purpose");
  });

  it("never transfers a saved design to a changed SKU or another equipment identity", () => {
    const stored = serializeProductDesigns(new Map([["a", draft]]), [item]);
    expect(readProductDesigns(stored, [{ ...item, sku: "CAM-NEW-01" }]).size).toBe(0);
    expect(readProductDesigns(stored, [{ ...item, id: "b" }]).size).toBe(0);
  });

  it("excludes numbered and smart-size jobs from durable ordinary design storage", () => {
    expect(serializeProductDesigns(new Map([["a", { ...draft, numbered: true }]]), [item]).rows).toEqual([]);
    expect(serializeProductDesigns(new Map([["a", { ...draft, smart: true }]]), [item]).rows).toEqual([]);
  });

  it("rejects corrupt or unknown versions instead of silently treating them as empty", () => {
    expect(() => validateProductDesignStore({ version: 2, rows: [] })).toThrow();
    expect(() => validateProductDesignStore({ version: 1, rows: [{ key: "a", sku: item.sku, draft: { ...draft, sizes: ["unknown"] } }] })).toThrow();
  });
});

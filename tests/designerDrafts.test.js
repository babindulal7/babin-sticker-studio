import { describe, it, expect } from "vitest";
import { sharedDesign, appendDesignerDrafts } from "../src/utils/designerDrafts.js";

const a = { id: "a", sku: "CAM-A-01", name: "Camera A", category: "Camera", quantity: 1 };
const b = { id: "b", sku: "LEN-B-01", name: "Lens B", category: "Lens", quantity: 1 };
const draft = { sizes: ["t3"], quantity: 1, options: { theme: "light", codeType: "qr" } };

describe("selected product drafts", () => {
  it("copies style and sizes but not quantities, numbering or custom URLs", () => {
    const result = sharedDesign(
      {
        ...draft,
        quantity: 4,
        numbered: true,
        options: { qrConfig: { mode: "custom-url", customUrl: "https://example.com" } },
      },
      { quantity: 2 }
    );
    expect(result.quantity).toBe(2);
    expect(result.numbered).toBe(false);
    expect(result.options.qrConfig.mode).toBe("dual-purpose");
    expect(result.options.qrConfig.customUrl).toBe("");
  });
  it("queues two independent identities with their individual options", () => {
    const drafts = new Map([
      ["a", draft],
      ["b", { ...draft, sizes: ["t2x"], options: { theme: "dark", codeType: "qr" } }],
    ]);
    const result = appendDesignerDrafts([], [a, b], drafts, [a, b]);
    expect(result.added).toBe(2);
    expect(result.queue.map((line) => [line.item.sku, line.templateId, line.options.theme])).toEqual([
      [a.sku, "t3", "light"],
      [b.sku, "t2x", "dark"],
    ]);
  });
  it("refuses a missing or unsafe draft without changing the original queue", () => {
    const queue = [];
    expect(() => appendDesignerDrafts(queue, [a, b], new Map([["a", draft]]), [a, b])).toThrow(/Save or apply/);
    expect(queue).toEqual([]);
    expect(() => appendDesignerDrafts(queue, [a], new Map([["a", { ...draft, numbered: true }]]), [a])).toThrow(
      /individually/
    );
    expect(queue).toEqual([]);
  });
});

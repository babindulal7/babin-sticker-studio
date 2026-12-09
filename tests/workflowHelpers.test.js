import { describe, it, expect } from "vitest";
import {
  SIZE_GROUPS,
  MORE_TEMPLATE_IDS,
  TEMPLATE_IDS,
  TEMPLATES,
  labelCountFor,
  parseContents,
  makeSequencedSku,
  parseSkuSeed,
} from "../src/config/tokens.js";

describe("size groups", () => {
  it("covers every template exactly once between groups and the More list", () => {
    const grouped = SIZE_GROUPS.map((g) => g.templateId);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect([...grouped, ...MORE_TEMPLATE_IDS].sort()).toEqual([...TEMPLATE_IDS].sort());
  });

  it("only points at real templates", () => {
    SIZE_GROUPS.forEach((g) => expect(TEMPLATES[g.templateId]).toBeTruthy());
  });
});

describe("labelCountFor (one label per unit owned)", () => {
  it("defaults to one label", () => {
    expect(labelCountFor({})).toBe(1);
    expect(labelCountFor({ quantity: 0 })).toBe(1);
    expect(labelCountFor({ quantity: "abc" })).toBe(1);
  });

  it("uses the quantity when it is a number", () => {
    expect(labelCountFor({ quantity: 3 })).toBe(3);
    expect(labelCountFor({ quantity: "2" })).toBe(2);
  });
});

describe("parseContents (Flight Case labels)", () => {
  it("returns nothing for empty text", () => {
    expect(parseContents("")).toEqual([]);
    expect(parseContents(undefined)).toEqual([]);
  });

  it("trims lines and drops blanks", () => {
    expect(parseContents("  2 x battery \n\n1 x charger\r\n")).toEqual(["2 x battery", "1 x charger"]);
  });

  it("shows at most three lines and says how many are left", () => {
    expect(parseContents("a\nb\nc\nd\ne")).toEqual(["a", "b", "+3 more"]);
  });
});

describe("numbered copies", () => {
  it("numbers each unit from the SKU's own number", () => {
    const cfg = { enabled: true };
    expect(makeSequencedSku("CAM-FX3-01", cfg, 0)).toBe("CAM-FX3-01");
    expect(makeSequencedSku("CAM-FX3-01", cfg, 1)).toBe("CAM-FX3-02");
  });

  it("does not number when copies are not numbered", () => {
    expect(makeSequencedSku("CAM-FX3-01", { enabled: false }, 1)).toBe("CAM-FX3-01");
  });

  it("never counts up a model number at the end of the SKU", () => {
    const cfg = { enabled: true };
    const copies = (sku) => [0, 1].map((i) => makeSequencedSku(sku, cfg, i));
    expect(copies("LNS-SIG-2470")).toEqual(["LNS-SIG-2470-01", "LNS-SIG-2470-02"]);
    expect(copies("A7S3")).toEqual(["A7S3-01", "A7S3-02"]);
    expect(copies("LGT-APU-MC8")).toEqual(["LGT-APU-MC8-01", "LGT-APU-MC8-02"]);
    expect(copies("CAB-DTAP-USBC")).toEqual(["CAB-DTAP-USBC-01", "CAB-DTAP-USBC-02"]);
  });

  it("counts up a zero-padded unit number after a separator", () => {
    const cfg = { enabled: true };
    expect(makeSequencedSku("KIT_001", cfg, 1)).toBe("KIT_002");
    expect(makeSequencedSku("CAM-FX3-09", cfg, 1)).toBe("CAM-FX3-10");
    expect(parseSkuSeed("LNS-SIG-2470")).toBe(null);
    expect(parseSkuSeed("CAM-FX3-01")).toEqual({ prefix: "CAM-FX3-", start: 1, pad: 2 });
  });
});

import { describe, it, expect } from "vitest";
import { TEMPLATES, TEMPLATE_IDS, qrSizeMm } from "../src/config/tokens.js";
import { LABEL_LENGTH_LIMIT_MM, ROLL_WIDTH_LIMIT_MM } from "../src/utils/mediaProfiles.js";
import { MIN_QR_MODULE_MM } from "../src/utils/jobPlanner.js";
import {
  CUSTOM_SHAPES,
  codeSizeCheck,
  customQrOuterMm,
  customQrSizeMm,
  defaultSafeInsetMm,
  parseMm,
  safeAreaMm,
  validateCustomSize,
} from "../src/utils/customDimensions.js";

// Templates that follow the general code rule. t1 (micro tag, no frame) keeps its own layout.
const GENERAL_RULE_TEMPLATES = ["t1l", "t2", "t2x", "t2l", "t2m", "t3", "t4"];

describe("parseMm", () => {
  it("passes finite numbers through", () => {
    expect(parseMm(45)).toBe(45);
    expect(parseMm(0)).toBe(0);
    expect(parseMm(-3)).toBe(-3);
  });

  it("reads typed numbers with or without a decimal part", () => {
    expect(parseMm(" 45.5 ")).toBe(45.5);
    expect(parseMm("45.")).toBe(45);
    expect(parseMm(".5")).toBe(0.5);
    expect(parseMm("-3")).toBe(-3);
  });

  it("gives null for blank, text and non-finite values", () => {
    for (const raw of ["", "abc", "45mm", "1,5", null, undefined, NaN, Infinity]) {
      expect(parseMm(raw)).toBeNull();
    }
  });
});

describe("validateCustomSize", () => {
  it("accepts a size inside the roll limits and returns the numbers", () => {
    const r = validateCustomSize({ w: 45, h: 25 });
    expect(r.ok).toBe(true);
    expect(r.errors).toHaveLength(0);
    expect(r.size).toEqual({ shape: "rect", w: 45, h: 25, radius: 0 });
  });

  it("accepts every existing sticker and text template size that a roll can carry", () => {
    // 150 x 70 mm is wider than the 120 mm roll limit. It is a preset printed on sheets, not a custom size, so the
    // custom roll limit does not apply to it; the print plan warns about it on a roll. Nothing else may be excepted.
    const wider = TEMPLATE_IDS.filter((id) => TEMPLATES[id].w > ROLL_WIDTH_LIMIT_MM[1]);
    expect(wider).toEqual(["t15070"]);
    for (const id of TEMPLATE_IDS.filter((x) => !wider.includes(x))) {
      const t = TEMPLATES[id];
      expect(validateCustomSize({ w: t.w, h: t.h }).ok).toBe(true);
    }
  });

  it("holds the width to the roll width limits", () => {
    expect(validateCustomSize({ w: ROLL_WIDTH_LIMIT_MM[0], h: 25 }).ok).toBe(true);
    expect(validateCustomSize({ w: ROLL_WIDTH_LIMIT_MM[1], h: 25 }).ok).toBe(true);
    const low = validateCustomSize({ w: 19.9, h: 25 });
    expect(low.ok).toBe(false);
    expect(low.errors).toContain("Width must be from 20 to 120 mm.");
    expect(validateCustomSize({ w: 120.1, h: 25 }).errors).toContain("Width must be from 20 to 120 mm.");
  });

  it("holds the height to the label length limits", () => {
    expect(validateCustomSize({ w: 45, h: LABEL_LENGTH_LIMIT_MM[0] }).ok).toBe(true);
    expect(validateCustomSize({ w: 45, h: LABEL_LENGTH_LIMIT_MM[1] }).ok).toBe(true);
    expect(validateCustomSize({ w: 45, h: 4.9 }).errors).toContain("Height must be from 5 to 300 mm.");
    expect(validateCustomSize({ w: 45, h: 300.1 }).errors).toContain("Height must be from 5 to 300 mm.");
  });

  it("blocks blank and non-numeric dimensions", () => {
    const blank = validateCustomSize({ w: "", h: 25 });
    expect(blank.ok).toBe(false);
    expect(blank.errors).toContain("Width must be a number of mm.");
    expect(validateCustomSize({ w: 45, h: "tall" }).errors).toContain("Height must be a number of mm.");
    expect(validateCustomSize({}).errors).toHaveLength(2);
  });

  it("reads typed numbers into numbers", () => {
    const r = validateCustomSize({ w: "45", h: "25.5" });
    expect(r.ok).toBe(true);
    expect(r.size.w).toBe(45);
    expect(r.size.h).toBe(25.5);
  });

  it("rejects an unknown shape", () => {
    expect(validateCustomSize({ shape: "hexagon", w: 45, h: 25 }).ok).toBe(false);
  });

  it("needs a corner radius above 0 on a rounded rectangle", () => {
    expect(validateCustomSize({ shape: "rounded", w: 45, h: 25 }).errors).toContain(
      "A rounded rectangle needs a corner radius above 0 mm."
    );
    expect(validateCustomSize({ shape: "rounded", w: 45, h: 25, radius: 0 }).ok).toBe(false);
    expect(validateCustomSize({ shape: "rounded", w: 45, h: 25, radius: 3 }).size).toEqual({
      shape: "rounded",
      w: 45,
      h: 25,
      radius: 3,
    });
  });

  it("caps the corner radius at half the shorter side", () => {
    expect(validateCustomSize({ shape: "rounded", w: 45, h: 25, radius: 12.5 }).ok).toBe(true);
    expect(validateCustomSize({ shape: "rounded", w: 45, h: 25, radius: 12.6 }).errors).toContain(
      "Corner radius must be at most 12.5 mm, half the shorter side."
    );
  });

  it("gives only a rounded rectangle corners", () => {
    expect(validateCustomSize({ shape: "rect", w: 45, h: 25, radius: 2 }).errors).toContain(
      "Only a rounded rectangle can have rounded corners."
    );
    expect(validateCustomSize({ shape: "cable", w: 98, h: 15, radius: 2 }).ok).toBe(false);
    expect(validateCustomSize({ shape: "rect", w: 45, h: 25, radius: "" }).ok).toBe(true);
  });

  it("accepts the cable flag shape", () => {
    expect(CUSTOM_SHAPES).toEqual(["rect", "rounded", "cable"]);
    expect(validateCustomSize({ shape: "cable", w: 98, h: 15 }).ok).toBe(true);
  });

  it("rejects a corner radius that is not a number", () => {
    expect(validateCustomSize({ shape: "rounded", w: 45, h: 25, radius: "round" }).errors).toContain(
      "Corner radius must be a number of mm."
    );
  });
});

describe("code width matches qrSizeMm for the templates", () => {
  for (const id of GENERAL_RULE_TEMPLATES) {
    it(`matches ${id} in every theme and content setting`, () => {
      const t = TEMPLATES[id];
      for (const opts of [{}, { theme: "dark" }, { theme: "warning", hasContents: true }, { hasContents: true }]) {
        expect(customQrSizeMm({ w: t.w, h: t.h, ...opts })).toBeCloseTo(qrSizeMm(id, opts), 9);
      }
    });
  }

  it("matches the cable flag tc in every theme", () => {
    const t = TEMPLATES.tc;
    for (const theme of ["light", "dark", "warning"]) {
      expect(customQrSizeMm({ w: t.w, h: t.h, shape: "cable", theme })).toBeCloseTo(qrSizeMm("tc", { theme }), 9);
    }
  });

  it("gives a rounded rectangle the same code box as a rectangle", () => {
    expect(customQrOuterMm({ w: 45, h: 25, shape: "rounded" })).toBe(customQrOuterMm({ w: 45, h: 25 }));
  });

  it("gives a 45 x 25 mm label a 14.1 mm code", () => {
    expect(customQrSizeMm({ w: 45, h: 25 })).toBeCloseTo(14.1, 9);
  });
});

describe("customQrOuterMm", () => {
  it("fits the code inside the label padding", () => {
    expect(customQrOuterMm({ w: 100, h: 45 })).toBeCloseTo(37, 9);
    expect(customQrOuterMm({ w: 100, h: 45, hasContents: true })).toBeCloseTo(39, 9);
  });

  it("caps the code by width on a small label", () => {
    // 38 mm wide: 0.38 of the width (14.44 mm) is less than the 16 mm left inside the padding.
    expect(customQrOuterMm({ w: 38, h: 19 })).toBeCloseTo(14.44, 9);
  });

  it("keeps the cable flag 3 mm less than its height", () => {
    expect(customQrOuterMm({ w: 98, h: 15, shape: "cable" })).toBe(12);
  });
});

describe("safe areas", () => {
  it("steps the default inset up with the label height", () => {
    expect(defaultSafeInsetMm(5)).toBe(1);
    expect(defaultSafeInsetMm(10)).toBe(1);
    expect(defaultSafeInsetMm(15)).toBe(1.6);
    expect(defaultSafeInsetMm(19)).toBe(1.6);
    expect(defaultSafeInsetMm(25)).toBe(2.5);
    expect(defaultSafeInsetMm(30)).toBe(2.5);
    expect(defaultSafeInsetMm(45)).toBe(4);
    expect(defaultSafeInsetMm(300)).toBe(4);
  });

  it("never gives less inset than an existing template's safe guide", () => {
    for (const id of TEMPLATE_IDS) {
      expect(defaultSafeInsetMm(TEMPLATES[id].h)).toBeGreaterThanOrEqual(TEMPLATES[id].safe);
    }
  });

  it("insets the safe area from every edge", () => {
    expect(safeAreaMm({ w: 45, h: 25 })).toEqual({
      inset: 2.5,
      x: 2.5,
      y: 2.5,
      w: 40,
      h: 20,
      radius: 0,
    });
  });

  it("drops the corner radius by the inset on a rounded label", () => {
    expect(safeAreaMm({ w: 50, h: 20, shape: "rounded", radius: 6 })).toEqual({
      inset: 2.5,
      x: 2.5,
      y: 2.5,
      w: 45,
      h: 15,
      radius: 3.5,
    });
  });

  it("keeps a square safe corner when the radius is inside the inset", () => {
    expect(safeAreaMm({ w: 50, h: 20, shape: "rounded", radius: 2 }).radius).toBe(0);
  });

  it("ignores a radius on a plain rectangle", () => {
    expect(safeAreaMm({ w: 50, h: 20, shape: "rect", radius: 6 }).radius).toBe(0);
  });

  it("never gives a negative safe area", () => {
    expect(safeAreaMm({ w: 1, h: 1 }).w).toBe(0);
  });
});

describe("codeSizeCheck", () => {
  it("passes a label with room for its code", () => {
    const r = codeSizeCheck({ w: 45, h: 25, text: "BAB-0001" });
    expect(r.ok).toBe(true);
    expect(r.warnings).toHaveLength(0);
    expect(r.version).toBe(1);
    expect(r.moduleMm).toBeCloseTo(r.qrMm / 21, 9);
  });

  it("passes a sheet code whose squares clear the sheet minimum", () => {
    // 30 x 12 mm: the code is 6.8 mm, so its 21 squares are about 0.324 mm wide.
    const r = codeSizeCheck({ w: 30, h: 12, text: "BAB-0001", paperSize: "A4" });
    expect(r.qrMm).toBeCloseTo(6.8, 9);
    expect(r.minModuleMm).toBe(MIN_QR_MODULE_MM.sheet);
    expect(r.ok).toBe(true);
  });

  it("holds a roll to its stricter square size", () => {
    const roll = codeSizeCheck({ w: 30, h: 12, text: "BAB-0001", paperSize: "Roll" });
    expect(roll.minModuleMm).toBe(MIN_QR_MODULE_MM.Roll);
    expect(roll.ok).toBe(false);
    expect(roll.warnings.some((m) => m.includes("0.375 mm minimum"))).toBe(true);
  });

  it("reports no room for a code on a label too short to hold one", () => {
    const r = codeSizeCheck({ w: 20, h: 5, text: "BAB-0001" });
    expect(r.qrMm).toBe(0);
    expect(r.ok).toBe(false);
    expect(r.warnings).toContain("There is no room for a code at this size.");
  });

  it("warns when the text is too long for the largest code", () => {
    const r = codeSizeCheck({ w: 45, h: 25, text: "x".repeat(300) });
    expect(r.version).toBe(11);
    expect(r.ok).toBe(false);
    expect(r.warnings.some((m) => m.includes("more text"))).toBe(true);
  });

  it("reads blank text as the smallest code", () => {
    expect(codeSizeCheck({ w: 45, h: 25 }).version).toBe(1);
  });
});

describe("existing templates", () => {
  it("keeps the nine sticker sizes and the two text-only tags", () => {
    // The 11 shared sizes come first, unchanged. The three shapes are Studio-only and listed after them.
    // The owner-approved presets (wave 3B) are appended after the shapes, in the order of the audit brief.
    expect(TEMPLATE_IDS.slice(0, 11)).toEqual(["t1", "t1l", "t2", "t2x", "t2l", "tc", "t2m", "t3", "t4", "tp", "tq"]);
    expect(TEMPLATE_IDS.slice(11)).toEqual([
      "tsq",
      "tcr",
      "tov",
      "t5025",
      "t5030",
      "t6020",
      "t7550",
      "t10060",
      "t10040",
      "tcr40",
      "tcr50",
      "tsq20",
      "tsq25",
      "t3020",
      "t4025",
      "t15070",
      "tcr20",
      "tcr25",
    ]);
    const sizes = {
      t1: [32, 10],
      t1l: [45, 15],
      t2: [38, 19],
      t2x: [51, 25],
      t2l: [45, 25],
      t2m: [62, 29],
      t3: [70, 30],
      t4: [100, 45],
      tc: [98, 15],
      tp: [32, 10],
      tq: [51, 25],
      tsq: [40, 40],
      tcr: [30, 30],
      tov: [51, 25],
    };
    for (const [id, [w, h]] of Object.entries(sizes)) {
      expect(TEMPLATES[id].w).toBe(w);
      expect(TEMPLATES[id].h).toBe(h);
    }
  });
});

// The roll length a roll job uses (an estimate), and the resolution a roll's size check is made at.
import { describe, it, expect } from "vitest";
import { estimateRollLengthMm, planJob, rollLengthText } from "../src/utils/jobPlanner.js";
import { loadedRollDpi, normalizeMediaStore } from "../src/utils/mediaProfiles.js";
import { codeSizeCheck } from "../src/utils/customDimensions.js";
import { TEMPLATES } from "../src/config/tokens.js";

const page = (...heights) => ({ items: heights.map((h) => ({ h })) });

describe("the roll length estimate", () => {
  it("adds each label's length, and the stock's gap between labels", () => {
    expect(estimateRollLengthMm([page(29), page(29), page(29)], 3)).toBe(93);
  });

  it("counts no gap when the stock sets none, and nothing for a roll with no labels", () => {
    expect(estimateRollLengthMm([page(29), page(29), page(29)], null)).toBe(87);
    expect(estimateRollLengthMm([], 3)).toBe(0);
  });

  it("takes each label's own length when the labels differ, and keeps the gap for an empty page", () => {
    expect(estimateRollLengthMm([page(25), page(15)], 2)).toBe(42);
    expect(estimateRollLengthMm([{ items: [] }, page(10)], 2)).toBe(12);
  });

  it("is in millimetres under a metre, and in metres from there", () => {
    expect(rollLengthText(93)).toBe("93 mm");
    expect(rollLengthText(999.4)).toBe("999 mm");
    expect(rollLengthText(999.6)).toBe("1.00 m");
    expect(rollLengthText(1000)).toBe("1.00 m");
    expect(rollLengthText(2500)).toBe("2.50 m");
  });

  it("is set on a roll job, from the labels and the loaded stock's gap, and is null for a sheet", () => {
    const t3 = TEMPLATES.t3;
    const queue = [
      {
        item: { id: "a", sku: "ROLL-A", name: "Roll sample" },
        templateId: "t3",
        qty: 2,
        sequenceConfig: { enabled: false },
        options: {},
      },
    ];
    const roll = {
      id: "roll-gap",
      name: "Roll with gap",
      family: "thermal",
      paper: "Roll",
      geometry: "continuous",
      gapMm: 3,
    };
    const plan = planJob(queue, { paperSize: "Roll", media: roll });
    expect(plan.rollLengthMm).toBe(2 * t3.h + 3);
    expect(planJob(queue, { paperSize: "A4" }).rollLengthMm).toBeNull();
  });

  it("uses a die-cut stock's label length, not the template height, for a die-cut roll", () => {
    // The 62 x 29 mm template against a 29.04 mm die-cut stock (within the 0.05 mm stock tolerance): two labels, 3 mm apart.
    const queue = [
      {
        item: { id: "a", sku: "ROLL-A", name: "Roll sample" },
        templateId: "t2m",
        qty: 2,
        sequenceConfig: { enabled: false },
        options: {},
      },
    ];
    const diecut = {
      id: "roll-diecut",
      name: "Die-cut 62 x 29",
      family: "thermal",
      paper: "Roll",
      geometry: "die_cut",
      rollWidthMm: 62,
      labelLengthMm: 29.04,
      gapMm: 3,
    };
    // 2 x 29.04 + 3 = 61.08, shown to 0.1 mm. The template height would give 61.
    expect(planJob(queue, { paperSize: "Roll", media: diecut }).rollLengthMm).toBe(61.1);
  });
});

describe("the resolution a roll is checked at", () => {
  const queue = [
    {
      item: { id: "a", sku: "ROLL-A", name: "Roll sample" },
      templateId: "t3",
      qty: 1,
      sequenceConfig: { enabled: false },
      options: {},
    },
  ];
  const roll = (extra = {}) => ({
    id: "roll-r",
    name: "Roll",
    family: "thermal",
    paper: "Roll",
    geometry: "continuous",
    gapMm: 2,
    ...extra,
  });

  it("is the dpi of the thermal roll stock loaded, and null when that stock sets none", () => {
    const store = normalizeMediaStore({
      profiles: [{ id: "roll-300", name: "Roll at 300", family: "thermal", geometry: "continuous", dpi: 300 }],
      active: { "thermal:Roll": "roll-300" },
    });
    expect(loadedRollDpi(store)).toBe(300);
    expect(loadedRollDpi(normalizeMediaStore({}))).toBeNull();
    expect(loadedRollDpi(null)).toBeNull();
  });

  it("reads the loaded stock, not the first one saved for rolls", () => {
    const unsetFirst = normalizeMediaStore({
      profiles: [
        { id: "roll-plain", name: "Roll plain", family: "thermal", geometry: "continuous" },
        { id: "roll-300", name: "Roll at 300", family: "thermal", geometry: "continuous", dpi: 300 },
      ],
      active: { "thermal:Roll": "roll-300" },
    });
    expect(loadedRollDpi(unsetFirst)).toBe(300);
    const setFirst = normalizeMediaStore({
      profiles: [
        { id: "roll-300", name: "Roll at 300", family: "thermal", geometry: "continuous", dpi: 300 },
        { id: "roll-plain", name: "Roll plain", family: "thermal", geometry: "continuous" },
      ],
      active: { "thermal:Roll": "roll-plain" },
    });
    expect(loadedRollDpi(setFirst)).toBeNull();
  });

  it("checks a roll's codes at the loaded stock's resolution, then the caller's, then none", () => {
    expect(planJob(queue, { paperSize: "Roll", media: roll({ dpi: 300 }), rollDpi: 203 }).rollDpi).toBe(300);
    expect(planJob(queue, { paperSize: "Roll", media: roll(), rollDpi: 300 }).rollDpi).toBe(300);
    expect(planJob(queue, { paperSize: "Roll", media: roll() }).rollDpi).toBeNull();
    expect(planJob(queue, { paperSize: "Roll", media: roll({ dpi: 0 }), rollDpi: 300 }).rollDpi).toBe(300);
    expect(planJob(queue, { paperSize: "A4", rollDpi: 300 }).rollDpi).toBeNull();
  });

  it("sets the smallest module of a roll's size check by that dpi, not by a fixed figure", () => {
    const at = (dpi) => codeSizeCheck({ w: 70, h: 30, text: "CAM-FX3-01", paperSize: "Roll", dpi }).minModuleMm;
    expect(at(300)).toBe(0.254);
    expect(at(203)).toBe(0.375);
    expect(at(null)).toBe(0.375);
  });
});

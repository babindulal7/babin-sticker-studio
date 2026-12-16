import { describe, it, expect } from "vitest";
import {
  MEDIA_SCHEMA,
  presetMediaProfiles,
  mediaSlot,
  slotFor,
  validateMediaProfile,
  normalizeMediaProfile,
  normalizeMediaStore,
  profilesForSlot,
  activeMediaFor,
  setActiveMedia,
  upsertMediaProfile,
  newVersionOf,
  duplicateMediaProfile,
  describeMedia,
  cutterSpacingFor,
  stockProblemFor,
  checkLabelsForStock,
  loadMediaProfiles,
  saveMediaProfiles,
} from "../src/utils/mediaProfiles.js";
import { cutterSpacing } from "../src/utils/cutterUtils.js";
import { STORE_KEYS, TEMPLATES } from "../src/config/tokens.js";

const preset = (id) => presetMediaProfiles().find((p) => p.id === id);
const dieCut = () => preset("media-thermal-62x29-die-cut");
const rollContinuous = () => preset("media-thermal-continuous");
const inkjetA4 = () => preset("media-inkjet-a4");
const vinylA4 = () => preset("media-vinyl-a4");

function memoryStore(initial = {}) {
  const data = {};
  for (const [key, value] of Object.entries(initial)) data[key] = JSON.stringify(value);
  return {
    data,
    load: async (key) => (key in data ? JSON.parse(data[key]) : null),
    save: async (key, value) => {
      data[key] = JSON.stringify(value);
      return { ok: true };
    },
  };
}

describe("stock presets", () => {
  it("ships one valid stock per sheet paper and printing family, and two for the roll", () => {
    const presets = presetMediaProfiles();
    expect(presets.map((p) => p.id)).toEqual([
      "media-inkjet-a4",
      "media-inkjet-a3",
      "media-inkjet-letter",
      "media-vinyl-a4",
      "media-vinyl-a3",
      "media-vinyl-letter",
      "media-thermal-continuous",
      "media-thermal-62x29-die-cut",
    ]);
    presets.forEach((p) => expect(validateMediaProfile(p)).toEqual([]));
  });

  it("keeps the margin and gap sheets have always used", () => {
    expect(inkjetA4()).toMatchObject({ family: "inkjet", paper: "A4", marginMm: 5, gapMm: 1.5 });
  });

  it("files each stock under one slot per paper and printing family, and one for the roll", () => {
    expect(slotFor("A4", false)).toBe("inkjet:A4");
    expect(slotFor("A3", false)).toBe("inkjet:A3");
    expect(slotFor("A3", true)).toBe("vinyl:A3");
    expect(slotFor("Letter", false)).toBe("inkjet:Letter");
    expect(slotFor("A4", true)).toBe("vinyl:A4");
    expect(slotFor("Letter", true)).toBe("vinyl:Letter");
    expect(slotFor("Roll", true)).toBe("thermal:Roll");
    expect(mediaSlot(dieCut())).toBe("thermal:Roll");
    expect(profilesForSlot(normalizeMediaStore(null), "thermal:Roll").map((p) => p.id)).toEqual([
      "media-thermal-continuous",
      "media-thermal-62x29-die-cut",
    ]);
  });
});

describe("validating a stock profile", () => {
  it("needs a name and a known family", () => {
    expect(validateMediaProfile({ ...inkjetA4(), name: "   " }).join(" ")).toContain("name");
    expect(validateMediaProfile({ ...inkjetA4(), family: "laser" }).join(" ")).toContain("inkjet sheet");
  });

  it("limits sheet papers to A4, A3 and US Letter", () => {
    expect(validateMediaProfile({ ...inkjetA4(), paper: "Roll" }).join(" ")).toContain("A4, A3 or US Letter");
  });

  it("rejects out-of-range margins and gaps, and accepts blanks", () => {
    expect(validateMediaProfile({ ...inkjetA4(), marginMm: 25 }).join(" ")).toContain("Margin");
    expect(validateMediaProfile({ ...inkjetA4(), gapMm: -1 }).join(" ")).toContain("Gap between labels");
    expect(validateMediaProfile({ ...inkjetA4(), marginMm: null, gapMm: null })).toEqual([]);
  });

  it("requires a label width and length for die-cut labels", () => {
    const errors = validateMediaProfile({
      ...dieCut(),
      rollWidthMm: null,
      labelLengthMm: null,
    }).join(" ");
    expect(errors).toContain("label width");
    expect(errors).toContain("label length");
  });

  it("limits the roll width when one is set, and accepts any width when it is blank", () => {
    expect(validateMediaProfile({ ...rollContinuous(), rollWidthMm: 500 }).join(" ")).toContain("Roll width");
    expect(validateMediaProfile({ ...rollContinuous(), rollWidthMm: null })).toEqual([]);
    expect(validateMediaProfile({ ...rollContinuous(), rollWidthMm: 62 })).toEqual([]);
  });
});

describe("reading saved stock data", () => {
  it("drops the fields that do not apply to the stock's family", () => {
    const sheet = normalizeMediaProfile({
      ...inkjetA4(),
      bleedMm: 1,
      rollWidthMm: 62,
      geometry: "die_cut",
    });
    expect(sheet).toMatchObject({ bleedMm: null, rollWidthMm: null, geometry: null });
    const roll = normalizeMediaProfile({ ...rollContinuous(), labelLengthMm: 29, marginMm: 5 });
    expect(roll).toMatchObject({ labelLengthMm: null, marginMm: null, paper: "Roll" });
    const vinyl = normalizeMediaProfile({ ...vinylA4(), marginMm: 3, bleedMm: 1.5 });
    expect(vinyl).toMatchObject({ marginMm: null, bleedMm: 1.5 });
  });

  it("throws away broken profiles and keeps the rest", () => {
    expect(normalizeMediaProfile(null)).toBe(null);
    expect(normalizeMediaProfile({ ...inkjetA4(), id: "" })).toBe(null);
    expect(normalizeMediaProfile({ ...inkjetA4(), marginMm: "five" })).toBe(null);
    const store = normalizeMediaStore({
      profiles: [
        { id: "bad", name: "", family: "inkjet", paper: "A4" },
        { ...inkjetA4(), id: "mine", name: "My sheet" },
      ],
    });
    const ids = store.profiles.map((p) => p.id);
    expect(ids).toContain("mine");
    expect(ids).not.toContain("bad");
  });

  it("puts back any preset that is missing, so every paper always has a stock", () => {
    const store = normalizeMediaStore({ profiles: [{ ...inkjetA4(), name: "Edited sheet" }] });
    expect(store.profiles.find((p) => p.id === "media-inkjet-a4").name).toBe("Edited sheet");
    expect(store.profiles.some((p) => p.id === "media-thermal-62x29-die-cut")).toBe(true);
  });

  it("ignores a chosen stock that points at another paper's stock", () => {
    const store = normalizeMediaStore({
      active: {
        "inkjet:A4": "media-thermal-62x29-die-cut",
        "thermal:Roll": "media-thermal-62x29-die-cut",
      },
    });
    expect(activeMediaFor(store, "inkjet:A4").id).toBe("media-inkjet-a4");
    expect(activeMediaFor(store, "thermal:Roll").id).toBe("media-thermal-62x29-die-cut");
  });

  it("uses the first stock for a paper when none has been chosen", () => {
    expect(activeMediaFor(normalizeMediaStore(null), "inkjet:A4").id).toBe("media-inkjet-a4");
    expect(activeMediaFor(normalizeMediaStore(null), "thermal:Roll").id).toBe("media-thermal-continuous");
  });
});

describe("choosing and saving stock", () => {
  it("chooses a stock for the paper in use, and refuses one for another paper", () => {
    const store = normalizeMediaStore(null);
    const picked = setActiveMedia(store, "thermal:Roll", "media-thermal-62x29-die-cut");
    expect(activeMediaFor(picked, "thermal:Roll").name).toMatch(/die-cut/);
    expect(() => setActiveMedia(store, "thermal:Roll", "media-inkjet-a4")).toThrow(/not for this paper/);
  });

  it("saves a valid profile as the chosen one and refuses an invalid one", () => {
    const store = normalizeMediaStore(null);
    const custom = duplicateMediaProfile(inkjetA4(), "Matte sticker sheet, A4", new Date("2026-12-09T10:00:00Z"));
    const next = upsertMediaProfile(store, { ...custom, marginMm: 4 });
    expect(activeMediaFor(next, "inkjet:A4").name).toBe("Matte sticker sheet, A4");
    expect(() => upsertMediaProfile(store, { ...custom, gapMm: 99 })).toThrow(/Gap between labels/);
  });

  it("makes a changed profile its next version, and starts a copy again at version 1", () => {
    const now = new Date("2026-12-09T10:00:00Z");
    const changed = newVersionOf({ ...inkjetA4(), version: 2 }, now);
    expect(changed).toMatchObject({ version: 3, updatedAt: "2026-12-09T10:00:00.000Z" });
    const copy = duplicateMediaProfile(inkjetA4(), "Copy", now);
    expect(copy.id).not.toBe("media-inkjet-a4");
    expect(copy).toMatchObject({ version: 1, name: "Copy" });
  });

  it("describes each kind of stock in plain words", () => {
    expect(describeMedia(inkjetA4())).toContain("Margin 5 mm, gap 1.5 mm");
    expect(describeMedia(dieCut())).toContain("die-cut 62 x 29 mm");
    expect(describeMedia(vinylA4())).toContain("gap from Settings");
  });

  it("saves under its own storage key and loads it back", async () => {
    const mem = memoryStore();
    const empty = await loadMediaProfiles(mem.load);
    expect(empty.profiles).toHaveLength(8);
    expect(empty.schema).toBe(MEDIA_SCHEMA);
    await saveMediaProfiles(upsertMediaProfile(empty, { ...dieCut(), name: "Roll on the shelf" }), mem.save);
    expect(Object.keys(mem.data)).toEqual([STORE_KEYS.mediaProfiles]);
    const loaded = await loadMediaProfiles(mem.load);
    expect(activeMediaFor(loaded, "thermal:Roll").name).toBe("Roll on the shelf");
  });
});

describe("cutter geometry for vinyl stock", () => {
  it("uses the Settings values until a vinyl stock sets its own", () => {
    expect(cutterSpacingFor({}, vinylA4())).toEqual(cutterSpacing({}));
    const settings = { cutterBleedMm: 1.5, cutterGapMm: 1 };
    expect(cutterSpacingFor(settings, vinylA4())).toEqual(cutterSpacing(settings));
  });

  it("widens the gap and margin with the bleed when a stock sets its bleed", () => {
    const spacing = cutterSpacingFor({}, { ...vinylA4(), bleedMm: 2 });
    expect(spacing.bleed).toBe(2);
    expect(spacing.gap).toBeGreaterThanOrEqual(4);
    expect(spacing.margin).toBe(12);
  });

  it("never lets a gap fall below two bleeds", () => {
    expect(cutterSpacingFor({}, { ...vinylA4(), gapMm: 0.5 }).gap).toBe(2);
  });

  it("leaves sheets and rolls on their Settings", () => {
    expect(cutterSpacingFor({}, inkjetA4())).toEqual(cutterSpacing({}));
    expect(cutterSpacingFor({}, null)).toEqual(cutterSpacing({}));
  });
});

describe("labels against the loaded stock", () => {
  const label = (sku, templateId) => ({ sku, templateId });

  it("accepts labels of the die-cut size, and holds the rest as separate groups", () => {
    expect(stockProblemFor(TEMPLATES.t2m, dieCut())).toBe(null);
    const check = checkLabelsForStock([label("A", "t2m"), label("B", "t1"), label("C", "t1")], dieCut());
    expect(check.ok).toBe(false);
    expect(check.groups).toHaveLength(1);
    expect(check.groups[0]).toMatchObject({ size: "32 x 10 mm", count: 2, skus: ["B", "C"] });
    expect(check.errors[0]).toContain("2 labels 32 x 10 mm (B, C)");
  });

  it("lets a continuous roll take any width until a width is set", () => {
    expect(stockProblemFor(TEMPLATES.t4, rollContinuous())).toBe(null);
    expect(stockProblemFor(TEMPLATES.t3, { ...rollContinuous(), rollWidthMm: 62 })).toContain(
      "wider than the loaded 62 mm roll"
    );
    expect(stockProblemFor(TEMPLATES.t1, { ...rollContinuous(), rollWidthMm: 62 })).toBe(null);
  });

  it("does not check sheets here, because the planner checks their fit", () => {
    expect(checkLabelsForStock([label("A", "t4")], inkjetA4())).toEqual({
      ok: true,
      errors: [],
      groups: [],
    });
  });

  it("throws when saving stock profiles reports { ok: false }", async () => {
    const store = normalizeMediaStore(null);
    await expect(saveMediaProfiles(store, async () => ({ ok: false, error: "QuotaExceededError" }))).rejects.toThrow(
      /QuotaExceededError/
    );
    await expect(saveMediaProfiles(store, async () => ({ ok: true }))).resolves.toMatchObject({ schema: MEDIA_SCHEMA });
  });
});

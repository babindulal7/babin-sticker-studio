// Stock profiles: what is loaded in the printer, saved by name. A profile says whether it is an
// inkjet sticker sheet, a vinyl print-and-cut sheet or a thermal roll; the paper; the margin and gap;
// the bleed for print-and-cut; and for a thermal roll whether labels run on continuously or are
// pre-cut (die-cut) and how wide and long they are. Printer and cutter corrections stay in
// calibration.js and cutterUtils.js; a profile only names the printer kind it runs on. Plain data
// and plain functions, no screen code, so it can be tested on its own.

import { STORE_KEYS, layoutTemplate } from "../config/tokens.js";
import { storeLoad, storeSave } from "./storage.js";
import { CUT_BLEED_MM, CUT_MARGIN_MM, MAX_CUT_BLEED_MM, MAX_CUT_GAP_MM, cutterSpacing } from "./cutterUtils.js";

export const MEDIA_SCHEMA = 1;
export const MEDIA_FAMILIES = ["inkjet", "vinyl", "thermal"];
export const SHEET_PAPERS = ["A4", "A3", "Letter"];
export const ROLL_GEOMETRIES = ["continuous", "die_cut"];
export const MARGIN_LIMIT_MM = [0, 20];
export const GAP_LIMIT_MM = [0, 10];
export const ROLL_WIDTH_LIMIT_MM = [20, 120];
export const LABEL_LENGTH_LIMIT_MM = [5, 300];
// ST-R03: a die-cut roll can carry labels side by side across its width (lanes). One across is the default and
// prints as before. The gap is the liner between two labels in a row; the whole row must fit the widest roll.
export const LANES_LIMIT = [1, 6];
export const LANE_GAP_LIMIT_MM = [0, 10];
// Print resolution of a thermal roll, in dots per inch, when it is known. Blank means not known.
export const DPI_LIMIT = [150, 600];
// The margin and gap a sheet uses when its profile leaves them blank.
export const SHEET_DEFAULT_MARGIN_MM = 5;
export const SHEET_DEFAULT_GAP_MM = 1.5;
// A label is on a die-cut stock when its size is within this many mm of the stock's labels.
export const STOCK_TOLERANCE_MM = 0.05;

const isUsableDpi = (v) => Number.isInteger(v) && inRange(v, DPI_LIMIT);
const NAME_LIMIT = 80;
const NOTES_LIMIT = 500;

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const inRange = (v, [min, max]) => isNum(v) && v >= min && v <= max;
const clampTo = (v, [min, max]) => Math.min(max, Math.max(min, v));
const orNull = (v) => (v === undefined || v === "" ? null : v);

export function newMediaProfileId() {
  return `media-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

// The shipped stocks. Each sheet paper has one of each printing family. The thermal roll has a
// continuous stock that takes any label, and a die-cut stock for the 62 x 29 mm standard roll label.
const PRESET_DEFS = [
  {
    id: "media-inkjet-a4",
    name: "Inkjet sticker sheet, A4",
    family: "inkjet",
    paper: "A4",
    marginMm: SHEET_DEFAULT_MARGIN_MM,
    gapMm: SHEET_DEFAULT_GAP_MM,
    notes: "Inkjet sticker sheet for the A4 printer.",
  },
  {
    id: "media-inkjet-a3",
    name: "Inkjet sticker sheet, A3",
    family: "inkjet",
    paper: "A3",
    marginMm: SHEET_DEFAULT_MARGIN_MM,
    gapMm: SHEET_DEFAULT_GAP_MM,
    notes: "Requires an A3-capable printer. Print a calibration sheet at actual size first.",
  },
  {
    id: "media-inkjet-letter",
    name: "Inkjet sticker sheet, US Letter",
    family: "inkjet",
    paper: "Letter",
    marginMm: SHEET_DEFAULT_MARGIN_MM,
    gapMm: SHEET_DEFAULT_GAP_MM,
    notes: "",
  },
  {
    id: "media-vinyl-a4",
    name: "Vinyl print-and-cut, A4",
    family: "vinyl",
    paper: "A4",
    notes: "Print-and-cut sheet with cutter marks. Bleed and gap come from Settings until a value is set here.",
  },
  {
    id: "media-vinyl-a3",
    name: "Vinyl print-and-cut, A3",
    family: "vinyl",
    paper: "A3",
    notes: "Requires A3-capable printer and cutter. Verify registration and cut geometry on scrap stock.",
  },
  {
    id: "media-vinyl-letter",
    name: "Vinyl print-and-cut, US Letter",
    family: "vinyl",
    paper: "Letter",
    notes: "Print-and-cut sheet with cutter marks. Bleed and gap come from Settings until a value is set here.",
  },
  {
    id: "media-thermal-continuous",
    name: "Thermal roll, continuous",
    family: "thermal",
    paper: "Roll",
    geometry: "continuous",
    notes: "Labels run on one after another. Any label width is accepted until a roll width is set.",
  },
  {
    id: "media-thermal-62x29-die-cut",
    name: "Thermal roll 62 x 29 mm, die-cut",
    family: "thermal",
    paper: "Roll",
    geometry: "die_cut",
    rollWidthMm: 62,
    labelLengthMm: 29,
    notes: "Pre-cut 62 x 29 mm labels. Other sizes are held until their own stock is chosen.",
  },
];

/** A profile with every field present, and the fields that do not apply to its family cleared. */
function shapeMedia(raw = {}) {
  const p = {
    id: typeof raw.id === "string" ? raw.id : "",
    name: typeof raw.name === "string" ? raw.name.trim() : "",
    family: raw.family,
    paper: raw.paper,
    marginMm: orNull(raw.marginMm),
    gapMm: orNull(raw.gapMm),
    bleedMm: orNull(raw.bleedMm),
    geometry: orNull(raw.geometry),
    rollWidthMm: orNull(raw.rollWidthMm),
    labelLengthMm: orNull(raw.labelLengthMm),
    lanes: raw.lanes == null || raw.lanes === "" ? 1 : raw.lanes,
    laneGapMm: orNull(raw.laneGapMm),
    dpi: orNull(raw.dpi),
    notes: typeof raw.notes === "string" ? raw.notes.slice(0, NOTES_LIMIT) : "",
    version: Number.isInteger(raw.version) && raw.version > 0 ? raw.version : 1,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null,
  };
  if (p.family === "thermal") {
    p.paper = "Roll";
    p.marginMm = null; // a roll has no margin: labels run across its full width
    p.bleedMm = null;
    if (p.geometry !== "die_cut") {
      p.labelLengthMm = null;
      p.lanes = 1;
    }
    if (p.lanes === 1) p.laneGapMm = null;
  } else {
    p.lanes = 1;
    p.laneGapMm = null;
    p.geometry = null;
    p.rollWidthMm = null;
    p.labelLengthMm = null;
    p.dpi = null; // only a thermal roll has a resolution that changes its labels
    if (p.family === "vinyl")
      p.marginMm = null; // a cutter sheet's margin follows its marks and bleed
    else p.bleedMm = null;
  }
  return p;
}

/**
 * The width of one row across a die-cut roll: every label in the row and the gaps between them, in mm.
 * One label across is the label's own width.
 */
export function rowWidthOf(p) {
  const lanes = Number.isInteger(p?.lanes) && p.lanes > 1 ? p.lanes : 1;
  const gap = lanes > 1 && Number.isFinite(p?.laneGapMm) ? p.laneGapMm : 0;
  return Math.round((lanes * p.rollWidthMm + (lanes - 1) * gap) * 1000) / 1000;
}

/** How many labels the loaded roll prints across, and the gap between them. One across is { count: 1, gapMm: 0 }. */
export function rollLanesOf(media) {
  if (!media || media.family !== "thermal" || media.geometry !== "die_cut") return { count: 1, gapMm: 0 };
  const count = Number.isInteger(media.lanes) && inRange(media.lanes, LANES_LIMIT) ? media.lanes : 1;
  if (count === 1) return { count: 1, gapMm: 0 };
  return { count, gapMm: inRange(media.laneGapMm, LANE_GAP_LIMIT_MM) ? media.laneGapMm : 0 };
}

/** The shipped stock profiles. Fresh objects each call, so callers may change them. */
export function presetMediaProfiles() {
  return PRESET_DEFS.map((def) => shapeMedia(def));
}

/** The slot a profile belongs to: one per paper and printing family, and one for rolls. */
export function mediaSlot(p) {
  return p.family === "thermal" ? "thermal:Roll" : `${p.family}:${p.paper}`;
}

/** The slot for the paper in use. Print-and-cut sheets are the ones printed with the cutter marks on. */
export function slotFor(paperSize, cutterOn = false) {
  if (paperSize === "Roll") return "thermal:Roll";
  return `${cutterOn ? "vinyl" : "inkjet"}:${SHEET_PAPERS.includes(paperSize) ? paperSize : "A4"}`;
}

/** One line on what a stock is, for the print screen. */
export function describeMedia(p) {
  if (!p) return "";
  if (p.family === "thermal") {
    const dpi = p.dpi != null ? ` ${p.dpi} dpi.` : "";
    if (p.geometry === "die_cut" && p.lanes > 1)
      return `Thermal roll, die-cut ${p.rollWidthMm} x ${p.labelLengthMm} mm labels, ${p.lanes} across with ${p.laneGapMm} mm between them.${dpi} Other sizes are held.`;
    if (p.geometry === "die_cut")
      return `Thermal roll, die-cut ${p.rollWidthMm} x ${p.labelLengthMm} mm labels.${dpi} Other sizes are held.`;
    return p.rollWidthMm != null
      ? `Thermal roll, continuous, ${p.rollWidthMm} mm wide.${dpi} Wider labels are held.`
      : `Thermal roll, continuous. Any label width.${dpi}`;
  }
  if (p.family === "vinyl") {
    const bleed = p.bleedMm != null ? `bleed ${p.bleedMm} mm` : "bleed from Settings";
    const gap = p.gapMm != null ? `gap ${p.gapMm} mm` : "gap from Settings";
    return `${p.paper} print-and-cut, ${bleed}, ${gap}.`;
  }
  return `${p.paper} sticker sheet. Margin ${p.marginMm ?? SHEET_DEFAULT_MARGIN_MM} mm, gap ${p.gapMm ?? SHEET_DEFAULT_GAP_MM} mm.`;
}

/** Checks a stock profile. Returns plain-language problems (empty when it is fine). */
export function validateMediaProfile(raw) {
  if (!raw || typeof raw !== "object") return ["The stock profile is missing."];
  const p = shapeMedia(raw);
  const errors = [];
  if (!p.name) errors.push("Give the stock profile a name.");
  if (p.name.length > NAME_LIMIT) errors.push(`The stock profile name is longer than ${NAME_LIMIT} characters.`);
  if (!MEDIA_FAMILIES.includes(p.family))
    errors.push("Choose inkjet sheet, vinyl print-and-cut or thermal roll for this stock.");
  else if (p.family !== "thermal" && !SHEET_PAPERS.includes(p.paper))
    errors.push("Choose A4, A3 or US Letter for a sheet stock.");
  if (p.marginMm != null && !inRange(p.marginMm, MARGIN_LIMIT_MM)) {
    errors.push(
      `Margin must be from ${MARGIN_LIMIT_MM[0]} to ${MARGIN_LIMIT_MM[1]} mm, or blank for ${SHEET_DEFAULT_MARGIN_MM} mm.`
    );
  }
  if (p.gapMm != null && !inRange(p.gapMm, GAP_LIMIT_MM)) {
    errors.push(`Gap between labels must be from ${GAP_LIMIT_MM[0]} to ${GAP_LIMIT_MM[1]} mm, or blank.`);
  }
  if (p.bleedMm != null && !inRange(p.bleedMm, [0, MAX_CUT_BLEED_MM])) {
    errors.push(`Bleed must be from 0 to ${MAX_CUT_BLEED_MM} mm, or blank to use Settings.`);
  }
  if (p.family === "thermal") {
    if (!ROLL_GEOMETRIES.includes(p.geometry)) errors.push("Choose continuous or die-cut labels for the roll.");
    if (p.geometry === "die_cut") {
      if (!inRange(p.rollWidthMm, ROLL_WIDTH_LIMIT_MM))
        errors.push("A die-cut roll needs its label width in mm, from 20 to 120.");
      if (!inRange(p.labelLengthMm, LABEL_LENGTH_LIMIT_MM))
        errors.push("A die-cut roll needs its label length in mm, from 5 to 300.");
      if (!Number.isInteger(p.lanes) || !inRange(p.lanes, LANES_LIMIT)) {
        errors.push(`Labels across the roll must be a whole number from ${LANES_LIMIT[0]} to ${LANES_LIMIT[1]}.`);
      } else if (p.lanes > 1) {
        if (!inRange(p.laneGapMm, LANE_GAP_LIMIT_MM))
          errors.push(
            `With labels side by side, give the gap between them in mm, from ${LANE_GAP_LIMIT_MM[0]} to ${LANE_GAP_LIMIT_MM[1]}.`
          );
        else if (inRange(p.rollWidthMm, ROLL_WIDTH_LIMIT_MM) && rowWidthOf(p) > ROLL_WIDTH_LIMIT_MM[1])
          errors.push(
            `${p.lanes} labels of ${p.rollWidthMm} mm with ${p.laneGapMm} mm between them make a ${rowWidthOf(p)} mm row, wider than the ${ROLL_WIDTH_LIMIT_MM[1]} mm limit.`
          );
      }
    } else if (p.rollWidthMm != null && !inRange(p.rollWidthMm, ROLL_WIDTH_LIMIT_MM)) {
      errors.push("Roll width must be from 20 to 120 mm, or blank to accept any label width.");
    }
    if (p.dpi != null && !isUsableDpi(p.dpi)) {
      errors.push(
        `Print resolution must be a whole number of dpi from ${DPI_LIMIT[0]} to ${DPI_LIMIT[1]}, or blank when it is not known.`
      );
    }
  }
  return errors;
}

/** A saved profile, cleaned. Null for anything unusable. */
export function normalizeMediaProfile(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const p = shapeMedia(raw);
  if (!p.id) return null;
  // A resolution that is not usable is dropped, not the whole stock: it is only a note on the roll.
  if (p.dpi != null && !isUsableDpi(p.dpi)) p.dpi = null;
  return validateMediaProfile(p).length ? null : p;
}

/**
 * The saved stock list, cleaned: broken profiles dropped, a missing preset put back, and each slot's
 * chosen stock kept only when it really belongs to that slot.
 */
export function normalizeMediaStore(raw) {
  const profiles = [];
  const seen = new Set();
  const saved = raw && typeof raw === "object" && Array.isArray(raw.profiles) ? raw.profiles : [];
  for (const item of saved) {
    const p = normalizeMediaProfile(item);
    if (p && !seen.has(p.id)) {
      seen.add(p.id);
      profiles.push(p);
    }
  }
  for (const preset of presetMediaProfiles()) {
    if (!seen.has(preset.id)) {
      seen.add(preset.id);
      profiles.push(preset);
    }
  }
  const savedActive = raw && typeof raw === "object" && raw.active && typeof raw.active === "object" ? raw.active : {};
  const active = {};
  for (const slot of Object.keys(savedActive)) {
    const p = profiles.find((x) => x.id === savedActive[slot]);
    if (p && mediaSlot(p) === slot) active[slot] = p.id;
  }
  return { schema: MEDIA_SCHEMA, active, profiles };
}

/** The stock profiles for one slot, in the order they are listed. */
export function profilesForSlot(store, slot) {
  return normalizeMediaStore(store).profiles.filter((p) => mediaSlot(p) === slot);
}

/** The stock chosen for a slot, or the first one for it when none is chosen. */
export function activeMediaFor(store, slot) {
  const s = normalizeMediaStore(store);
  const inSlot = s.profiles.filter((p) => mediaSlot(p) === slot);
  return inSlot.find((p) => p.id === s.active[slot]) || inSlot[0] || null;
}

/** The print resolution of the thermal roll stock loaded for rolls, or null when that stock does not set one. */
export function loadedRollDpi(store) {
  if (!store) return null;
  const dpi = activeMediaFor(store, slotFor("Roll", false))?.dpi;
  return Number.isFinite(dpi) ? dpi : null;
}

/** Chooses the stock for a slot. Refuses a stock that belongs to another paper or roll. */
export function setActiveMedia(store, slot, id) {
  const s = normalizeMediaStore(store);
  const p = s.profiles.find((x) => x.id === id);
  if (!p || mediaSlot(p) !== slot) throw new Error("That stock profile is not for this paper or roll.");
  s.active[slot] = id;
  return s;
}

/** Adds or replaces a stock profile, and makes it the chosen one for its slot. Throws on a broken profile. */
export function upsertMediaProfile(store, profile, makeActive = true) {
  const errors = validateMediaProfile(profile);
  if (errors.length) throw new Error(errors.join(" "));
  const clean = shapeMedia(profile);
  if (!clean.id) throw new Error("The stock profile needs an id before it can be saved.");
  const s = normalizeMediaStore(store);
  const i = s.profiles.findIndex((p) => p.id === clean.id);
  if (i >= 0) s.profiles[i] = clean;
  else s.profiles.push(clean);
  if (makeActive) s.active[mediaSlot(clean)] = clean.id;
  return s;
}

/** The same profile as its next version: one more, and changed now. */
export function newVersionOf(profile, now = new Date()) {
  const p = shapeMedia(profile);
  return { ...p, version: p.version + 1, updatedAt: now.toISOString() };
}

/** A copy of a profile under a new name and a new id, starting again at version 1. */
export function duplicateMediaProfile(profile, name, now = new Date()) {
  return {
    ...shapeMedia(profile),
    id: newMediaProfileId(),
    name,
    version: 1,
    updatedAt: now.toISOString(),
  };
}

/**
 * Bleed, gap and margin for a print-and-cut sheet. A vinyl stock that sets a bleed or gap uses its
 * own; anything it leaves blank comes from Settings, as before. Other stock uses Settings unchanged.
 */
export function cutterSpacingFor(settings = {}, media = null) {
  const base = cutterSpacing(settings || {});
  if (!media || media.family !== "vinyl") return base;
  const bleed = media.bleedMm == null ? base.bleed : clampTo(media.bleedMm, [0, MAX_CUT_BLEED_MM]);
  const gap = Math.max(media.gapMm == null ? base.gap : clampTo(media.gapMm, [0, MAX_CUT_GAP_MM]), bleed * 2);
  const margin = CUT_MARGIN_MM + Math.max(0, bleed - CUT_BLEED_MM);
  return { bleed, gap, margin };
}

/** Why a label cannot go on the loaded roll, or null when it can. Only thermal rolls are checked here. */
export function stockProblemFor(template, media) {
  if (!template || !media || media.family !== "thermal") return null;
  if (media.geometry === "die_cut") {
    const fits =
      Math.abs(template.w - media.rollWidthMm) <= STOCK_TOLERANCE_MM &&
      Math.abs(template.h - media.labelLengthMm) <= STOCK_TOLERANCE_MM;
    return fits
      ? null
      : `does not match the loaded die-cut stock, which is ${media.rollWidthMm} x ${media.labelLengthMm} mm`;
  }
  if (media.rollWidthMm != null && template.w > media.rollWidthMm + STOCK_TOLERANCE_MM) {
    return `is wider than the loaded ${media.rollWidthMm} mm roll`;
  }
  return null;
}

/**
 * Splits the labels that the loaded stock cannot take into groups by label size. The job is blocked
 * while any are left, so each group is printed as its own job on stock that fits it.
 */
export function checkLabelsForStock(labels = [], media = null) {
  if (!media || media.family !== "thermal") return { ok: true, errors: [], groups: [] };
  const byKey = new Map();
  for (const label of labels) {
    const t = layoutTemplate(label.templateId);
    const problem = stockProblemFor(t, media);
    if (!problem) continue;
    const key = `${t.w}x${t.h}`;
    const group = byKey.get(key) || {
      size: `${t.w} x ${t.h} mm`,
      w: t.w,
      h: t.h,
      count: 0,
      skus: [],
      problem,
    };
    group.count += 1;
    if (group.skus.length < 3 && !group.skus.includes(label.sku)) group.skus.push(label.sku);
    byKey.set(key, group);
  }
  const groups = [...byKey.values()];
  const errors = groups.map((g) => {
    const more = g.count > g.skus.length ? ", and more" : "";
    return (
      `${g.count} ${g.count === 1 ? "label" : "labels"} ${g.size} (${g.skus.join(", ")}${more}) ${g.problem}. ` +
      "Print them as a separate job on matching stock, or choose the matching stock profile."
    );
  });
  return { ok: errors.length === 0, errors, groups };
}

export async function loadMediaProfiles(load = storeLoad) {
  return normalizeMediaStore(await load(STORE_KEYS.mediaProfiles));
}

export async function saveMediaProfiles(store, save = storeSave) {
  const clean = normalizeMediaStore(store);
  const saved = await save(STORE_KEYS.mediaProfiles, clean);
  if (saved && saved.ok === false) {
    throw new Error(saved.error || "The stock profiles could not be written to storage.");
  }
  return clean;
}

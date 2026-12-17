// Printer calibration: saved profiles that correct for a printer that prints slightly too big,
// too small or shifted on the page. Everything here is plain maths with no screen code, so it
// can be tested on its own.
//
// How a correction works: every printed page is scaled about its top-left corner and then moved
// by the offsets, so a point drawn at (x, y) mm prints at (scaleX * x + offsetX, scaleY * y + offsetY).
// A profile that has never been measured has scale 1 and offset 0, which changes nothing.

import { STORE_KEYS } from "../config/tokens.js";
import { storeLoad, storeSave } from "./storage.js";
import { normalizeCutterStore, resolveCutterProfile } from "./cutterUtils.js";

export type PrinterKind = "a4" | "a3" | "letter" | "thermal";

export const PROFILE_SCHEMA = 1;
export const PRINTER_KINDS: readonly PrinterKind[] = ["a4", "a3", "letter", "thermal"];
export const SCALE_MIN = 0.9;
export const SCALE_MAX = 1.1;
export const OFFSET_LIMIT_MM = 10;
export const BOUND_LIMIT_MM = 20;

const PAGE_FOR_KIND: Record<PrinterKind, { pageW: number; pageH: number; dpi: number }> = {
  a4: { pageW: 210, pageH: 297, dpi: 300 },
  a3: { pageW: 297, pageH: 420, dpi: 300 },
  letter: { pageW: 215.9, pageH: 279.4, dpi: 300 },
  thermal: { pageW: 51, pageH: 25, dpi: 203 },
};

/** Which kind of printer profile a print paper size uses. */
export function kindForPaperSize(paperSize: string): PrinterKind {
  if (paperSize === "Roll") return "thermal";
  if (paperSize === "A3") return "a3";
  if (paperSize === "Letter") return "letter";
  return "a4";
}

export interface PrintableBounds {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PrinterProfile {
  id: string;
  name: string;
  kind: PrinterKind;
  dpi: number;
  pageW: number;
  pageH: number;
  orientation: "portrait" | "landscape";
  gapMm: number;
  printableBounds: PrintableBounds;
  scaleX: number;
  scaleY: number;
  offsetX: number;
  offsetY: number;
  notes: string;
  version: number;
  updatedAt: string | null;
}

export interface PrinterStore {
  schema: number;
  active: Partial<Record<PrinterKind, string>>;
  profiles: PrinterProfile[];
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Reads a typed-in value: "100.4" and 100.4 both give 100.4; blanks and words give NaN. */
export function readNumber(value: unknown): number {
  if (isNum(value)) return value;
  if (typeof value !== "string" || value.trim() === "") return NaN;
  const n = Number(value.trim().replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
}

const round = (n: number, places: number): number => {
  const k = 10 ** places;
  return Math.round(n * k) / k || 0; // no -0
};

function newId(): string {
  return `pp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** A fresh profile for a kind of printer, with no correction. */
export function defaultPrinterProfile(
  kind: PrinterKind = "a4",
  overrides: Partial<PrinterProfile> = {}
): PrinterProfile {
  const k = PRINTER_KINDS.includes(kind) ? kind : "a4";
  const page = PAGE_FOR_KIND[k];
  const names: Record<PrinterKind, string> = {
    a4: "A4 inkjet (Epson L3210)",
    a3: "A3-capable printer",
    letter: "US Letter printer",
    thermal: "Thermal roll printer (203 dpi)",
  };
  return {
    id: newId(),
    name: names[k],
    kind: k,
    dpi: page.dpi,
    pageW: page.pageW,
    pageH: page.pageH,
    orientation: "portrait",
    gapMm: k === "thermal" ? 3 : 0,
    printableBounds: { top: 0, right: 0, bottom: 0, left: 0 },
    scaleX: 1,
    scaleY: 1,
    offsetX: 0,
    offsetY: 0,
    notes: "",
    version: 1,
    updatedAt: null,
    ...overrides,
  };
}

/** Checks a profile. Returns a list of plain-language problems (empty when fine). */
export function validatePrinterProfile(p: unknown): string[] {
  const errors: string[] = [];
  if (!p || typeof p !== "object") return ["The printer profile is missing."];
  const profile = p as Partial<PrinterProfile>;
  if (!PRINTER_KINDS.includes(profile.kind as PrinterKind))
    errors.push("Choose A4, A3, Letter or thermal roll for the printer type.");
  if (!isNum(profile.scaleX) || (profile.scaleX ?? 0) < SCALE_MIN || (profile.scaleX ?? 0) > SCALE_MAX)
    errors.push(`Across (X) scale must be a number from ${SCALE_MIN} to ${SCALE_MAX}.`);
  if (!isNum(profile.scaleY) || (profile.scaleY ?? 0) < SCALE_MIN || (profile.scaleY ?? 0) > SCALE_MAX)
    errors.push(`Down (Y) scale must be a number from ${SCALE_MIN} to ${SCALE_MAX}.`);
  if (!isNum(profile.offsetX) || Math.abs(profile.offsetX ?? 0) > OFFSET_LIMIT_MM)
    errors.push(`Across (X) shift must be a number within ±${OFFSET_LIMIT_MM} mm.`);
  if (!isNum(profile.offsetY) || Math.abs(profile.offsetY ?? 0) > OFFSET_LIMIT_MM)
    errors.push(`Down (Y) shift must be a number within ±${OFFSET_LIMIT_MM} mm.`);
  if (!isNum(profile.pageW) || !isNum(profile.pageH) || (profile.pageW ?? 0) <= 0 || (profile.pageH ?? 0) <= 0)
    errors.push("Page width and height must be positive numbers in mm.");
  if (profile.dpi != null && (!isNum(profile.dpi) || profile.dpi <= 0))
    errors.push("Printer dpi must be a positive number.");
  if (profile.version != null && (!Number.isInteger(profile.version) || profile.version < 1))
    errors.push("Printer profile version must be a whole number starting at 1.");
  const b = profile.printableBounds || ({} as PrintableBounds);
  for (const side of ["top", "right", "bottom", "left"] as const) {
    const val = b[side];
    if (!isNum(val) || (val ?? 0) < 0 || (val ?? 0) > BOUND_LIMIT_MM)
      errors.push(`Unprintable ${side} margin must be a number from 0 to ${BOUND_LIMIT_MM} mm.`);
  }
  return errors;
}

/** Fills in missing fields from the defaults for its kind. Returns null for something unusable. */
export function normalizePrinterProfile(raw: unknown): PrinterProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<PrinterProfile>;
  const base = defaultPrinterProfile(r.kind ?? "a4");
  const p: PrinterProfile = {
    ...base,
    ...r,
    printableBounds: { ...base.printableBounds, ...(r.printableBounds || {}) },
  } as PrinterProfile;
  if (!p.id) p.id = base.id;
  return validatePrinterProfile(p).length ? null : p;
}

export function isIdentityProfile(p: PrinterProfile | null | undefined): boolean {
  return !p || (p.scaleX === 1 && p.scaleY === 1 && p.offsetX === 0 && p.offsetY === 0);
}

/** The same profile with the correction cleared (scale 1, offset 0). Keeps its name, paper and notes. */
export function resetPrinterProfile(p: PrinterProfile, now = new Date()): PrinterProfile {
  return {
    ...p,
    scaleX: 1,
    scaleY: 1,
    offsetX: 0,
    offsetY: 0,
    version: (p?.version || 0) + 1,
    updatedAt: now.toISOString(),
  };
}

export interface CorrectionInput {
  rulerX?: unknown;
  rulerY?: unknown;
  edgeX?: unknown;
  edgeY?: unknown;
  nominalX?: number;
  nominalY?: number;
  expectedEdge?: number;
}

export interface CorrectionResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  correction: { scaleX: number; scaleY: number; offsetX: number; offsetY: number } | null;
}

/**
 * Works out a new correction from what was measured on a printed test sheet.
 *
 * m.rulerX / m.rulerY: measured length of the printed X and Y rulers (nominal m.nominalX / m.nominalY, default 100 mm).
 * m.edgeX / m.edgeY: measured distance from the left / top paper edge to the reference mark lines
 *   (expected m.expectedEdge, default 10 mm). Leave blank to keep the current shift.
 * current: the profile the sheet was printed with (null = no correction).
 *
 * With no earlier correction this is simply scale = nominal / measured and shift = expected - measured
 * (the shift is then adjusted for the new scale, so a re-print lands on the mark).
 * Returns { ok, errors, warnings, correction: { scaleX, scaleY, offsetX, offsetY } }.
 */
export function computePrinterCorrection(
  m: CorrectionInput = {},
  current: PrinterProfile | null = null
): CorrectionResult {
  const cur = current || { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 };
  const errors: string[] = [];
  const warnings: string[] = [];
  const nominalX = isNum(m.nominalX) ? m.nominalX : 100;
  const nominalY = isNum(m.nominalY) ? m.nominalY : 100;
  const expected = isNum(m.expectedEdge) ? m.expectedEdge : 10;

  const rx = readNumber(m.rulerX);
  const ry = readNumber(m.rulerY);

  const checkRuler = (v: number, nominal: number, label: string): boolean => {
    if (Number.isNaN(v)) {
      errors.push(`Type the measured length of the ${label} ruler in mm (it should be close to ${nominal}).`);
      return false;
    }
    if (v <= 0) {
      errors.push(`The ${label} ruler length must be more than 0 mm.`);
      return false;
    }
    return true;
  };

  const okX = checkRuler(rx, nominalX, "across (X)");
  const okY = checkRuler(ry, nominalY, "down (Y)");

  const scaleX = okX ? (cur.scaleX * nominalX) / rx : NaN;
  const scaleY = okY ? (cur.scaleY * nominalY) / ry : NaN;

  const scaleProblem = (s: number, label: string): string =>
    `The ${label} measurement gives a scale of ${round(s, 4)}, outside ${SCALE_MIN}–${SCALE_MAX}. ` +
    `The printer is probably scaling the page: turn off "Fit to page" / "Shrink to fit", print at 100% (Actual size) and measure again.`;

  if (okX && (scaleX < SCALE_MIN || scaleX > SCALE_MAX)) errors.push(scaleProblem(scaleX, "across (X)"));
  if (okY && (scaleY < SCALE_MIN || scaleY > SCALE_MAX)) errors.push(scaleProblem(scaleY, "down (Y)"));

  // Shift: the mark at `expected` mm was drawn at cur.scale * expected + cur.offset and printed at
  // the measured distance. Solve for the shift that puts it back on `expected` with the new scale.
  const shift = (raw: unknown, scaleOld: number, offOld: number, scaleNew: number, label: string): number => {
    if (raw === undefined || raw === null || raw === "") return offOld;
    const v = readNumber(raw);
    if (Number.isNaN(v) || v < 0) {
      errors.push(
        `The ${label} edge distance must be a number of mm (it should be close to ${expected}), or left blank.`
      );
      return NaN;
    }
    if (!isNum(scaleNew)) return NaN;
    // scaleNew is 1 / (the printer's own scale factor f), so v / f is simply v * scaleNew: the paper
    // distance turned back into profile units. Then the shift that lands the mark on `expected`.
    return scaleOld * expected + offOld - v * scaleNew;
  };

  const offsetX = shift(m.edgeX, cur.scaleX, cur.offsetX, scaleX, "left");
  const offsetY = shift(m.edgeY, cur.scaleY, cur.offsetY, scaleY, "top");

  if (isNum(offsetX) && Math.abs(offsetX) > OFFSET_LIMIT_MM)
    errors.push(
      `The left edge measurement gives a shift of ${round(offsetX, 2)} mm, more than ±${OFFSET_LIMIT_MM} mm. Check the paper sits against the guide and measure from the paper edge to the line.`
    );
  if (isNum(offsetY) && Math.abs(offsetY) > OFFSET_LIMIT_MM)
    errors.push(
      `The top edge measurement gives a shift of ${round(offsetY, 2)} mm, more than ±${OFFSET_LIMIT_MM} mm. Check the paper fed straight and measure from the paper edge to the line.`
    );

  if (!errors.length) {
    if (Math.abs(scaleX - 1) > 0.03 || Math.abs(scaleY - 1) > 0.03)
      warnings.push(
        "The correction is more than 3%. That is unusual for a printer at 100%: double-check driver scaling before saving."
      );
  }

  const correction = errors.length
    ? null
    : {
        scaleX: round(scaleX, 5),
        scaleY: round(scaleY, 5),
        offsetX: round(offsetX, 2),
        offsetY: round(offsetY, 2),
      };

  return { ok: !errors.length, errors, warnings, correction };
}

/** Checks the four unprintable margins typed in from the check boxes. */
export function readPrintableBounds(input: Record<string, unknown> = {}): {
  ok: boolean;
  errors: string[];
  bounds: PrintableBounds | null;
} {
  const out: Partial<PrintableBounds> = {};
  const errors: string[] = [];
  for (const side of ["top", "right", "bottom", "left"] as const) {
    const v = input[side] === "" || input[side] == null ? 0 : readNumber(input[side]);
    if (Number.isNaN(v) || v < 0 || v > BOUND_LIMIT_MM)
      errors.push(`Unprintable ${side} margin must be a number from 0 to ${BOUND_LIMIT_MM} mm.`);
    else out[side] = v;
  }
  return { ok: !errors.length, errors, bounds: errors.length ? null : (out as PrintableBounds) };
}

/** Saves a measured correction into a profile, as a new version. */
export function applyCorrection(
  profile: PrinterProfile,
  correction: CorrectionResult["correction"],
  extra: Partial<PrinterProfile> = {},
  now = new Date()
): PrinterProfile {
  if (!correction) throw new Error("No correction to apply");
  const next: PrinterProfile = {
    ...profile,
    ...extra,
    ...correction,
    version: (profile?.version || 0) + 1,
    updatedAt: now.toISOString(),
  };
  const errors = validatePrinterProfile(next);
  if (errors.length) throw new Error(errors.join(" "));
  return next;
}

/** Where a page point (mm) ends up once the profile is applied. */
export function applyProfileToPoint(
  p: PrinterProfile | null | undefined,
  pt: { x: number; y: number }
): { x: number; y: number } {
  if (!p) return { x: pt.x, y: pt.y };
  return { x: p.scaleX * pt.x + p.offsetX, y: p.scaleY * pt.y + p.offsetY };
}

/** Where a rectangle { x, y, w, h } (mm) ends up once the profile is applied. */
export function applyProfileToRect(
  p: PrinterProfile | null | undefined,
  r: { x: number; y: number; w: number; h: number }
): { x: number; y: number; w: number; h: number } {
  const tl = applyProfileToPoint(p, r);
  return { x: tl.x, y: tl.y, w: r.w * (p ? p.scaleX : 1), h: r.h * (p ? p.scaleY : 1) };
}

/**
 * CSS transform for a printed page: scale about the page's top-left corner, then shift.
 * Empty string when the profile changes nothing. Throws on a broken profile.
 */
export function printerCssTransform(p: PrinterProfile | null | undefined): string {
  if (!p || isIdentityProfile(p)) return "";
  const errors = validatePrinterProfile(p);
  if (errors.length) throw new Error(`Printer calibration cannot be used: ${errors.join(" ")}`);
  return `translate(${round(p.offsetX, 3)}mm, ${round(p.offsetY, 3)}mm) scale(${round(p.scaleX, 6)}, ${round(p.scaleY, 6)})`;
}

/** Print CSS that applies the profile to every sheet and roll label. Empty when nothing to apply. */
export function printerCalibrationCss(p: PrinterProfile | null | undefined): string {
  if (!p || isIdentityProfile(p)) return "";
  const t = printerCssTransform(p);
  const safeName =
    String(p.name || "profile")
      .replace(/[\r\n<>/*\\]/g, "")
      .slice(0, 80)
      .trim() || "profile";
  const safeVersion = Number.isInteger(p.version) && p.version >= 1 ? p.version : 1;
  return `
      /* printer calibration: ${safeName} v${safeVersion} */
      @media print {
        .page-sheet, .roll-label { transform-origin: 0 0; transform: ${t}; }
      }`;
}

// ----- Saved profiles -----

export function emptyPrinterStore(): PrinterStore {
  return { schema: PROFILE_SCHEMA, active: {}, profiles: [] };
}

/** Cleans a stored profile list: drops broken profiles and active ids that point nowhere. */
export function normalizePrinterStore(raw: unknown): PrinterStore {
  const store = emptyPrinterStore();
  if (!raw || typeof raw !== "object") return store;
  const r = raw as Partial<PrinterStore>;
  store.profiles = (Array.isArray(r.profiles) ? r.profiles : [])
    .map(normalizePrinterProfile)
    .filter((p): p is PrinterProfile => p !== null);
  const ids = new Map(store.profiles.map((p) => [p.id, p.kind]));
  for (const kind of PRINTER_KINDS) {
    const id = r.active?.[kind];
    if (id && ids.get(id) === kind) store.active[kind] = id;
  }
  return store;
}

/** Adds or replaces a profile and makes it the active one for its kind. */
export function upsertPrinterProfile(store: PrinterStore, profile: PrinterProfile, makeActive = true): PrinterStore {
  const s = normalizePrinterStore(store);
  const errors = validatePrinterProfile(profile);
  if (errors.length) throw new Error(errors.join(" "));
  const i = s.profiles.findIndex((p) => p.id === profile.id);
  if (i >= 0) s.profiles[i] = profile;
  else s.profiles.push(profile);
  if (makeActive) s.active[profile.kind] = profile.id;
  return s;
}

/** The active profile for a print paper size ("A4", "Letter", "Roll"), or null. */
export function activePrinterProfile(store: PrinterStore, paperSize: string): PrinterProfile | null {
  const s = normalizePrinterStore(store);
  const id = s.active[kindForPaperSize(paperSize)];
  return s.profiles.find((p) => p.id === id) || null;
}

export async function loadPrinterProfiles(load = storeLoad): Promise<PrinterStore> {
  return normalizePrinterStore(await load(STORE_KEYS.printerCalibration));
}

export async function savePrinterProfiles(store: PrinterStore, save = storeSave): Promise<PrinterStore> {
  const clean = normalizePrinterStore(store);
  const saved = (await save(STORE_KEYS.printerCalibration, clean)) as { ok?: boolean; error?: string } | undefined;
  if (saved && saved.ok === false) throw new Error(saved.error || "The calibration could not be written to storage.");
  return clean;
}

// ----- Saved cutter profile (ST-05) -----

/** The saved cutter profile, or null when none has been saved (null cuts exactly as before). */
export async function loadCutterProfile(load = storeLoad): Promise<ReturnType<typeof normalizeCutterStore>["profile"]> {
  return normalizeCutterStore(await load(STORE_KEYS.cutterCalibration)).profile;
}

/** Saves a cutter profile (null clears it). Throws with clear text on a broken profile. */
export async function saveCutterProfile(
  profile: unknown,
  save = storeSave
): Promise<Awaited<ReturnType<typeof resolveCutterProfile>> | null> {
  const clean = profile ? resolveCutterProfile(profile) : null;
  const saved = (await save(STORE_KEYS.cutterCalibration, { schema: 1, profile: clean })) as
    { ok?: boolean; error?: string } | undefined;
  if (saved && saved.ok === false)
    throw new Error(saved.error || "The cutter profile could not be written to storage.");
  return clean;
}

// ST-C09 print setup: sheet orientation, the stock's print resolution, the sheet start on a partly used
// sheet, and the print request sent to the desktop app. Plain maths and plain functions, no screen.
import { describe, it, expect, vi, afterEach } from "vitest";
import "./helpers/nodeRequire.js";
import guards from "../electron/ipcGuards.cjs";
import {
  SHEET_ORIENTATIONS,
  buildPrintDocumentHtml,
  executePrintHtml,
  getPaperDimensions,
  saveSheetOrientation,
  savedSheetOrientation,
  sheetDimensions,
} from "../src/utils/printUtils.js";
import { ASSUMED_ROLL_DPI, MIN_QR_MODULE_MM, makeJobId, minQrModuleMm, planJob } from "../src/utils/jobPlanner.js";
import {
  DPI_LIMIT,
  activeMediaFor,
  describeMedia,
  normalizeMediaProfile,
  normalizeMediaStore,
  slotFor,
  validateMediaProfile,
} from "../src/utils/mediaProfiles.js";
import {
  cellsBeforeStart,
  savedSheetsFor,
  sheetsKeptWhenSaving,
  startSquare,
} from "../src/components/print/SheetReuseEditor.jsx";
import { codeSizeCheck } from "../src/utils/customDimensions.js";

const { checkPrintPayload } = guards;

const item = { id: "cam-1", name: "Camera", sku: "CAM-01", category: "Camera" };
const queue = [{ item, templateId: "t3", qty: 12, copies: true, options: {} }];
const now = new Date(2026, 11, 11);

const store = normalizeMediaStore(null);
const sheetMedia = (paper) => activeMediaFor(store, slotFor(paper));
const rollMedia = () => activeMediaFor(store, slotFor("Roll"));

// The printed page of a sheet, in mm. A label placed on it lies inside the page's margins.
function expectInsideMargins(plan, margin = 5) {
  for (const page of plan.pages)
    for (const p of page.items) {
      expect(p.x).toBeGreaterThanOrEqual(margin - 0.001);
      expect(p.y).toBeGreaterThanOrEqual(margin - 0.001);
      expect(p.x + p.w).toBeLessThanOrEqual(plan.pageW - margin + 0.001);
      expect(p.y + p.h).toBeLessThanOrEqual(plan.pageH - margin + 0.001);
    }
}

describe("sheet orientation", () => {
  it("lists the two orientations and turns a sheet round only for landscape", () => {
    expect(SHEET_ORIENTATIONS).toEqual(["portrait", "landscape"]);
    expect(sheetDimensions("A4")).toMatchObject({ w: 210, h: 297 });
    expect(sheetDimensions("A4", "portrait")).toMatchObject({ w: 210, h: 297 });
    expect(sheetDimensions("A4", "landscape")).toMatchObject({ w: 297, h: 210 });
    expect(sheetDimensions("A3", "landscape")).toMatchObject({ w: 420, h: 297 });
    expect(sheetDimensions("Letter", "landscape")).toMatchObject({ w: 279.4, h: 215.9 });
    // A roll is never turned: its page is the label.
    expect(sheetDimensions("Roll", "landscape")).toEqual(getPaperDimensions("Roll"));
    // An orientation that is not known is read as portrait; the planner reports it.
    expect(sheetDimensions("A4", "sideways")).toMatchObject({ w: 210, h: 297 });
  });

  it("plans a landscape A4 sheet inside its turned page, with the orientation in the manifest", () => {
    const plan = planJob(queue, { paperSize: "A4", orientation: "landscape", items: [item], now });
    expect(plan.ok).toBe(true);
    expect(plan.orientation).toBe("landscape");
    expect(plan.pageW).toBe(297);
    expect(plan.pageH).toBe(210);
    expect(plan.labels).toHaveLength(12);
    expect(plan.counts.placed).toBe(12);
    expectInsideMargins(plan);
    expect(plan.manifest).toMatchObject({ orientation: "landscape", paperSize: "A4", pageW: 297, pageH: 210 });
  });

  it("prints a landscape sheet on a landscape @page rule that matches the plan", () => {
    const plan = planJob(queue, { paperSize: "A4", orientation: "landscape", items: [item], now });
    const html = buildPrintDocumentHtml({
      paperSize: "A4",
      paperDims: { ...sheetDimensions("A4", "landscape"), w: plan.pageW, h: plan.pageH },
    });
    expect(html).toContain("size: 297mm 210mm");
    expect(html).not.toContain("size: 210mm 297mm");
  });

  it("keeps portrait as the default and leaves its job id unchanged", () => {
    const defaulted = planJob(queue, { paperSize: "A4", items: [item], now });
    const portrait = planJob(queue, { paperSize: "A4", orientation: "portrait", items: [item], now });
    expect(defaulted.orientation).toBe("portrait");
    expect(defaulted.manifest.orientation).toBe("portrait");
    expect(defaulted.pageW).toBe(210);
    expect(defaulted.pageH).toBe(297);
    expect(portrait.jobId).toBe(defaulted.jobId);
    expect(makeJobId(defaulted.labels, "A4", now)).toBe(defaulted.jobId);
  });

  it("gives a landscape job its own id, so it is never mistaken for the portrait print", () => {
    const portrait = planJob(queue, { paperSize: "A4", items: [item], now });
    const landscape = planJob(queue, { paperSize: "A4", orientation: "landscape", items: [item], now });
    expect(landscape.jobId).not.toBe(portrait.jobId);
    expect(makeJobId(landscape.labels, "A4", now, "landscape")).toBe(landscape.jobId);
  });

  it("refuses a landscape sheet with cutter marks until the cut files are checked for one", () => {
    const plan = planJob(queue, {
      paperSize: "A4",
      orientation: "landscape",
      cutter: { bleed: 1, gap: 4, margin: 10 },
      items: [item],
      now,
    });
    expect(plan.ok).toBe(false);
    expect(plan.errors.some((e) => e.includes("Landscape sheets cannot use vinyl cutter marks"))).toBe(true);
    // The same job on portrait sheets still plans.
    const portrait = planJob(queue, {
      paperSize: "A4",
      cutter: { bleed: 1, gap: 4, margin: 10 },
      items: [item],
      now,
    });
    expect(portrait.ok).toBe(true);
  });

  it("blocks an orientation it does not know, and ignores orientation for a roll", () => {
    const bad = planJob(queue, { paperSize: "A4", orientation: "sideways", items: [item], now });
    expect(bad.ok).toBe(false);
    expect(bad.errors).toContain("Choose portrait or landscape for the sheet.");
    const roll = planJob([{ item, templateId: "t3", qty: 1, options: {} }], {
      paperSize: "Roll",
      orientation: "landscape",
      media: rollMedia(),
      items: [item],
      now,
    });
    expect(roll.ok).toBe(true);
    expect(roll.orientation).toBeNull();
    expect(roll.manifest.orientation).toBeNull();
  });

  it("keeps labels off a used area of a landscape sheet", () => {
    const used = { x: 0, y: 0, w: 297, h: 60 };
    const plan = planJob(queue, {
      paperSize: "A4",
      orientation: "landscape",
      reuse: { mode: "refeed", used: [used], confirmedSafe: true },
      items: [item],
      now,
    });
    expect(plan.ok).toBe(true);
    expect(plan.usedAreas).toHaveLength(1);
    for (const p of plan.pages[0].items) {
      const overlaps = p.x < used.x + used.w && p.x + p.w > used.x && p.y < used.y + used.h && p.y + p.h > used.y;
      expect(overlaps).toBe(false);
    }
  });
});

describe("minimum QR square on a thermal roll", () => {
  it("is 0.25 mm on sheets, and three dots at the roll's own resolution when it is known", () => {
    expect(minQrModuleMm()).toBe(MIN_QR_MODULE_MM.sheet);
    expect(minQrModuleMm({ roll: false, dpi: 300 })).toBe(MIN_QR_MODULE_MM.sheet);
    // Unknown resolution is checked as 203 dpi, the same figure the planner always used.
    expect(minQrModuleMm({ roll: true })).toBe(MIN_QR_MODULE_MM.Roll);
    expect(ASSUMED_ROLL_DPI).toBe(203);
    expect(minQrModuleMm({ roll: true, dpi: 203 })).toBe(0.375);
    expect(minQrModuleMm({ roll: true, dpi: 300 })).toBe(0.254);
    expect(minQrModuleMm({ roll: true, dpi: 600 })).toBe(0.127);
  });

  it("holds a code that is too small for 203 dpi and passes it at 300 dpi", () => {
    const longSku = { id: "x", sku: "GRIP-MATTHEWS-CSTAND-40-KIT-0001", name: "C-stand" };
    const settings = { codeOnSmallLabels: true };
    const line = [{ item: longSku, templateId: "t1", qty: 1, options: {} }];
    const plan = (media) => planJob(line, { paperSize: "Roll", media, settings, items: [longSku], now });

    const unknown = plan(rollMedia());
    expect(unknown.warnings).toHaveLength(1);
    expect(unknown.warnings[0]).toContain("below the 0.375 mm per dot");
    expect(unknown.warnings[0]).toContain("resolution not set for this stock");

    const at203 = plan({ ...rollMedia(), dpi: 203 });
    expect(at203.warnings[0]).toContain("below the 0.375 mm per dot");
    expect(at203.warnings[0]).toContain("on a 203 dpi thermal printer:");

    expect(plan({ ...rollMedia(), dpi: 300 }).warnings).toEqual([]);
  });

  it("still warns at 300 dpi for a code finer than three of its dots, with the 300 dpi figure", () => {
    // Lower-case letters keep the encoder in byte mode, so the code really is dense (digits alone would pack tighter).
    const denseSku = { id: "x", sku: `code-${"abcdefghij".repeat(7)}`, name: "Dense" };
    const line = [{ item: denseSku, templateId: "t1", qty: 1, options: {} }];
    const plan = planJob(line, {
      paperSize: "Roll",
      media: { ...rollMedia(), dpi: 300 },
      settings: { codeOnSmallLabels: true },
      items: [denseSku],
      now,
    });
    expect(plan.warnings).toHaveLength(1);
    expect(plan.warnings[0]).toContain("below the 0.254 mm per dot");
    expect(plan.warnings[0]).toContain("on a 300 dpi thermal printer:");
  });

  it("checks a custom roll label against the roll's resolution", () => {
    const common = { w: 62, h: 29, shape: "rect", text: "GRIP-MATTHEWS-CSTAND-40-KIT-0001", paperSize: "Roll" };
    expect(codeSizeCheck(common).minModuleMm).toBe(0.375);
    expect(codeSizeCheck({ ...common, dpi: 300 }).minModuleMm).toBe(0.254);
    expect(codeSizeCheck({ ...common, paperSize: "A4", dpi: 300 }).minModuleMm).toBe(0.25);
  });
});

describe("stock print resolution", () => {
  it("is kept only for a thermal roll, and only as a whole number of dpi in its range", () => {
    expect(DPI_LIMIT).toEqual([150, 600]);
    const roll = rollMedia();
    expect(validateMediaProfile({ ...roll, dpi: 300 })).toEqual([]);
    expect(validateMediaProfile({ ...roll, dpi: 150 })).toEqual([]);
    expect(validateMediaProfile({ ...roll, dpi: 600 })).toEqual([]);
    expect(validateMediaProfile({ ...roll, dpi: 1000 })[0]).toContain("whole number of dpi from 150 to 600");
    expect(validateMediaProfile({ ...roll, dpi: 203.5 })[0]).toContain("whole number of dpi");
    expect(validateMediaProfile({ ...roll, dpi: "203" })[0]).toContain("whole number of dpi");
    // A stored resolution that is not usable is dropped, and the stock itself is kept.
    expect(normalizeMediaProfile({ ...roll, dpi: 1000 })).toMatchObject({ id: roll.id, dpi: null });
    expect(normalizeMediaProfile({ ...roll, dpi: 300 })).toMatchObject({ dpi: 300 });
    // A sheet has no resolution in its stock: the field is dropped, so it cannot change a sheet's check.
    const sheet = sheetMedia("A4");
    expect(normalizeMediaProfile({ ...sheet, dpi: 300 }).dpi).toBeNull();
    expect(validateMediaProfile({ ...sheet, dpi: 300 })).toEqual([]);
  });

  it("says the resolution in the description of a thermal roll, and only then", () => {
    expect(describeMedia({ ...rollMedia(), dpi: 300 })).toContain("300 dpi.");
    expect(describeMedia({ ...rollMedia(), dpi: 300 })).toContain("Any label width.");
    expect(describeMedia(rollMedia())).not.toContain("dpi");
    const dieCut = { ...rollMedia(), geometry: "die_cut", rollWidthMm: 62, labelLengthMm: 29, dpi: 203 };
    expect(describeMedia(dieCut)).toContain("die-cut 62 x 29 mm labels. 203 dpi.");
  });
});

describe("sheet start on a partly used sheet", () => {
  it("finds the start square in reading order and rejects squares off the grid", () => {
    expect(startSquare(3, 2, 4, 5)).toEqual({ ok: true, index: 9 });
    expect(startSquare(1, 1, 4, 5)).toEqual({ ok: true, index: 0 });
    expect(startSquare(0, 1, 4, 5)).toMatchObject({ ok: false });
    expect(startSquare(1, 5, 4, 5).error).toBe("Column must be a whole number from 1 to 4.");
    expect(startSquare("2.5", 1, 4, 5).error).toBe("Row must be a whole number from 1 to 5.");
    expect(startSquare("", 1, 4, 5).ok).toBe(false);
  });

  it("marks every square before the start as used and leaves the rest free", () => {
    expect(cellsBeforeStart(4, 2, 2, 2)).toEqual([true, true, true, true, true, false, false, false]);
    expect(cellsBeforeStart(4, 2, 1, 1)).toEqual(new Array(8).fill(false));
    expect(cellsBeforeStart(4, 2, 9, 1)).toBeNull();
  });

  it("shows a saved sheet only for the paper and orientation it was saved for", () => {
    const saved = [
      { name: "Shelf A4 portrait", paperSize: "A4", orientation: "portrait" },
      { name: "Old A4 sheet", paperSize: "A4" }, // saved before orientations existed: portrait
      { name: "Shelf A4 landscape", paperSize: "A4", orientation: "landscape" },
      { name: "A3 sheet", paperSize: "A3", orientation: "portrait" },
    ];
    expect(savedSheetsFor(saved, "A4").map((s) => s.name)).toEqual(["Shelf A4 portrait", "Old A4 sheet"]);
    expect(savedSheetsFor(saved, "A4", "landscape").map((s) => s.name)).toEqual(["Shelf A4 landscape"]);
    expect(savedSheetsFor(null, "A4")).toEqual([]);
  });
});

describe("saved sheet orientation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("remembers landscape, and reads portrait for anything else", () => {
    const values = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
    });
    expect(savedSheetOrientation()).toBe("portrait");
    saveSheetOrientation("landscape");
    expect(savedSheetOrientation()).toBe("landscape");
    saveSheetOrientation("sideways");
    expect(savedSheetOrientation()).toBe("portrait");
  });

  it("falls back to portrait, without an error, when the browser refuses storage", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    expect(savedSheetOrientation()).toBe("portrait");
    expect(() => saveSheetOrientation("landscape")).not.toThrow();
  });
});

describe("print request to the desktop app", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks the print dialog for landscape only when the sheet is landscape", async () => {
    const printHtml = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal("window", { desktopPrint: { isElectron: true, printHtml } });
    await executePrintHtml("<p>labels</p>", "Print Stickers", null, { landscape: true });
    expect(printHtml).toHaveBeenLastCalledWith({ html: "<p>labels</p>", title: "Print Stickers", landscape: true });
    // A portrait job sends the same payload it always did.
    await executePrintHtml("<p>labels</p>", "Print Stickers", null, {});
    expect(printHtml).toHaveBeenLastCalledWith({ html: "<p>labels</p>", title: "Print Stickers" });
    await executePrintHtml("<p>labels</p>", "Print Stickers");
    expect(printHtml).toHaveBeenLastCalledWith({ html: "<p>labels</p>", title: "Print Stickers" });
  });

  it("accepts a yes or no for landscape and refuses anything else", () => {
    expect(checkPrintPayload({ html: "<p>x</p>", landscape: true })).toBeNull();
    expect(checkPrintPayload({ html: "<p>x</p>", landscape: false })).toBeNull();
    expect(checkPrintPayload({ html: "<p>x</p>" })).toBeNull();
    expect(checkPrintPayload({ html: "<p>x</p>", landscape: "yes" })).toContain("landscape must be yes or no");
    expect(checkPrintPayload({ html: "<p>x</p>", landscape: 1 })).toContain("landscape must be yes or no");
  });
});

describe("stock resolution in the job record", () => {
  it("records a known resolution, and leaves the record of a stock without one as it was", () => {
    const line = [{ item, templateId: "t3", qty: 1, options: {} }];
    const without = planJob(line, { paperSize: "Roll", media: rollMedia(), items: [item], now });
    expect(without.manifest.media).not.toHaveProperty("dpi");
    const withDpi = planJob(line, { paperSize: "Roll", media: { ...rollMedia(), dpi: 300 }, items: [item], now });
    expect(withDpi.manifest.media).toMatchObject({ dpi: 300 });
  });
});

describe("review fixes", () => {
  it("turns a trimmed piece by its own shape, whatever Sheet Orientation says", () => {
    const trimmed = (pageW, pageH) => ({ mode: "trimmed", pageW, pageH, confirmedSafe: true });
    const upright = planJob(queue, {
      paperSize: "A4",
      orientation: "landscape",
      reuse: trimmed(105, 148),
      items: [item],
      now,
    });
    expect(upright.orientation).toBe("portrait");
    expect(upright.manifest.orientation).toBe("portrait");
    expect(upright.pageW).toBe(105);
    expect(upright.pageH).toBe(148);
    const wide = planJob(queue, {
      paperSize: "A4",
      orientation: "portrait",
      reuse: trimmed(200, 150),
      items: [item],
      now,
    });
    expect(wide.orientation).toBe("landscape");
    expect(wide.pageW).toBe(200);
    expect(wide.pageH).toBe(150);
  });

  it("still refuses a trimmed piece that is bigger than the sheet turned either way", () => {
    const plan = planJob(queue, {
      paperSize: "A4",
      orientation: "portrait",
      reuse: { mode: "trimmed", pageW: 300, pageH: 250, confirmedSafe: true },
      items: [item],
      now,
    });
    expect(plan.ok).toBe(false);
    expect(plan.errors.some((e) => e.includes("cannot be bigger"))).toBe(true);
  });

  it("keeps the squares already marked used after the start square", () => {
    const existing = new Array(8).fill(false);
    existing[7] = true;
    expect(cellsBeforeStart(4, 2, 2, 2, existing)).toEqual([true, true, true, true, true, false, false, true]);
    expect(cellsBeforeStart(4, 2, 1, 1, existing)).toEqual([false, false, false, false, false, false, false, true]);
  });

  it("keeps a sheet of the same name for another paper or orientation when a sheet is saved", () => {
    const saved = [
      { name: "Shelf 1", paperSize: "A4", orientation: "portrait" },
      { name: "Shelf 1", paperSize: "A4", orientation: "landscape" },
      { name: "Shelf 1", paperSize: "Letter", orientation: "portrait" },
      { name: "Shelf 2", paperSize: "A4", orientation: "portrait" },
    ];
    // Saving an A4 landscape "Shelf 1" replaces only that one sheet.
    expect(sheetsKeptWhenSaving(saved, "Shelf 1", "A4", "landscape")).toEqual([saved[0], saved[2], saved[3]]);
    // A sheet saved before orientations existed is portrait, and is replaced by a portrait save of the same name.
    expect(sheetsKeptWhenSaving([{ name: "Old", paperSize: "A4" }], "Old", "A4", "portrait")).toEqual([]);
    expect(sheetsKeptWhenSaving(null, "Any", "A4")).toEqual([]);
  });
});

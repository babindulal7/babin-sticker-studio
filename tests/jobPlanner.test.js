import { describe, it, expect } from "vitest";
import {
  planJob,
  expandQueue,
  queueLabelCount,
  batchCount,
  makeJobId,
  qrVersionFor,
  planBlockReason,
  MAX_COPIES_PER_ENTRY,
} from "../src/utils/jobPlanner.js";
import { checkJobIdentities, libraryClashes, identityReportCsv } from "../src/utils/assetIdentity.js";
import { cutterSpacing } from "../src/utils/cutterUtils.js";
import { qrOuterMm, qrSizeMm } from "../src/config/tokens.js";

const fx3 = { id: "i1", sku: "CAM-FX3-01", name: "Sony FX3", category: "Camera" };
const lens = { id: "i2", sku: "LNS-SIG-2470", name: "Sigma 24-70", category: "Lens" };
const line = (item, templateId, qty = 1, extra = {}) => ({
  item,
  templateId,
  qty,
  sequenceConfig: { enabled: qty > 1 && !extra.copies },
  options: { theme: "light", codeType: "qr" },
  ...extra,
});
const fixedNow = new Date("2026-12-09T10:00:00Z");

describe("expanding the queue", () => {
  it("builds one label per unit with numbered codes", () => {
    const labels = expandQueue([line(fx3, "t3", 3)]);
    expect(labels.map((l) => l.sku)).toEqual(["CAM-FX3-01", "CAM-FX3-02", "CAM-FX3-03"]);
    expect(labels.every((l) => l.numbered)).toBe(true);
  });

  it("builds only the labels of the requested batch", () => {
    const queue = [line(fx3, "t3", 400), line(lens, "t2x", 400), line(fx3, "t1", 400)];
    expect(queueLabelCount(queue)).toBe(1200);
    expect(batchCount(queue, 500)).toBe(3);
    const second = expandQueue(queue, { batch: 1, maxLabels: 500 });
    expect(second).toHaveLength(500);
    expect(second[0].entryIndex).toBe(1);
    expect(second[0].copyIndex).toBe(100);
    expect(expandQueue(queue, { batch: 2, maxLabels: 500 })).toHaveLength(200);
  });

  it("caps a single queue line", () => {
    expect(expandQueue([line(fx3, "t3", 100000)])).toHaveLength(MAX_COPIES_PER_ENTRY);
  });
});

describe("planning a job", () => {
  it("places every label once and reports a manifest", () => {
    const plan = planJob([line(fx3, "t3", 3), line(lens, "t2x", 2)], {
      paperSize: "A4",
      items: [fx3, lens],
      now: fixedNow,
    });
    expect(plan.ok).toBe(true);
    expect(plan.counts).toMatchObject({ requested: 5, placed: 5, unplaced: 0 });
    expect(plan.pages).toHaveLength(1);
    expect(plan.pages[0].pageId).toBe(`${plan.jobId}-p1`);
    const expected = Object.fromEntries(plan.manifest.expected.map((r) => [`${r.sku}|${r.templateId}`, r.count]));
    expect(expected).toEqual({
      "CAM-FX3-01|t3": 1,
      "CAM-FX3-02|t3": 1,
      "CAM-FX3-03|t3": 1,
      "LNS-SIG-2470-01|t2x": 1,
      "LNS-SIG-2470-02|t2x": 1,
    });
    expect(plan.manifest.pages[0].placements).toHaveLength(5);
  });

  it("keeps the same job id for the same job and changes it for a different one", () => {
    const a = planJob([line(fx3, "t3", 2)], { now: fixedNow, items: [fx3] });
    const b = planJob([line(fx3, "t3", 2)], { now: fixedNow, items: [fx3] });
    const c = planJob([line(fx3, "t3", 3)], { now: fixedNow, items: [fx3] });
    expect(a.jobId).toBe(b.jobId);
    expect(a.jobId === c.jobId).toBe(false);
    expect(a.jobId).toMatch(/^J-20261209-[0-9a-z]{6}$/);
    expect(makeJobId([], "A4", fixedNow)).toMatch(/^J-20261209-/);
  });

  it("blocks a label too big for the sheet and says how to fix it", () => {
    const plan = planJob([line(fx3, "t1", 1), line(lens, "t4", 1)], {
      paperSize: "A4",
      sheetMargin: 100,
      items: [fx3, lens],
    });
    expect(plan.ok).toBe(false);
    expect(plan.unplaced).toHaveLength(1);
    expect(plan.unplaced[0]).toMatchObject({
      sku: "LNS-SIG-2470",
      templateId: "t4",
      size: "100 x 45 mm",
    });
    expect(plan.unplaced[0].reason).toContain("larger than the printable area");
    expect(planBlockReason(plan)).toContain("cannot be placed");
  });

  it("keeps cutter sheets clear of the marks and gives every label its gap", () => {
    const queue = [line(fx3, "t2x", 30), line(lens, "t1", 40)];
    const cutter = cutterSpacing({ cutterBleedMm: 1.5 });
    const plan = planJob(queue, { paperSize: "A4", cutter, items: [fx3, lens] });
    expect(plan.errors).toEqual([]);
    expect(plan.counts.placed).toBe(70);
    plan.pages.forEach((page) =>
      page.items.forEach((p) => {
        expect(p.x).toBeGreaterThanOrEqual(cutter.margin - 1e-6);
        expect(p.y).toBeGreaterThanOrEqual(cutter.margin - 1e-6);
      })
    );
  });

  it("gives each roll label its own page", () => {
    const plan = planJob([line(fx3, "t3", 2), line(lens, "t2x", 1)], {
      paperSize: "Roll",
      items: [fx3, lens],
    });
    expect(plan.ok).toBe(true);
    expect(plan.pages).toHaveLength(3);
    expect(plan.pages[2].items[0]).toMatchObject({ x: 0, y: 0, w: 51, h: 25 });
  });

  it("refuses a queue line asking for more than the per-line limit", () => {
    const plan = planJob([line(fx3, "t1", MAX_COPIES_PER_ENTRY + 1)], { items: [fx3] });
    expect(plan.ok).toBe(false);
    expect(plan.errors[0]).toContain(`at most ${MAX_COPIES_PER_ENTRY}`);
  });

  it("splits a big queue into batches", () => {
    const plan = planJob([line(fx3, "t1", 300), line(lens, "t1", 300)], {
      maxLabels: 250,
      batch: 2,
      items: [fx3, lens],
    });
    expect(plan.batches).toBe(3);
    expect(plan.counts.requested).toBe(100);
    expect(plan.warnings.some((w) => w.includes("3 batches"))).toBe(true);
  });

  it("warns when a QR code would be too small to scan on the thermal roll", () => {
    const longSku = { id: "x", sku: "GRIP-MATTHEWS-CSTAND-40-KIT-0001", name: "C-stand" };
    const plan = planJob([line(longSku, "t1", 1)], {
      paperSize: "Roll",
      settings: { codeOnSmallLabels: true },
      items: [longSku],
    });
    expect(plan.warnings.some((w) => w.includes("below the 0.375 mm"))).toBe(true);
    const ok = planJob([line(fx3, "t3", 1)], { paperSize: "Roll", items: [fx3] });
    expect(ok.warnings).toEqual([]);
  });

  it("names the label size and a module that really is below the minimum, as a warning only", () => {
    // Lower-case keeps the encoder in byte mode, so the code is dense. Its module is just under 0.25 mm; two decimals
    // would show it as 0.25, the minimum it is below, so the warning shows three.
    const denseSku = { id: "x", sku: `code-${"abcdefghijklmnopqrstuvwxyz".repeat(3).slice(0, 38)}`, name: "Round" };
    const plan = planJob([{ item: denseSku, templateId: "tcr20", qty: 1, options: {} }], {
      paperSize: "A4",
      items: [denseSku],
      now: fixedNow,
    });
    expect(plan.ok).toBe(true);
    expect(plan.errors).toEqual([]);
    const qrWarnings = plan.warnings.filter((w) => w.includes("QR code"));
    expect(qrWarnings).toHaveLength(1);
    const [warning] = qrWarnings;
    expect(warning).toContain("below the 0.25 mm per dot");
    expect(warning).toContain("on 20 x 20 mm");
    const module = Number(/\(([\d.]+) mm per dot\)/.exec(warning)?.[1]);
    expect(module).toBeGreaterThanOrEqual(0.245);
    expect(module).toBeLessThan(0.25);
  });

  it("refuses an empty queue", () => {
    const plan = planJob([], {});
    expect(plan.ok).toBe(false);
    expect(planBlockReason(plan)).toBe("The print queue is empty.");
  });
});

describe("asset identity", () => {
  it("warns, but still prints, the same SKU twice on one size unless marked as copies", () => {
    const twice = planJob([line(fx3, "t3", 1), line(fx3, "t3", 1)], { items: [fx3] });
    expect(twice.ok).toBe(true);
    expect(twice.identity.duplicates[0]).toMatchObject({ sku: "CAM-FX3-01", count: 2 });
    expect(twice.warnings.some((w) => w.includes("will print 2 times"))).toBe(true);
    const copies = planJob([line(fx3, "t3", 2, { copies: true })], { items: [fx3] });
    expect(copies.ok).toBe(true);
    expect(copies.labels.map((l) => l.sku)).toEqual(["CAM-FX3-01", "CAM-FX3-01"]);
  });

  it("allows one SKU on different sizes: a body label and a hidden tag", () => {
    const plan = planJob([line(fx3, "t3", 1), line(fx3, "tp", 1)], { items: [fx3] });
    expect(plan.ok).toBe(true);
  });

  it("warns about numbering that would reuse another item's SKU", () => {
    const other = { id: "i9", sku: "CAM-FX3-02", name: "Second FX3" };
    const plan = planJob([line(fx3, "t3", 3)], { items: [fx3, other] });
    expect(plan.ok).toBe(true);
    expect(plan.warnings.some((w) => w.includes("already the SKU"))).toBe(true);
    expect(plan.identity.collisions[0]).toMatchObject({ sku: "CAM-FX3-02", owner: "Second FX3" });
  });

  it("warns that numbered codes not in the library are new", () => {
    const plan = planJob([line(lens, "t2x", 2)], { items: [lens] });
    expect(plan.ok).toBe(true);
    expect(plan.identity.newCodes).toEqual(["LNS-SIG-2470-01", "LNS-SIG-2470-02"]);
    expect(plan.warnings[0]).toContain("Add them to the rental system");
    expect(plan.identity.sequences[0]).toMatchObject({
      first: "LNS-SIG-2470-01",
      last: "LNS-SIG-2470-02",
      count: 2,
    });
  });

  it("warns when printing a SKU two library items share", () => {
    const twin = { id: "i3", sku: "cam-fx3-01 ", name: "Old FX3 record" };
    expect(libraryClashes([fx3, twin])).toHaveLength(1);
    const plan = planJob([line(fx3, "t3", 1)], { items: [fx3, twin] });
    expect(plan.ok).toBe(true);
    expect(plan.warnings.some((w) => w.includes("used by 2 items"))).toBe(true);
  });

  it("writes a duplicate report", () => {
    const labels = expandQueue([line(fx3, "t3", 1), line(fx3, "t3", 1)]);
    const csv = identityReportCsv(checkJobIdentities(labels, [fx3]));
    expect(csv).toContain('"duplicate in job","CAM-FX3-01","2 x 70 x 30 mm"');
  });
});

describe("QR sizes", () => {
  it("match the label layouts", () => {
    expect(qrOuterMm("t1")).toBeCloseTo(8.2, 5);
    expect(qrOuterMm("tc")).toBe(12);
    expect(qrOuterMm("t3")).toBe(25);
    expect(qrOuterMm("t2x")).toBe(20);
    expect(qrOuterMm("t4")).toBe(37);
    expect(qrOuterMm("t4", { hasContents: true })).toBe(39);
    expect(qrOuterMm("tq")).toBe(0);
    // framed on white: 1.2 mm margin and 0.3 mm frame each side
    expect(qrSizeMm("t3", { theme: "light" })).toBeCloseTo(22, 5);
    expect(qrSizeMm("t1", { theme: "light" })).toBeCloseTo(8.2, 5);
  });

  it("picks the QR version from the SKU length", () => {
    expect(qrVersionFor("CAM-FX3-01")).toBe(1);
    expect(qrVersionFor("X".repeat(15))).toBe(2);
    expect(qrVersionFor("X".repeat(30))).toBe(3);
  });
});

describe("partly used sheets", () => {
  const queue = [line(fx3, "t3", 12)];
  const used = [{ x: 0, y: 0, w: 210, h: 150 }];

  it("keeps labels off the used part of the first sheet only", () => {
    const plan = planJob(queue, {
      reuse: { mode: "refeed", used, confirmedSafe: true },
      items: [fx3],
    });
    expect(plan.errors).toEqual([]);
    expect(plan.ok).toBe(true);
    plan.pages[0].items.forEach((p) => expect(p.y).toBeGreaterThanOrEqual(150));
    expect(plan.pages.length).toBeGreaterThan(1);
    expect(plan.pages[1].items.some((p) => p.y < 150)).toBe(true);
    expect(plan.manifest.reuse).toMatchObject({ mode: "refeed" });
  });

  it("needs the sheet confirmed safe to feed", () => {
    const plan = planJob(queue, {
      reuse: { mode: "refeed", used, confirmedSafe: false },
      items: [fx3],
    });
    expect(plan.ok).toBe(false);
    expect(plan.errors.some((e) => e.includes("safe to feed"))).toBe(true);
  });

  it("refuses a used area over a cutter mark", () => {
    const cutter = cutterSpacing({});
    const plan = planJob(queue, {
      cutter,
      reuse: { mode: "refeed", used: [{ x: 0, y: 0, w: 30, h: 30 }], confirmedSafe: true },
      items: [fx3],
    });
    expect(plan.errors.some((e) => e.includes("covers a cutter mark"))).toBe(true);
  });

  it("prints on trimmed pieces of the size given, within limits", () => {
    const plan = planJob([line(fx3, "t3", 4)], {
      reuse: { mode: "trimmed", pageW: 105, pageH: 148, confirmedSafe: true },
      items: [fx3],
    });
    expect(plan.ok).toBe(true);
    expect([plan.pageW, plan.pageH]).toEqual([105, 148]);
    plan.pages.forEach((page) => page.items.forEach((p) => expect(p.x + p.w).toBeLessThanOrEqual(105)));
    const tiny = planJob(queue, {
      reuse: { mode: "trimmed", pageW: 60, pageH: 100, confirmedSafe: true },
      items: [fx3],
    });
    expect(tiny.errors[0]).toContain("at least 89 x 127 mm");
    const cut = planJob(queue, {
      cutter: cutterSpacing({}),
      reuse: { mode: "trimmed", pageW: 105, pageH: 148, confirmedSafe: true },
      items: [fx3],
    });
    expect(cut.errors.some((e) => e.includes("cannot go through the cutter"))).toBe(true);
  });

  it("reproduces the same layout for the same saved sheet", () => {
    const a = planJob(queue, {
      reuse: { mode: "refeed", used, confirmedSafe: true },
      items: [fx3],
    });
    const b = planJob(queue, {
      reuse: { mode: "refeed", used, confirmedSafe: true },
      items: [fx3],
    });
    expect(JSON.stringify(a.manifest.pages)).toBe(JSON.stringify(b.manifest.pages));
  });
});

describe("paper use", () => {
  it("reports sheets, fill and waste", () => {
    const plan = planJob([line(fx3, "t2x", 35)], { items: [fx3] });
    expect(plan.stats.sheets).toBe(1);
    expect(plan.stats.labelArea).toBe(35 * 51 * 25);
    expect(plan.stats.wasteArea).toBeCloseTo(210 * 297 - 35 * 51 * 25, 3);
    expect(plan.stats.utilization).toBeGreaterThan(0.7);
    expect(plan.manifest.stats.sheets).toBe(1);
  });

  it("does not count the used part of a re-fed sheet as waste", () => {
    const used = [{ x: 0, y: 0, w: 210, h: 100 }];
    const plan = planJob([line(fx3, "t3", 2)], {
      reuse: { mode: "refeed", used, confirmedSafe: true },
      items: [fx3],
    });
    expect(plan.stats.paperArea).toBe(210 * 297 - 210 * 100);
  });
});

describe("QR preflight and contents parity", () => {
  it("blocks printing when custom-url QR is empty or invalid and showQr is enabled", () => {
    for (const customUrl of ["", "javascript:alert(1)"]) {
      const blocked = planJob(
        [
          {
            ...line(fx3, "t3", 1),
            options: { codeType: "qr", qrConfig: { version: 2, mode: "custom-url", customUrl, showQr: true } },
          },
        ],
        { items: [fx3] }
      );
      expect(blocked.ok).toBe(false);
      expect(blocked.errors.some((e) => e.includes("no valid payload"))).toBe(true);
    }
    const disabled = planJob(
      [
        {
          ...line(fx3, "t3", 1),
          options: { codeType: "qr", qrConfig: { version: 2, mode: "custom-url", customUrl: "", showQr: false } },
        },
      ],
      { items: [fx3] }
    );
    expect(disabled.ok).toBe(true);
  });

  it("ignores item contents on templates shorter than 45 mm (tsq barcode/QR parity)", () => {
    const withContents = { ...fx3, sku: "CAM-FX3", contents: "Body\nBattery\nCharger" };
    const plan = planJob([{ ...line(withContents, "tsq", 1), options: { codeType: "barcode" } }], {
      items: [withContents],
    });
    expect(plan.ok).toBe(true);
    // tsq falls back to QR because pad=4 leaves 32 mm slot -> barMm < 0.25 mm (matches StickerRender).
    expect(plan.warnings.some((w) => w.includes("barcode has"))).toBe(false);
  });
});

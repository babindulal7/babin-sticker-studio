import { describe, it, expect } from "vitest";
import { planJob } from "../src/utils/jobPlanner.js";
import { normalizeMediaProfile, presetMediaProfiles } from "../src/utils/mediaProfiles.js";

const fx3 = { id: "i1", sku: "CAM-FX3-01", name: "Sony FX3", category: "Camera" };
const lens = { id: "i2", sku: "LNS-SIG-2470", name: "Sigma 24-70", category: "Lens" };
const mic = { id: "i3", sku: "MIC-LAV-01", name: "Lav mic", category: "Audio" };
const items = [fx3, lens, mic];
const line = (item, templateId, qty = 1) => ({
  item,
  templateId,
  qty,
  sequenceConfig: { enabled: qty > 1 },
  options: { theme: "light", codeType: "qr" },
});
const fixedNow = new Date("2026-12-09T10:00:00Z");
const preset = (id) => presetMediaProfiles().find((p) => p.id === id);
const dieCut = preset("media-thermal-62x29-die-cut");
const continuous = preset("media-thermal-continuous");
const inkjetA4 = preset("media-inkjet-a4");
// Where every label lands: the same positions and sizes give the same sheets and rolls.
const layout = (plan) => plan.pages.map((page) => page.items.map((p) => [p.entry.sku, p.t.id, p.x, p.y, p.w, p.h]));

describe("stock in the job plan", () => {
  it("prints labels that match a die-cut stock, and records the stock in the manifest", () => {
    const plan = planJob([line(fx3, "t2m", 2)], {
      paperSize: "Roll",
      media: dieCut,
      items,
      now: fixedNow,
    });
    expect(plan.errors).toEqual([]);
    expect(plan.ok).toBe(true);
    expect(plan.stock).toMatchObject({ profile: dieCut.name, geometry: "die_cut", groups: [] });
    expect(plan.manifest.media).toMatchObject({
      id: "media-thermal-62x29-die-cut",
      version: 1,
      rollWidthMm: 62,
      labelLengthMm: 29,
    });
  });

  it("holds labels that do not match a die-cut stock, and blocks the job until they are moved", () => {
    const plan = planJob([line(fx3, "t2m", 1), line(lens, "t1", 2)], {
      paperSize: "Roll",
      media: dieCut,
      items,
      now: fixedNow,
    });
    expect(plan.ok).toBe(false);
    expect(plan.errors.join(" ")).toContain("2 labels 32 x 10 mm");
    expect(plan.stock.groups).toHaveLength(1);
    expect(plan.stock.groups[0]).toMatchObject({ size: "32 x 10 mm", count: 2 });
  });

  it("blocks labels wider than a roll that has a width set", () => {
    const narrow = normalizeMediaProfile({ ...continuous, rollWidthMm: 62 });
    const plan = planJob([line(fx3, "t3", 1)], {
      paperSize: "Roll",
      media: narrow,
      items,
      now: fixedNow,
    });
    expect(plan.ok).toBe(false);
    expect(plan.errors.join(" ")).toContain("wider than the loaded 62 mm roll");
  });

  it("a continuous roll with no width set prints any label, as it did before stock profiles", () => {
    const queue = [line(fx3, "t3", 1), line(lens, "t4", 1)];
    const withStock = planJob(queue, {
      paperSize: "Roll",
      media: continuous,
      items,
      now: fixedNow,
    });
    const without = planJob(queue, { paperSize: "Roll", items, now: fixedNow });
    expect(withStock.ok).toBe(true);
    expect(layout(withStock)).toEqual(layout(without));
  });

  it("the standard inkjet stock lays out sheets exactly as a job with no stock does", () => {
    const queue = [line(fx3, "t3", 3), line(lens, "t2x", 2), line(mic, "t1", 4)];
    const plain = planJob(queue, { paperSize: "A4", items, now: fixedNow });
    const withStock = planJob(queue, {
      paperSize: "A4",
      sheetMargin: 5,
      sheetGap: 1.5,
      media: inkjetA4,
      items,
      now: fixedNow,
    });
    expect(layout(withStock)).toEqual(layout(plain));
    expect(withStock.jobId).toBe(plain.jobId);
    expect(withStock.ok).toBe(plain.ok);
  });
});

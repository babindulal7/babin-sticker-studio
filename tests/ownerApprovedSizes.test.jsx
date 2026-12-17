// Owner-approved sticker sizes (audit brief, wave 3B). Each preset added for them has a valid size, plans on an
// A4 sheet without errors, is listed under "More sizes" in the Designer, and has its print warnings when its name,
// SKU or code would print unreadable.

import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DesignerView } from "../src/components/designer/DesignerView.jsx";
import {
  DEFAULT_SETTINGS,
  MORE_TEMPLATE_IDS,
  SIZE_GROUPS,
  TEMPLATE_IDS,
  TEMPLATES,
  isRoundTemplate,
} from "../src/config/tokens.js";
import { LABEL_LENGTH_LIMIT_MM, ROLL_WIDTH_LIMIT_MM } from "../src/utils/mediaProfiles.js";
import { planJob } from "../src/utils/jobPlanner.js";
import { DEFAULT_LAYOUT_DRAFT } from "../src/utils/layoutDraft.js";
import { artworkPlan } from "../src/utils/layoutArtwork.js";

// The presets added for the owner-approved sizes: the eight that draw and print without a warning about their text,
// and the seven that print with warnings (see the print-warning tests). 40 x 40 and the 30 mm circle already exist as
// tsq and tcr.
const ADDED = [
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
];
// 150 x 70 mm is wider than the 120 mm roll limit. It is a preset printed on sheets, so it is checked against A4 instead
// (210 mm less the 5 mm default margin on each side).
const WIDER_THAN_ROLL = ["t15070"];
const A4_USABLE_WIDTH_MM = 200;

const item = { id: "approved-size-probe", sku: "CAM-PROBE-01", name: "Synthetic Camera", category: "Camera" };
// A long name with a short name, and a long SKU: the case the drawn label has the least room for.
const LONG = {
  id: "lens-probe",
  sku: "LEN-CH75250-01",
  name: "CHIOPT XTREME 75–250mm T3.2 Cine Zoom",
  shortName: "CHIOPT 75–250 T3.2",
  category: "Lens",
};
const EDITABLE_ITEM = { id: "eq-v1-final", sku: "CAM-FX6-V1", name: "Sony FX6", category: "Camera" };

const within = (value, [min, max]) => Number.isFinite(value) && value >= min && value <= max;
const planFor = (id, paperSize, label = LONG) =>
  planJob([{ item: label, templateId: id, qty: 1, copies: true }], {
    paperSize,
    settings: DEFAULT_SETTINGS,
    items: [label],
  });

describe("owner-approved size presets", () => {
  it("lists each added preset once, under More sizes and not in the main size groups", () => {
    for (const id of ADDED) {
      expect(TEMPLATE_IDS.filter((x) => x === id)).toHaveLength(1);
      expect(MORE_TEMPLATE_IDS).toContain(id);
      expect(SIZE_GROUPS.map((g) => g.templateId)).not.toContain(id);
    }
  });

  it("finds 150 x 70 mm as the only added preset wider than the roll limit", () => {
    expect(ADDED.filter((id) => TEMPLATES[id].w > ROLL_WIDTH_LIMIT_MM[1])).toEqual(WIDER_THAN_ROLL);
  });

  it.each(ADDED)("%s has a valid size", (id) => {
    const t = TEMPLATES[id];
    const circle = t.shape === "circle";
    const widthLimit = WIDER_THAN_ROLL.includes(id)
      ? [ROLL_WIDTH_LIMIT_MM[0], A4_USABLE_WIDTH_MM]
      : ROLL_WIDTH_LIMIT_MM;
    expect(t.id).toBe(id);
    expect(within(t.w, widthLimit)).toBe(true);
    expect(within(t.h, LABEL_LENGTH_LIMIT_MM)).toBe(true);
    if (circle) expect(t.w).toBe(t.h);
    expect(isRoundTemplate(t)).toBe(circle);
    expect(t.size).toBe(circle ? `${t.w} mm circle` : `${t.w} x ${t.h} mm`);
    expect(Number.isFinite(t.bleed) && t.bleed >= 0).toBe(true);
    expect(Number.isFinite(t.safe) && t.safe > 0 && t.safe < Math.min(t.w, t.h) / 2).toBe(true);
    expect(t.name.trim()).not.toBe("");
    expect(t.desc.trim()).not.toBe("");
  });

  it.each(ADDED)("%s plans on an A4 sheet without errors", (id) => {
    const plan = planFor(id, "A4", item);
    expect(plan.errors).toEqual([]);
    expect(plan.ok).toBe(true);
    expect(plan.counts.placed).toBe(1);
  });

  it("shows every added preset in the Designer's More sizes list", () => {
    const html = renderToStaticMarkup(
      <DesignerView
        items={[item]}
        selectedItem={item}
        batch={[]}
        templateId="t3"
        setTemplateId={() => {}}
        setSelectedItem={() => {}}
        onAddToQueue={() => {}}
        settings={DEFAULT_SETTINGS}
      />
    );
    for (const id of ADDED) expect(html).toContain(`data-size-id="${id}"`);
  });
});

describe("print warnings for the added sizes", () => {
  // [preset, a name is cut short on its label, a SKU is shrunk below the readable size]
  const TEXT_WARNINGS = [
    ["tsq20", true, true],
    ["tsq25", true, true],
    ["t3020", true, false],
    ["tcr20", true, true],
    ["tcr25", true, true],
    ["t4025", false, false],
    ["t5025", false, false],
    ["t5030", false, false],
    ["t6020", false, false],
    ["t7550", false, false],
    ["t10060", false, false],
    ["t10040", false, false],
    ["tcr40", false, false],
    ["tcr50", false, false],
  ];

  it.each(TEXT_WARNINGS)(
    "%s names a cut name and a small SKU before printing when they would be unreadable",
    (id, cut, small) => {
      const warnings = planFor(id, "A4").warnings;
      expect(warnings.some((w) => /a name cut short/.test(w))).toBe(cut);
      expect(warnings.some((w) => /reads as text/.test(w))).toBe(small);
    }
  );

  it("does not name the 20 mm square's code below 0.25 mm per dot: its squares print at 0.257 mm", () => {
    expect(planFor("tsq20", "A4").warnings.some((w) => /below the 0\.25 mm per dot/.test(w))).toBe(false);
  });

  it("still names a code below 0.25 mm per dot when its payload is too long for the 20 mm square", () => {
    const longSku = { ...LONG, sku: "LEN-CH75250-01-ABCDEFGHIJKLMNOPQRSTUVWXYZ-0123456789" };
    expect(planFor("tsq20", "A4", longSku).warnings.some((w) => /below the 0\.25 mm per dot/.test(w))).toBe(true);
  });

  it("warns that 150 x 70 mm is blocked by the roll limit on a roll, and not on a sheet", () => {
    expect(planFor("t15070", "Roll").warnings.some((w) => /120 mm roll limit/.test(w))).toBe(true);
    expect(planFor("t15070", "A4").warnings.some((w) => /roll limit/.test(w))).toBe(false);
  });

  it("keeps the default editable caption and rows on the added sizes that needed room", () => {
    // 40 x 25 mm: the caption takes two lines of 1.8 mm; 25 x 25 mm: the caption takes the full safe width.
    for (const id of ["t4025", "tsq25"]) {
      expect(artworkPlan(DEFAULT_LAYOUT_DRAFT, EDITABLE_ITEM, null, id).text.caption.fits).toBe(true);
    }
  });
});

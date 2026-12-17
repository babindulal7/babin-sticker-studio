// Owner-approved sticker sizes (audit brief, wave 3B). Each preset added for them has a valid size, plans on an
// A4 sheet without errors, and is listed under "More sizes" in the Designer.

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

// The presets added for the owner-approved sizes. The other approved sizes were left out because the renderer or the
// planner cannot carry them without new layout geometry; 40 x 40 and the 30 mm circle already exist as tsq and tcr.
const ADDED = ["t5025", "t5030", "t6020", "t7550", "t10060", "t10040", "tcr40", "tcr50"];

const item = { id: "approved-size-probe", sku: "CAM-PROBE-01", name: "Synthetic Camera", category: "Camera" };

const within = (value, [min, max]) => Number.isFinite(value) && value >= min && value <= max;

describe("owner-approved size presets", () => {
  it("lists each added preset once, under More sizes and not in the main size groups", () => {
    for (const id of ADDED) {
      expect(TEMPLATE_IDS.filter((x) => x === id)).toHaveLength(1);
      expect(MORE_TEMPLATE_IDS).toContain(id);
      expect(SIZE_GROUPS.map((g) => g.templateId)).not.toContain(id);
    }
  });

  it.each(ADDED)("%s has a valid size", (id) => {
    const t = TEMPLATES[id];
    const circle = t.shape === "circle";
    expect(t.id).toBe(id);
    expect(within(t.w, ROLL_WIDTH_LIMIT_MM)).toBe(true);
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
    const plan = planJob([{ item, templateId: id, qty: 1, copies: true }], {
      paperSize: "A4",
      settings: DEFAULT_SETTINGS,
      items: [item],
    });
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

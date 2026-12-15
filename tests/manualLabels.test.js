import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  MANUAL_LIMITS,
  isManualItem,
  manualLabelCodes,
  manualLabelItem,
  manualLabelProblems,
} from "../src/utils/manualLabels.js";
import { labelQrContent, labelShopLink, parseSkuSeed } from "../src/config/tokens.js";
import { checkJobIdentities, identityReportCsv } from "../src/utils/assetIdentity.js";
import { expandQueue, planJob } from "../src/utils/jobPlanner.js";
import { addToQueue } from "../src/utils/queueAdd.js";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";

const LIBRARY = [
  { id: "a", sku: "CAM-FX3-01", name: "Sony FX3 Camera Body", category: "Camera" },
  { id: "b", sku: "BR-0009", name: "Old shelf tag item", category: "Accessories" },
];
const OPTIONS = { theme: "light", codeType: "qr" };
const numbered = (code) => {
  const seed = parseSkuSeed(code);
  return { enabled: true, prefix: seed.prefix, start: seed.start, pad: seed.pad };
};

describe("Manual label item", () => {
  it("is marked manual, trims the typed text and is never a Library id", () => {
    const item = manualLabelItem({ title: "  Rack A, shelf 3 ", badge: " rack ", code: " RACK-A-03 " });
    expect(item).toMatchObject({
      manual: true,
      name: "Rack A, shelf 3",
      sku: "RACK-A-03",
      badge: "rack",
      category: "Manual",
    });
    expect(item.id).toBe("manual:RACK-A-03");
    expect(isManualItem(item)).toBe(true);
    expect(isManualItem(LIBRARY[0])).toBe(false);
  });

  it("cuts text to the limits", () => {
    const item = manualLabelItem({ title: "x".repeat(99), badge: "y".repeat(99), code: "C1" });
    expect(item.name).toHaveLength(MANUAL_LIMITS.titleChars);
    expect(item.badge).toHaveLength(MANUAL_LIMITS.badgeChars);
  });
});

describe("Manual label checks", () => {
  const ok = { title: "Rack A", code: "RACK-A-03" };

  it("accepts a typed label with a free code", () => {
    expect(manualLabelProblems(ok, { qty: 3, items: LIBRARY })).toEqual([]);
  });

  it("asks for the text and the code", () => {
    const problems = manualLabelProblems({ title: " ", code: "" }, { items: LIBRARY });
    expect(problems).toContain("Type the label text.");
    expect(problems.some((p) => p.startsWith("Type a code"))).toBe(true);
  });

  it("refuses codes with spaces, a # or other characters scanners may read differently", () => {
    for (const code of ["RACK A", "RACK#1", "-RACK", "RÄCK", "rack?1"]) {
      expect(manualLabelProblems({ ...ok, code }, { items: LIBRARY }).join(" ")).toContain("Use only letters");
    }
    expect(manualLabelProblems({ ...ok, code: "loc_2/b.1" }, { items: LIBRARY })).toEqual([]);
  });

  it("refuses a code longer than the limit, and a count of none or over the limit", () => {
    expect(manualLabelProblems({ ...ok, code: "C".repeat(33) }, { items: LIBRARY }).join(" ")).toContain(
      "32 characters"
    );
    expect(manualLabelProblems(ok, { qty: 0, items: LIBRARY })).toContain("Choose at least 1 label.");
    expect(manualLabelProblems(ok, { qty: 501, items: LIBRARY }).join(" ")).toContain("at most 500");
  });

  it("refuses a code that is already a Library SKU, whatever its case", () => {
    const problems = manualLabelProblems({ ...ok, code: "cam-fx3-01" }, { items: LIBRARY });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('already the SKU of "Sony FX3 Camera Body"');
  });

  it("refuses a numbered series that runs into a Library SKU", () => {
    const fields = { title: "Shelf", code: "BR-0007" };
    const problems = manualLabelProblems(fields, { qty: 4, sequenceConfig: numbered("BR-0007"), items: LIBRARY });
    expect(problems.join(" ")).toContain('BR-0009 is already the SKU of "Old shelf tag item"');
    // Two labels stop before BR-0009.
    expect(manualLabelProblems(fields, { qty: 2, sequenceConfig: numbered("BR-0007"), items: LIBRARY })).toEqual([]);
  });
});

describe("Manual numbered series (custom designer test CDT-3)", () => {
  it("BR-0007 numbered four times gives BR-0007 to BR-0010, keeping the leading zeros", () => {
    const item = manualLabelItem({ title: "Case", code: "BR-0007" });
    expect(manualLabelCodes(item, 4, numbered("BR-0007"))).toEqual(["BR-0007", "BR-0008", "BR-0009", "BR-0010"]);
  });

  it("prints exactly the requested count, one label per code, with no Library item made", () => {
    const item = manualLabelItem({ title: "Case", code: "BR-0007" });
    const { queue, added } = addToQueue([], {
      item,
      templateId: "t3",
      count: 4,
      sequenceConfig: numbered("BR-0007"),
      options: OPTIONS,
    });
    expect(added).toBe(4);
    const labels = expandQueue(queue);
    expect(labels.map((l) => l.sku)).toEqual(["BR-0007", "BR-0008", "BR-0009", "BR-0010"]);
    expect(labels.every((l) => l.item.manual === true)).toBe(true);
    const plan = planJob(queue, { paperSize: "A4", items: [LIBRARY[0]] });
    expect(plan.ok).toBe(true);
    expect(plan.labels).toHaveLength(4);
    // A manual code is not gear, so it gets no "add it to the rental system" warning.
    expect(plan.identity.newCodes).toEqual([]);
  });

  it("copies of one code stay one code", () => {
    const item = manualLabelItem({ title: "Studio door", code: "LOC-STUDIO" });
    expect(manualLabelCodes(item, 3, { enabled: false })).toEqual(["LOC-STUDIO"]);
  });
});

describe("Manual labels in the identity check", () => {
  it("warns about a manual label whose code is a Library SKU, numbered or not", () => {
    const item = manualLabelItem({ title: "Shelf", code: "CAM-FX3-01" });
    const labels = expandQueue([{ item, templateId: "t3", qty: 1, sequenceConfig: { enabled: false }, options: {} }]);
    const identity = checkJobIdentities(labels, LIBRARY);
    expect(identity.errors).toEqual([]);
    expect(identity.warnings.some((w) => w.includes("The manual label code CAM-FX3-01"))).toBe(true);
    expect(identity.manualClashes).toEqual([{ sku: "CAM-FX3-01", owner: "Sony FX3 Camera Body" }]);
    expect(identityReportCsv(identity)).toContain('"manual label uses a library SKU","CAM-FX3-01"');
  });

  it("names a clash once even when several copies print", () => {
    const item = manualLabelItem({ title: "Shelf", code: "CAM-FX3-01" });
    const labels = expandQueue([
      { item, templateId: "t3", qty: 3, copies: true, sequenceConfig: { enabled: false }, options: {} },
    ]);
    expect(
      checkJobIdentities(labels, LIBRARY).warnings.filter((w) => w.includes("The manual label code"))
    ).toHaveLength(1);
  });

  it("does not treat the first numbered code as the label's own Library item", () => {
    // Without the manual check, a series whose first code is a Library SKU would pass as that item's own units.
    const item = manualLabelItem({ title: "Shelf", code: "BR-0009" });
    const labels = expandQueue([{ item, templateId: "t3", qty: 2, sequenceConfig: numbered("BR-0009"), options: {} }]);
    expect(checkJobIdentities(labels, LIBRARY).warnings.some((w) => w.includes("BR-0009"))).toBe(true);
  });
});

describe("Manual label QR and drawing", () => {
  const item = manualLabelItem({ title: "Rack A, shelf 3", badge: "rack", code: "RACK-A-03" });

  it("holds the bare code in the QR at every size, never a shop link", () => {
    expect(labelShopLink(item)).toBe("");
    for (const templateId of ["t1", "t2", "t3", "t4"]) expect(labelQrContent(item, templateId)).toBe("RACK-A-03");
  });

  it("shows the typed corner word and no gear icon or equipment type", () => {
    const html = renderToStaticMarkup(React.createElement(StickerRender, { templateId: "t3", item, scale: 3 }));
    expect(html).toContain("RACK");
    expect(html).toContain("Rack A, shelf 3");
    expect(html).not.toContain("ACCESSORIES");
    const bare = renderToStaticMarkup(
      React.createElement(StickerRender, { templateId: "t3", item: { ...item, badge: "" }, scale: 3 })
    );
    expect(bare).not.toContain("ACCESSORIES");
  });
});

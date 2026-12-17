// The QR panel's name, SKU and QR placement toggles say when a compact or round label does not draw them, the same
// way the logo position control does (logoPositionNote). The QR placement moves nothing on any compact or round
// layout, and a tp or tq tag draws no name line, so the note shows there. Hiding the SKU changes every compact and
// round label, and hiding the name reshapes the rest (labelReflow.test.jsx), so no note shows for them.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { qrToggleNote } from "../src/components/sticker/StickerRender.jsx";
import { QrSettingsPanel } from "../src/components/designer/QrSettingsPanel.jsx";
import { DEFAULT_SETTINGS, TEMPLATES } from "../src/config/tokens.js";
import { DEFAULT_QR_DESIGN_CONFIG } from "../src/utils/qrIdentity.js";

const NOTE = "Not used on this label's layout.";
// The 45 x 15 and 38 x 19 mm compact labels, the cable flag, the tags, the square, the round and the oval.
const COMPACT_ROUND_IDS = [
  "t1",
  "t1l",
  "t2",
  "tc",
  "tp",
  "tq",
  "tsq",
  "tcr",
  "tov",
  "tcr20",
  "tcr25",
  "tcr40",
  "tcr50",
];
// Compact tags that draw no name line.
const NAMELESS_IDS = ["tp", "tq"];
const SIDE_LOGO_IDS = ["t2x", "t2l", "t2m", "t3", "t4"];
const GENERAL_IDS = [
  "tsq20",
  "tsq25",
  "t3020",
  "t4025",
  "t15070",
  "t5025",
  "t5030",
  "t6020",
  "t7550",
  "t10060",
  "t10040",
];

const ITEM = { id: "fx3-1", sku: "CAM-FX3-01", name: "Sony FX3", category: "Camera", qrToken: "7Kp4mN9xQ2aB" };

describe("every template belongs to exactly one layout group", () => {
  it("lists each template once", () => {
    expect([...COMPACT_ROUND_IDS, ...SIDE_LOGO_IDS, ...GENERAL_IDS].sort()).toEqual(Object.keys(TEMPLATES).sort());
  });
});

describe("the QR panel toggles say when a compact or round label does not draw them", () => {
  for (const templateId of COMPACT_ROUND_IDS) {
    it(`${templateId}: the QR placement note appears, because the placement moves nothing`, () => {
      expect(qrToggleNote(templateId, "placement")).toBe(NOTE);
    });
    it(`${templateId}: the name note appears only on a tag that draws no name`, () => {
      expect(qrToggleNote(templateId, "name")).toBe(NAMELESS_IDS.includes(templateId) ? NOTE : null);
    });
    it(`${templateId}: no SKU note, because the SKU toggle changes this label`, () => {
      expect(qrToggleNote(templateId, "sku")).toBeNull();
    });
  }

  for (const templateId of [...SIDE_LOGO_IDS, ...GENERAL_IDS]) {
    it(`${templateId}: no note on a side-logo or general layout`, () => {
      for (const toggle of ["name", "sku", "placement"]) {
        expect(qrToggleNote(templateId, toggle), toggle).toBeNull();
      }
    });
  }
});

describe("the QR panel shows those notes under its toggles", () => {
  // React writes the apostrophe in static markup as &#x27;.
  const escaped = NOTE.replace("'", "&#x27;");
  const panel = (templateId) =>
    renderToStaticMarkup(
      React.createElement(QrSettingsPanel, {
        qrConfig: DEFAULT_QR_DESIGN_CONFIG,
        onChange: () => {},
        item: ITEM,
        templateId,
        settings: DEFAULT_SETTINGS,
      })
    );
  const notesIn = (html) => html.split(escaped).length - 1;

  it("shows the placement note only on a round label, and the placement and name notes on a tp tag", () => {
    expect(notesIn(panel("tcr"))).toBe(1);
    expect(notesIn(panel("tp"))).toBe(2);
  });

  it("shows no note on a side-logo label", () => {
    expect(notesIn(panel("t3"))).toBe(0);
  });
});

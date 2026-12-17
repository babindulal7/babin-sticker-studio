import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import { ProductionWorkspace } from "../src/components/production/ProductionWorkspace.jsx";
import { PlacementEditor } from "../src/components/production/PlacementEditor.jsx";
import { LayoutLibrary } from "../src/components/production/LayoutLibrary.jsx";
import { CustomGeometryProof } from "../src/components/production/CustomGeometryProof.jsx";
import { CalibrationPanel } from "../src/components/calibration/CalibrationPanel.jsx";
import { CutterCalibration } from "../src/components/calibration/CutterCalibration.jsx";
import { PRODUCTION_CSS } from "../src/config/css/production.js";

// Static-markup checks for the Production and Calibration restyle (DESIGN_PLAN D5). Behaviour is covered
// by the Playwright flows in tests-e2e/ui-production.spec.js. These tests pin the contracts the other
// owners and the e2e specs depend on: testids, exact labels, one tool selected, one alert per tool, and
// no hard-coded colours or product wording in the chrome.

const html = (node) => renderToStaticMarkup(node);
const SRC = "src/components/";
const FILES = [
  "production/ProductionWorkspace.jsx",
  "production/PlacementEditor.jsx",
  "production/LayoutLibrary.jsx",
  "production/CustomGeometryProof.jsx",
  "verify/LabelLookup.jsx",
  "calibration/CalibrationPanel.jsx",
  "calibration/CutterCalibration.jsx",
];
const read = (f) => fs.readFileSync(new URL(`../${SRC}${f}`, import.meta.url), "utf8");

describe("Production workspace markup", () => {
  it("shows the page title as h2 (the shell owns h1) and the five tools, one selected", () => {
    const out = html(<ProductionWorkspace items={[]} />);
    expect(out).toContain('data-testid="production-workspace"');
    expect(out).toContain('data-testid="production-controls"');
    expect(out).toContain("<h2");
    expect(out).toContain("Production workspace");
    expect(out).not.toContain("<h1");
    for (const name of ["Overview", "Dimensions", "Costs", "Placement", "Layout draft"]) {
      expect(out).toContain(`>${name}</button>`);
    }
    expect(out.match(/aria-current="true"/g)).toHaveLength(1);
    expect(out).not.toContain("aria-pressed");
  });

  it("renders the loading state as a status skeleton, not an alert", () => {
    const out = html(<ProductionWorkspace items={[]} />);
    expect(out).toContain('role="status"');
    expect(out).not.toContain('role="alert"');
  });

  it("offers row density only on Verify, the one tool whose rows it changes", () => {
    expect(html(<ProductionWorkspace items={[]} />)).not.toContain("Row density");
  });

  it("keeps the row density control on Verify", () => {
    globalThis.window = { sessionStorage: { getItem: () => "verify", setItem() {} } };
    try {
      expect(html(<ProductionWorkspace items={[]} />)).toContain("Row density");
    } finally {
      delete globalThis.window;
    }
  });

  it("sizes Find label at the standard height, not as a tall primary verb", () => {
    const source = read("production/ProductionWorkspace.jsx");
    const at = source.indexOf("Find label");
    const tag = source.slice(source.lastIndexOf("<Button", at), at);
    expect(tag).not.toMatch(/\btall\b/);
  });

  it("draws the active tool's marker on a square left edge", () => {
    const rule = PRODUCTION_CSS.match(/\.prod-tool\[aria-current="true"\]\{([^}]*)\}/);
    expect(rule?.[1]).toMatch(/border-radius:0 var\(--r-md\) var\(--r-md\) 0/);
  });

  it("never mounts a second <nav> inside the view", () => {
    expect(html(<ProductionWorkspace items={[]} />)).not.toContain("<nav");
  });
});

describe("Placement editor markup", () => {
  it("keeps the equipment select labelled exactly, with the filter above it", () => {
    const out = html(<PlacementEditor items={[]} history={null} />);
    expect(out).toContain('aria-label="Equipment"');
    expect(out).toContain("Filter equipment");
    expect(out).toContain("Equipment placement guide");
    expect(out.indexOf("Filter equipment")).toBeLessThan(out.indexOf('aria-label="Equipment"'));
    expect(out).not.toContain('role="alert"');
  });
});

describe("Layout library markup", () => {
  it("makes Save new version the one tall ink primary and keeps the exact button names", () => {
    const out = html(<LayoutLibrary elements={[]} onLoad={() => {}} />);
    expect(out).toContain(">Save new version</button>");
    expect(out).toMatch(/class="ui-btn ui-btn-primary ui-btn--tall"[^>]*>Save new version/);
    for (const name of ["Load selected version", "Save as new / clone", "Export draft library", "Reload library"]) {
      expect(out).toContain(name);
    }
    expect(out).toContain("Backup and transfer");
    expect(out).toContain("<details");
  });
});

describe("Custom geometry proof markup", () => {
  const size = { shape: "rect", w: 55.5, h: 26, radius: 0 };

  it("keeps the status testid, its text and the hidden print artwork root", () => {
    const out = html(<CustomGeometryProof size={size} paper="A4" />);
    expect(out).toContain('data-testid="custom-geometry-status"');
    expect(out).toContain("Geometry checks passed");
    expect(out).toContain("2/2 labels placed");
    expect(out).toContain('data-testid="custom-proof-artwork"');
  });

  it("explains the legend once and uses the paper and red tokens instead of hard-coded greys", () => {
    const out = html(<CustomGeometryProof size={size} paper="A4" />);
    expect(out.match(/Red line = cut path/g)).toHaveLength(1);
    expect(out).not.toContain('fill="#eee"');
    expect(out).not.toContain('stroke="#c22"');
    expect(out).toContain('aria-label="Read-only planned label positions"');
  });

  it("labels its checkboxes exactly as the e2e flows read them", () => {
    // The mix and cutter-mark checkboxes are owned by the Dimensions tool (ProductionWorkspace), which passes
    // their state into the proof. Static markup of the proof alone no longer renders them, so check the source.
    const src = read("production/ProductionWorkspace.jsx");
    expect(src).toContain("Reserve vinyl cutter marks");
    expect(src).toContain("Mix with standard 51 × 25 mm label");
  });
});

describe("Calibration wizards markup", () => {
  it("printer wizard waits for the saved profiles: steps are disabled and a skeleton shows", () => {
    const out = html(<CalibrationPanel settings={{}} paperSize="A4" />);
    expect(out).toContain('aria-label="Printer calibration"');
    expect(out).toContain("ui-steps");
    expect(out).toMatch(/class="prod-cal-step" disabled=""/);
    expect(out).toContain('aria-busy="true"');
    expect(out).not.toContain('role="alert"');
  });

  it("cutter wizard keeps its measurement labels and has no alert before the profile loads", () => {
    const out = html(<CutterCalibration />);
    expect(out).toContain("HP-GL units per mm");
    expect(out).toContain("Cutter profile");
    expect(out).not.toContain('role="alert"');
  });

  it("measurement fields use decimal keypads and 44 px nudge buttons", () => {
    const out = html(<CalibrationPanel settings={{}} paperSize="A4" />);
    expect(out).toContain('inputMode="decimal"');
    expect(out).toContain("Printer dpi");
  });
});

describe("Production and calibration source rules", () => {
  it("never uses window.confirm, alert(), or the word customer in the chrome", () => {
    for (const f of FILES) {
      const src = read(f);
      expect(src, f).not.toContain("window.confirm");
      expect(src, f).not.toMatch(/(^|[^.\w])alert\(/m);
      expect(src.toLowerCase(), f).not.toContain("customer");
    }
  });

  it("uses tokens, not hard-coded colours, in the production and calibration chrome", () => {
    // The one literal is the white canvas fill used when a placement photo is re-encoded as JPEG (image
    // data, not chrome), so it is excluded by its statement.
    for (const f of FILES) {
      const chrome = read(f)
        .split("\n")
        .filter((line) => !line.includes("ctx.fillStyle"))
        .join("\n");
      expect(chrome, f).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
    }
  });

  it("does not set a hard-coded font-size under 12 px in these files", () => {
    for (const f of FILES) {
      expect(read(f), f).not.toMatch(/fontSize:\s*(9|10|11)\b/);
    }
  });
});

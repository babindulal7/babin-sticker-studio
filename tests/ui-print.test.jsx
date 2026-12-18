// Static-markup checks for the Print Queue restyle (DESIGN_PLAN D3, F3.6). Interaction lives in
// tests-e2e/ui-print.spec.js. These tests pin the DOM contracts the other owners and the e2e flows rely on.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PrintView, queueRowKeys } from "../src/components/print/PrintView.jsx";
import { SheetReuseEditor, CELL_MM } from "../src/components/print/SheetReuseEditor.jsx";
import { StockProfileEditor } from "../src/components/print/StockProfileEditor.jsx";
import { presetMediaProfiles } from "../src/utils/mediaProfiles.js";
import { PRINT_CSS } from "../src/config/css/print.js";

const html = (node) => renderToStaticMarkup(node);
const preset = (id) => presetMediaProfiles().find((p) => p.id === id);

// The part of the markup between two opening tags of the preview section, used to check that no control is in it.
function previewSection(markup) {
  const start = markup.indexOf('data-testid="print-preview"');
  const end = markup.indexOf("</section>", start);
  return markup.slice(start, end);
}

describe("PrintView static markup", () => {
  const empty = html(
    <PrintView queue={[]} setQueue={() => {}} showToast={() => {}} settings={{}} items={[]} onOpenLibrary={() => {}} />
  );

  it("renders the empty queue as one text node in an EmptyState, with the next steps", () => {
    expect(empty).toContain("Your print queue is empty.");
    expect(empty).toContain("ui-empty");
    expect(empty).toContain("Go to Library");
    expect(empty).toContain("Add test labels");
  });

  it("keeps the print controls and the preview hooks the e2e flows use", () => {
    for (const id of ["print-workspace", "print-controls", "print-scroll-area", "print-preview", "print-action-bar"]) {
      expect(empty, id).toContain(`data-testid="${id}"`);
    }
    expect(empty).not.toContain('aria-label="Next page"');
    expect(empty).toContain('data-testid="print-controls-collapse"');
    expect(empty).toContain('aria-label="Print preview"');
  });

  it("keeps the preview free of buttons (zero buttons in print-preview)", () => {
    expect(previewSection(empty)).not.toContain("<button");
  });

  it("puts the job status first in the rail, before the queue and the outputs", () => {
    const status = empty.indexOf('aria-labelledby="print-status-title"');
    const queue = empty.indexOf('aria-labelledby="print-queue-title"');
    const outputs = empty.indexOf('aria-labelledby="print-outputs-title"');
    expect(status).toBeGreaterThan(-1);
    expect(status).toBeLessThan(queue);
    expect(queue).toBeLessThan(outputs);
  });

  it("opens on the Queue tab, with Job history and Verify as tabs beside it, and the queue menu named", () => {
    expect(empty).toContain('role="tablist"');
    expect(empty).toMatch(/role="tab"[^>]*aria-selected="true"[^>]*>Queue</);
    expect(empty).toMatch(/role="tab"[^>]*aria-selected="false"[^>]*>Job history</);
    expect(empty).toMatch(/role="tab"[^>]*aria-selected="false"[^>]*>Verify</);
    // The job history is a tab of its own: its panel is on the page but hidden until its tab is chosen.
    expect(empty).toMatch(/<div class="prt-rail" hidden=""><section[^>]*id="job-history"/);
    // The Queue tab's rail is the one that is shown.
    expect(empty).toMatch(/<div class="prt-rail"><section[^>]*class="ui-card prt-card"/);
    expect(empty).toContain("Queue actions");
    expect(empty).toContain('aria-haspopup="menu"');
  });

  it("opens the tab a deep link asks for, and the Queue tab when there is no section", () => {
    const props = { queue: [], setQueue: () => {}, showToast: () => {}, settings: {}, items: [] };
    const history = html(<PrintView {...props} focusSection={{ id: "job-history", seq: 1 }} />);
    expect(history).toMatch(/role="tab"[^>]*aria-selected="true"[^>]*>Job history</);
    expect(history).toMatch(/<div class="prt-rail"><section[^>]*id="job-history"/);
    const verify = html(<PrintView {...props} focusSection={{ id: "scan-check", seq: 1 }} />);
    expect(verify).toMatch(/role="tab"[^>]*aria-selected="true"[^>]*>Verify</);
    // With no job to check, the lookup of any printed label comes first and the scan check says why it is not there.
    expect(verify).toMatch(/<div class="prt-rail"><section[^>]*aria-labelledby="label-lookup-title"/);
    expect(verify.indexOf('id="scan-check"')).toBeGreaterThan(verify.indexOf('id="label-lookup-title"'));
    expect(verify).toContain("The scan check appears once a print job with labels is queued.");
    expect(empty).not.toMatch(/role="tab"[^>]*aria-selected="true"[^>]*>Verify</);
  });

  it("keeps the job history disclosure closed, and a deep link to the job history opens it", () => {
    const props = { queue: [], setQueue: () => {}, showToast: () => {}, settings: {}, items: [] };
    expect(empty).toContain(
      '<details class="ui-card prt-disclosure"><summary id="job-history-title">Job history</summary>'
    );
    const history = html(<PrintView {...props} focusSection={{ id: "job-history", seq: 1 }} />);
    expect(history).toContain(
      '<details class="ui-card prt-disclosure" open=""><summary id="job-history-title">Job history</summary>'
    );
  });

  it("does not put a confirm on the window or an inline layout style on the rail", () => {
    expect(empty).not.toContain("window.confirm");
    expect(empty).not.toMatch(/<section[^>]*style=/);
  });

  it("renders the primary print button as the one ink primary, disabled while the queue is empty", () => {
    expect(empty).toMatch(/<button[^>]*data-testid="primary-print-button"[^>]*/);
    expect(empty).toMatch(/class="ui-btn ui-btn-primary ui-btn--tall[^"]*"/);
    expect(empty).toContain("Add stickers to the queue first.");
  });
});

describe("SheetReuseEditor", () => {
  it("is only the checkbox while the sheet is fresh", () => {
    const out = html(
      <SheetReuseEditor value={null} onChange={() => {}} pageW={210} pageH={297} paperSize="A4" showToast={() => {}} />
    );
    expect(out).toContain("First sheet is partly used");
    expect(out).not.toContain('role="grid"');
  });

  it("draws the lattice as one group of toggle buttons with one tab stop and cell names that say used or free", () => {
    const out = html(
      <SheetReuseEditor
        value={{ mode: "refeed", used: [], confirmedSafe: false }}
        onChange={() => {}}
        pageW={210}
        pageH={297}
        paperSize="A4"
        showToast={() => {}}
      />
    );
    expect(out).toContain('role="group"');
    expect(out).not.toContain('role="grid"');
    expect(out).toContain('aria-label="Used areas of the sheet"');
    expect(out).toContain("data-hit-exempt");
    expect(out).toContain('aria-label="Row 1, column 1: free"');
    expect(out).toContain('aria-pressed="false"');
    // Exactly one cell is in the tab order.
    expect(out.match(/tabindex="0"/g)?.length ?? 0).toBe(1);
    // Each cell is one toggle button, and the group holds no other control, so there is one focus target per cell.
    const group = out.slice(out.indexOf('role="group"'));
    const lattice = group.slice(0, group.indexOf("</div></div></div>"));
    const squares = lattice.match(/<button /g) ?? [];
    expect(squares.length).toBe(Math.ceil(210 / CELL_MM) * Math.ceil(297 / CELL_MM));
    expect(lattice.match(/<button type="button" /g)?.length).toBe(squares.length);
    expect(lattice).not.toContain("<input");
    expect(lattice).not.toContain("<select");
  });

  it("keeps the exports and the cell size the planner relies on", () => {
    expect(CELL_MM).toBe(15);
  });

  it("keeps mouse and pen drag-painting: the lattice blocks touch-action by default", () => {
    const rule = PRINT_CSS.match(/\.prt-lattice\{[^}]*\}/)?.[0] ?? "";
    expect(rule).toContain("touch-action:none");
  });

  it("lets a touch screen scroll over the grid: coarse pointers get manipulation, not none", () => {
    const coarse = PRINT_CSS.match(/@media\(pointer:coarse\)\{\.prt-lattice\{[^}]*\}\}/)?.[0] ?? "";
    expect(coarse).toContain("touch-action:manipulation");
    expect(coarse).not.toContain("touch-action:none");
  });

  it("keeps the one tab stop and the aria-pressed toggles that the touch tap works through", () => {
    const out = html(
      <SheetReuseEditor
        value={{ mode: "refeed", used: [], confirmedSafe: false }}
        onChange={() => {}}
        pageW={210}
        pageH={297}
        paperSize="A4"
        showToast={() => {}}
        isPhone
      />
    );
    expect(out.match(/tabindex="0"/g)?.length ?? 0).toBe(1);
    expect(out).toContain('aria-pressed="false"');
    expect(out).toContain('aria-label="Row 1, column 1: free"');
  });
});

describe("StockProfileEditor", () => {
  it("keeps the strings and labels of the stock card, and explains each save next to its button", () => {
    const die = preset("media-thermal-62x29-die-cut");
    const out = html(
      <StockProfileEditor
        media={die}
        profiles={[preset("media-thermal-continuous"), die]}
        onChoose={() => {}}
        onSave={() => {}}
      />
    );
    expect(out).toContain("Save changes");
    expect(out).toContain("Save as new stock");
    expect(out).toContain("Saves a new version of this stock profile.");
    expect(out).toContain("Label width, mm");
    expect(out).toContain('class="ui-field"');
    expect(out).toContain("ui-btn-selector");
    expect(out).toContain("ui-btn-secondary");
  });

  it("has no inline layout styles in the edit form", () => {
    const die = preset("media-thermal-62x29-die-cut");
    const out = html(<StockProfileEditor media={die} profiles={[die]} onChoose={() => {}} onSave={() => {}} />);
    expect(out).not.toMatch(/<(div|label|input|select|button|p)[^>]*style=/);
  });

  it("shows a loading line with a placeholder while the saved stock is still loading", () => {
    const out = html(<StockProfileEditor media={null} profiles={[]} onChoose={() => {}} onSave={() => {}} />);
    expect(out).toContain("Loading stock profiles");
    expect(out).toContain('role="status"');
  });
});

describe("queueRowKeys", () => {
  const line = (sku, templateId, qty = 1) => ({ item: { sku, name: sku }, templateId, qty });

  it("keeps a line's key when its quantity changes, so its stepper stays mounted", () => {
    const before = queueRowKeys([line("CAM-1", "t3", 1), line("LENS-9", "t4", 2)]);
    const after = queueRowKeys([line("CAM-1", "t3", 6), line("LENS-9", "t4", 1)]);
    expect(after).toEqual(before);
  });

  it("gives repeats of the same SKU and template their own keys", () => {
    const keys = queueRowKeys([line("CAM-1", "t3"), line("CAM-1", "t3"), line("CAM-1", "t4")]);
    expect(new Set(keys).size).toBe(3);
    expect(keys[0]).not.toBe(keys[1]);
  });

  it("returns one key per entry and leaves the entries unchanged", () => {
    const queue = [line("CAM-1", "t3", 2)];
    const snapshot = JSON.stringify(queue);
    expect(queueRowKeys(queue)).toHaveLength(1);
    expect(JSON.stringify(queue)).toBe(snapshot);
    expect(queueRowKeys([])).toEqual([]);
  });
});

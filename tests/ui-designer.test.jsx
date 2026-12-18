// Static-markup checks for the restyled Designer and Settings (DESIGN_PLAN D2). Interaction is covered by
// tests-e2e/ui-designer.spec.js; these pin the DOM contract and the rules that must not move.

import { describe, it, expect } from "vitest";
import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { DesignerView } from "../src/components/designer/DesignerView.jsx";
import { SettingsModal } from "../src/components/common/SettingsModal.jsx";
import { QrCodeSvg } from "../src/components/sticker/QrCodeSvg.jsx";
import { BarcodeSvg } from "../src/components/sticker/BarcodeSvg.jsx";
import { DEFAULT_SETTINGS, MORE_TEMPLATE_IDS, TEMPLATES } from "../src/config/tokens.js";
import { DESIGNER_CSS } from "../src/config/css/designer.js";

const items = [
  { id: "a", sku: "CAM-A", name: "Camera A", category: "Camera" },
  { id: "b", sku: "LNS-B", name: "Lens B", category: "Lens" },
];

function renderDesigner(props = {}) {
  return renderToStaticMarkup(
    <DesignerView
      items={items}
      selectedItem={items[0]}
      batch={[]}
      templateId="t3"
      setTemplateId={() => {}}
      setSelectedItem={() => {}}
      onAddToQueue={() => {}}
      settings={DEFAULT_SETTINGS}
      {...props}
    />
  );
}

// The markup of one element, from its opening tag to the next closing tag of the same name.
function sectionOf(html, testId, tag = "section") {
  const start = html.indexOf(`data-testid="${testId}"`);
  if (start < 0) return "";
  const end = html.indexOf(`</${tag}>`, start);
  return html.slice(start, end + tag.length + 3);
}

describe("Designer: empty library", () => {
  it("shows an empty state instead of a demo item, and no primary action", () => {
    const html = renderDesigner({ items: [], selectedItem: undefined });
    expect(html).toContain("No equipment yet");
    expect(html).toContain("Nothing to preview");
    expect(html).not.toContain("Sony FX3");
    expect(html).not.toContain("Add 1 to Print Queue");
    expect(html).not.toContain('data-testid="designer-action-bar"');
  });

  it("offers Import items only when the app can open the Import page", () => {
    expect(renderDesigner({ items: [], selectedItem: undefined })).not.toContain("Import items");
    expect(renderDesigner({ items: [], selectedItem: undefined, onOpenImport: () => {} })).toContain("Import items");
  });
});

describe("Designer: layout and buttons", () => {
  it("keeps the testids the e2e specs use", () => {
    const html = renderDesigner();
    for (const id of [
      "designer-workspace",
      "designer-controls",
      "designer-controls-scroll",
      "designer-action-bar",
      "designer-preview",
    ]) {
      expect(html).toContain(`data-testid="${id}"`);
    }
  });

  it("has one ink primary: the queue action at 56 px", () => {
    const html = renderDesigner();
    const bar = sectionOf(html, "designer-action-bar", "div");
    expect(bar).toContain('class="ui-btn ui-btn-primary ui-btn--tall"');
    expect(bar).toContain("Add 1 to Print Queue");
    expect(bar.match(/ui-btn-primary/g)).toHaveLength(1);
    expect(bar).toContain("Print Now (1)");
  });

  it("puts undo, redo and the zoom above the preview, and no other button in it", () => {
    const preview = sectionOf(renderDesigner(), "designer-preview");
    expect(preview).toContain("Live preview");
    const names = [...preview.matchAll(/<button[^>]*aria-label="([^"]+)"/g)].map((m) => m[1]);
    expect(names).toEqual(["Undo", "Redo", "Zoom out", "Zoom in", "Fit preview"]);
    expect(preview.match(/<button/g)).toHaveLength(names.length);
    expect(preview.slice(preview.indexOf('data-testid="designer-preview-canvas"'))).not.toContain("<button");
  });

  it("opens on Quick, with size, colour and quantity there and the rest in Advanced", () => {
    const html = renderDesigner();
    const from = html.indexOf('data-testid="designer-quick"');
    const to = html.indexOf('data-testid="designer-advanced"');
    const quick = html.slice(from, to);
    const advanced = html.slice(to, html.indexOf('data-testid="designer-action-bar"'));
    for (const title of ["Sticker size", "Appearance", "Quantity"]) expect(quick).toContain(`>${title}</h2>`);
    for (const title of ["Logo and text", "Saved styles", "Optional smart sizes", "Preview options"]) {
      expect(advanced, title).toContain(`>${title}</h2>`);
      expect(quick, title).not.toContain(`>${title}</h2>`);
    }
    expect(html).toMatch(/<div hidden="" data-testid="designer-advanced"[^>]*aria-label="Advanced options"/);
    expect(html).toMatch(/<button type="button" aria-pressed="true">Quick<\/button>/);
  });

  it("has one main button for a batch, and one for a single product", () => {
    const single = sectionOf(renderDesigner({ onQueueProductDrafts: () => true }), "designer-action-bar", "div");
    expect(single).not.toContain("Check and add all");
    const html = renderDesigner({ batch: items, onQueueProductDrafts: () => true });
    const bar = html.slice(
      html.indexOf('data-testid="designer-action-bar"'),
      html.indexOf('data-testid="designer-preview"')
    );
    expect(bar).toContain("Check and add all 2 products");
    expect(bar).toContain("Only this one (1)");
    expect(bar.match(/ui-btn-primary/g)).toHaveLength(1);
    expect(html).not.toContain("Queue all selected designs");
  });

  it("names the sticker and its caption without duplicating the dimension text", () => {
    const html = renderDesigner();
    const t = TEMPLATES.t3;
    expect(html).toContain(`${t.name} · ${t.w} × ${t.h}\u00A0mm`);
    expect(html).toContain(`role="img" aria-label="Camera A, ${t.w} × ${t.h} mm`);
    expect(html).toContain("SKU CAM-A");
  });

  it("uses the Settings default colour for the colour radio group", () => {
    const html = renderDesigner();
    expect(html).toContain('role="radiogroup" aria-label="Sticker colour"');
    const group = html.slice(html.indexOf('aria-label="Sticker colour"'));
    expect(group.slice(0, group.indexOf("</div>")).match(/role="radio"/g)).toHaveLength(3);
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*>/);
  });
});

describe("Designer: quantity, sizes and status", () => {
  it("labels the quantity stepper with the item count it changes", () => {
    const html = renderDesigner();
    expect(html).toContain('aria-label="Decrease quantity of stickers"');
    expect(html).toContain('aria-label="Increase quantity of stickers"');
    expect(html).toContain('aria-label="Sticker quantity"');
  });

  it("offers the multiple-size choice with its exact label", () => {
    const html = renderDesigner();
    expect(html).toContain("<span>Select multiple sticker sizes</span>");
  });

  // The <details> element that holds the "More sizes" summary, from its opening tag.
  function moreDisclosureOf(html) {
    const summary = html.indexOf("More sizes (");
    return html.slice(html.lastIndexOf("<details", summary), summary);
  }

  it("keeps More sizes collapsed when the chosen size is one of the main sizes", () => {
    expect(moreDisclosureOf(renderDesigner({ templateId: "t3" }))).not.toMatch(/ open=""/);
  });

  it("opens More sizes when the chosen size is one of its sizes, so that tab stop stays reachable", () => {
    const html = renderDesigner({ templateId: MORE_TEMPLATE_IDS[0] });
    expect(moreDisclosureOf(html)).toMatch(/ open=""/);
    expect(html).toMatch(
      new RegExp(
        `data-size-id="${MORE_TEMPLATE_IDS[0]}"[^>]*tabindex="0"|tabindex="0"[^>]*data-size-id="${MORE_TEMPLATE_IDS[0]}"`
      )
    );
  });

  it("keeps the lens size name unique so the e2e role query matches one button", () => {
    const html = renderDesigner();
    expect(html.match(/Lens \/ monitor/g)).toHaveLength(1);
  });

  // The markup of one size card, from its data-size-id to the end of its button.
  function sizeCardOf(html, id) {
    const start = html.indexOf(`data-size-id="${id}"`);
    return html.slice(start, html.indexOf("</button>", start));
  }

  it("draws the round and oval size cards round, and keeps mm on the same line as its figure", () => {
    const html = renderDesigner();
    expect(sizeCardOf(html, "tcr")).toContain("border-radius:50%");
    expect(sizeCardOf(html, "tov")).toContain("border-radius:50%");
    expect(sizeCardOf(html, "t2x")).not.toContain("border-radius:50%");
    expect(sizeCardOf(html, "tov")).toContain("\u00A0mm");
    expect(sizeCardOf(html, "t2x")).toContain("\u00A0mm");
  });

  it("renders the suggested size with an icon and a word, not a star glyph", () => {
    const html = renderDesigner();
    expect(html).not.toContain("★");
    expect(html).toContain("Suggested");
  });

  it("raises no alert when nothing has failed", () => {
    expect(renderDesigner()).not.toContain('role="alert"');
  });

  it("keeps the appearance choices inside a labelled Appearance section", () => {
    const html = renderDesigner();
    expect(html).toContain("Appearance");
    expect(html).toContain(">Code type</label>");
  });
});

describe("Designer: source rules", () => {
  const source = readFileSync(new URL("../src/components/designer/DesignerView.jsx", import.meta.url), "utf8");

  it("has no colour literals or inline colour style", () => {
    expect(source).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
    expect(source).not.toMatch(/rgba\(/);
  });

  it("never uses window.confirm or alert", () => {
    expect(source).not.toMatch(/window\.confirm|\balert\(/);
  });

  it("moves the size selection only for keys pressed on a size card", () => {
    expect(source).toContain("radios.indexOf(e.target)");
    expect(source).not.toContain("radios.indexOf(document.activeElement)");
  });

  it("returns focus to the Change equipment summary after a choice closes the picker", () => {
    expect(source).toContain("const equipmentTriggerRef = useRef(null);");
    expect(source).toContain("<summary ref={equipmentTriggerRef}>Change equipment</summary>");
    expect(source).toMatch(
      /const pickItem = \(item\) => \{\s*chooseEquipment\(item\);\s*setPickerOpen\(false\);\s*(?:\/\/[^\n]*\n\s*)?equipmentTriggerRef\.current\?\.focus\(\);\s*\};/
    );
  });

  it("does not repeat the queue toast the App already shows", () => {
    expect(source).not.toContain("showToast(");
  });

  it("ships its CSS under the dsg- prefix", () => {
    expect(DESIGNER_CSS).toContain(".dsg-stack");
    expect(DESIGNER_CSS).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
  });
});

describe("SettingsModal", () => {
  const settingsSource = readFileSync(new URL("../src/components/common/SettingsModal.jsx", import.meta.url), "utf8");

  it("its header comment names the four tabs it renders", () => {
    for (const name of ["four tabs", "Brand & stickers:", "Printing:", "Backup:", "Updates:"]) {
      expect(settingsSource.slice(0, settingsSource.indexOf("export function SettingsModal"))).toContain(name);
    }
    expect(settingsSource).not.toContain("three tabs");
  });

  it("renders nothing while closed", () => {
    const html = renderToStaticMarkup(<SettingsModal isOpen={false} onClose={() => {}} />);
    expect(html).toBe("");
  });

  it("opens on four tabs, with one tab list and the Brand & stickers tab selected", () => {
    const html = renderToStaticMarkup(
      <SettingsModal isOpen onClose={() => {}} settings={DEFAULT_SETTINGS} onSaveSettings={() => {}} />
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html.match(/role="tablist"/g)).toHaveLength(1);
    expect(html.match(/role="tab"/g)).toHaveLength(4);
    for (const label of ["Brand &amp; stickers", "Printing", "Backup", "Updates"]) {
      expect(html).toContain(`>${label}</button>`);
    }
    expect(html).toMatch(/aria-selected="true"[^>]*id="tab-brand"|id="tab-brand"[^>]*aria-selected="true"/);
  });

  it("keeps each tab to one subject", () => {
    const html = renderToStaticMarkup(
      <SettingsModal isOpen onClose={() => {}} settings={DEFAULT_SETTINGS} onSaveSettings={() => {}} />
    );
    const starts = ["brand", "printing", "backup", "updates"].map((id) => html.indexOf(`id="panel-${id}"`));
    const [brand, printing, backup, updates] = starts.map((from, i) => html.slice(from, starts[i + 1]));
    const stickerLook = [
      "Logo Placement",
      "Default Code Type",
      "Font Scale",
      "Default sticker colour",
      "Show phone number on stickers",
      "Show category badge",
      "flight case labels",
      "Codes on small labels",
      "Approved QR Base URL",
    ];
    for (const text of stickerLook) {
      expect(brand, text).toContain(text);
      expect(printing, text).not.toContain(text);
    }
    for (const text of [
      "Paper Size",
      "Cutter Bleed (mm)",
      "Cutter Gap (mm)",
      "Show cut marks",
      "Printer calibration",
    ]) {
      expect(printing, text).toContain(text);
      expect(brand, text).not.toContain(text);
    }
    // Update information is on the Updates tab only.
    expect(backup).not.toMatch(/software update|application version/i);
    expect(updates).toContain("Installed version");
    expect(updates).toContain("Export a backup before installing a desktop release.");
  });

  it("does not mount an alert until something fails", () => {
    const html = renderToStaticMarkup(
      <SettingsModal isOpen onClose={() => {}} settings={DEFAULT_SETTINGS} onSaveSettings={() => {}} />
    );
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain("Saved</span>");
  });

  it("keeps the snapshot-before-restore order the safety test pins", () => {
    expect(settingsSource).not.toContain("canSafelyRestore");
    expect(settingsSource.indexOf("await createPreRestoreSnapshot(")).toBeLessThan(
      settingsSource.indexOf("onRestoreBackup(restoreCandidate.data, mode)")
    );
  });

  it("keeps the snapshot warning after the restore and shows it as a dismissible warn alert", () => {
    const restoreStep = settingsSource.slice(
      settingsSource.indexOf("// 2. Restore."),
      settingsSource.indexOf("const requestRollback")
    );
    expect(restoreStep).toContain("onRestoreBackup(restoreCandidate.data, mode);");
    expect(restoreStep).not.toContain("setSnapshotWarning(null)");
    expect(settingsSource).toMatch(
      /<InlineAlert\s+tone="warn"\s+title="Safety copy is in browser storage only"\s+onDismiss=\{\(\) => setSnapshotWarning\(null\)\}/
    );
    expect(settingsSource).toContain("{snapshotWarning && (");
  });

  it("reports the export as run only after the download call", () => {
    expect(settingsSource).not.toContain("setHasSafetyBackupDownloaded");
    expect(settingsSource).toMatch(/const handleBackupExport = async \(\) => \{/);
    expect(settingsSource).toMatch(/return false;\s*\}\s*\n\s*let jobHistory;/);
    expect(settingsSource).toMatch(/exportBackupJson\(backupPayload[\s\S]*?return true;\s*\};/);
  });

  it("lets the user dismiss a rejected backup file and cancel a valid one, keeping its restore choices", () => {
    expect(settingsSource).toContain('title="Invalid backup file" onDismiss={() => setRestoreCandidate(null)}');
    expect(settingsSource).toMatch(/onClick=\{\(\) => setRestoreCandidate\(null\)\}>\s*Cancel\s*<\/Button>/);
    expect(settingsSource).toContain("Safe Merge with Current Data");
    expect(settingsSource).toContain("Replace All Current Data");
  });

  it("gives its Logo Placement and Font Scale selects ids of their own, apart from the Designer's", () => {
    expect(settingsSource).toContain('id="settings-logo-placement"');
    expect(settingsSource).toContain('id="settings-font-scale"');
    expect(settingsSource).not.toMatch(/id="logo-placement"|id="font-scale"/);
  });

  it("uses no window.confirm or alert, and no inline layout style", () => {
    expect(settingsSource).not.toMatch(/window\.confirm|\balert\(/);
    expect(settingsSource).not.toMatch(/style=\{\{\s*display:\s*"flex"/);
  });
});

describe("code graphics keep their print styles and gain names", () => {
  it("names the QR code while keeping the Scan QR label", () => {
    const html = renderToStaticMarkup(<QrCodeSvg value="CAM-FX3-01" size={60} />);
    expect(html).toMatch(/<svg[^>]*role="img"[^>]*aria-label="Scan QR"/);
    expect(html).toContain("shape-rendering:crispEdges");
  });

  it("gives the barcode a name from its value", () => {
    const html = renderToStaticMarkup(<BarcodeSvg value="CAM-FX3-01" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Barcode for CAM-FX3-01"');
  });
});

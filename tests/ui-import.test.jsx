import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ImportView } from "../src/components/import/ImportView.jsx";
import { OsUnitImport } from "../src/components/import/OsUnitImport.jsx";
import { LabelCatalogPreview } from "../src/components/import/LabelCatalogPreview.jsx";
import { JobHistoryPanel } from "../src/components/print/JobHistoryPanel.jsx";
import { ScanCheck } from "../src/components/verify/ScanCheck.jsx";
import { appendHistoryEvents, deriveHistory, labelKeysOfPlan } from "../src/utils/jobHistory.js";
import { printDrafts, resultDrafts } from "../src/utils/jobHistoryActions.js";
import { planJob } from "../src/utils/jobPlanner.js";

// Static markup only (no browser): the DOM contract of the Import, Job history and Verify screens after the
// Skin restyle. Interaction is covered by tests-e2e/ui-import.spec.js.

const noop = () => {};
const TEMPLATE = "t2x";
const H1 = "a1".repeat(32);
const fixedNow = new Date("2026-12-09T10:00:00Z");
const fx3 = { id: "i1", sku: "CAM-FX3-01", name: "Sony FX3", category: "Camera" };

const importProps = {
  queue: [],
  setQueue: noop,
  onOpenPrintQueue: noop,
  items: [],
  setItems: noop,
  showToast: noop,
  onDone: noop,
  isPhone: false,
  settings: {},
};

const buttonTags = (html) => html.match(/<button[^>]*>/g) || [];
const styleAttrs = (html) => html.match(/style="/g) || [];

describe("import screen", () => {
  it("opens on the upload step with one heading and a primary Choose file", () => {
    const html = renderToStaticMarkup(<ImportView {...importProps} />);
    expect(html).not.toContain("<h1");
    expect(html).toContain("Import equipment data");
    expect(html).toMatch(/<li[^>]*aria-current="step"[^>]*>/);
    expect(html).toMatch(/class="ui-btn ui-btn-primary ui-btn--tall"[^>]*>Choose file</);
  });

  it("keeps the file input mounted and the drop zone copy", () => {
    const html = renderToStaticMarkup(<ImportView {...importProps} />);
    expect(html).toContain('data-testid="inventory-file-input"');
    expect(html).toContain("Drop CSV or Excel spreadsheet here");
    expect(html).toContain("from this computer");
    expect(html).not.toContain("your Mac");
    expect(html).toContain("Download CSV template");
  });

  it("says only an Item Name column is needed, because the app makes a SKU for a row that has none", () => {
    const html = renderToStaticMarkup(<ImportView {...importProps} />);
    expect(html).toContain("Needs an Item Name column.");
    expect(html).toContain("the app makes one for each row that has none");
    expect(html).not.toContain("Needs an Item Name and a SKU");
  });

  it("puts the OS and catalog sources under Other import sources, after the drop zone", () => {
    const html = renderToStaticMarkup(<ImportView {...importProps} />);
    const drop = html.indexOf("ui-dropzone");
    const other = html.indexOf("Other import sources");
    expect(drop).toBeGreaterThan(-1);
    expect(other).toBeGreaterThan(drop);
    expect(html).toContain("Choose JSON file");
    expect(html).toContain('data-testid="label-catalog-preview"');
  });

  it("shows the library card with a secondary View Library action when items exist", () => {
    const html = renderToStaticMarkup(
      <ImportView {...importProps} items={[{ id: "i1", sku: "CAM-FX3-01", name: "Sony FX3" }]} />
    );
    expect(html).toContain("items currently in your library");
    expect(html).toMatch(/class="ui-btn ui-btn-secondary"[^>]*>[\s\S]*View Library/);
  });

  it("renders no inline layout styles on the upload step, and every button uses the kit", () => {
    const html = renderToStaticMarkup(<ImportView {...importProps} />);
    expect(styleAttrs(html)).toHaveLength(0);
    for (const tag of buttonTags(html)) expect(tag).toMatch(/class="ui-/);
  });
});

describe("OS unit import and label catalog sources", () => {
  it("OS import is a kit card with a secondary file label and no queue action before a preview", () => {
    const html = renderToStaticMarkup(<OsUnitImport queue={[]} setQueue={noop} settings={{}} />);
    expect(html).toContain("Rental OS physical-unit labels");
    expect(html).toContain("Choose JSON file");
    expect(html).toContain("ui-btn ui-btn-secondary imp-file");
    expect(html).not.toContain("Add to print queue");
    expect(styleAttrs(html)).toHaveLength(0);
  });

  it("catalog preview keeps its summary text as its own span and starts with no data loaded", () => {
    const html = renderToStaticMarkup(<LabelCatalogPreview />);
    expect(html).toContain("<span>Equipment &amp; location label preview</span>");
    expect(html).toContain('data-testid="label-catalog-input"');
    expect(html).not.toContain("Clear preview");
    expect(styleAttrs(html)).toHaveLength(0);
  });
});

function planned() {
  const queue = [
    {
      item: fx3,
      templateId: TEMPLATE,
      qty: 3,
      sequenceConfig: { enabled: true },
      options: { theme: "light", codeType: "qr" },
    },
  ];
  const plan = planJob(queue, { paperSize: "A4", items: [fx3], now: fixedNow, cutter: null });
  return { queue, plan, keys: labelKeysOfPlan(plan).keys };
}

function printedEvents() {
  const { queue, plan, keys } = planned();
  const ctx = { plan, geometryHash: H1, queue, keys, cutter: false };
  let events = appendHistoryEvents([], printDrafts(deriveHistory([]), ctx).drafts).events;
  events = appendHistoryEvents(events, resultDrafts(deriveHistory(events), "printed").drafts).events;
  return events;
}

function submittedEvents() {
  const { queue, plan, keys } = planned();
  const ctx = { plan, geometryHash: H1, queue, keys, cutter: false };
  return appendHistoryEvents([], printDrafts(deriveHistory([]), ctx).drafts).events;
}

function readyWith(events) {
  return {
    status: "ready",
    error: null,
    events,
    view: deriveHistory(events),
    skipped: 0,
    recordAll: async () => ({ ok: true, ids: [], errors: [], result: null, events }),
  };
}

describe("job history panel (restyled)", () => {
  it("shows the stage as a status chip with an icon and its word", () => {
    const html = renderToStaticMarkup(
      <JobHistoryPanel history={readyWith(printedEvents())} showToast={noop} paperSize="A4" cutterOn={false} />
    );
    expect(html).toMatch(/<span class="ui-status ui-status--green"><svg[\s\S]*?<\/svg>Printed<\/span>/);
  });

  it("a print waiting for its result reads as Waiting for result in amber", () => {
    const html = renderToStaticMarkup(
      <JobHistoryPanel history={readyWith(submittedEvents())} showToast={noop} paperSize="A4" cutterOn={false} />
    );
    expect(html).toContain("ui-status--amber");
    expect(html).toContain("Waiting for result");
  });

  it("a history that cannot be read is an inline alert, not a toast", () => {
    const html = renderToStaticMarkup(
      <JobHistoryPanel
        history={{ status: "error", error: "The saved job history could not be read." }}
        showToast={noop}
      />
    );
    expect(html).toMatch(/<div class="ui-alert" role="alert">/);
    expect(html).toContain("could not be read");
  });

  it("every button in the panel is a kit button", () => {
    const html = renderToStaticMarkup(
      <JobHistoryPanel history={readyWith(printedEvents())} showToast={noop} paperSize="A4" cutterOn={false} />
    );
    expect(buttonTags(html).length).toBeGreaterThan(0);
    for (const tag of buttonTags(html)) expect(tag).toMatch(/class="ui-/);
  });
});

describe("scan check (restyled)", () => {
  const manifest = {
    jobId: "J-20261209-093012-ab12",
    expected: [
      { sku: "CAM-FX3-01", templateId: "t2x", count: 1 },
      { sku: "KIT_001", templateId: "t4", count: 2 },
    ],
  };

  it("announces progress as a progressbar with the expected total as its maximum", () => {
    const html = renderToStaticMarkup(<ScanCheck manifest={manifest} />);
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuemax="3"');
    expect(html).toContain('aria-valuenow="0"');
  });

  it("labels the scan box, gives it its test id and links the label to it", () => {
    const html = renderToStaticMarkup(<ScanCheck manifest={manifest} />);
    expect(html).toContain('data-testid="scan-input"');
    expect(html).toMatch(/<label[^>]*for="scan-input"[^>]*>Scan or type<\/label>/);
    expect(html).toMatch(/<input[^>]*id="scan-input"/);
  });

  it("status is a chip with an icon and a word (missing rows are amber)", () => {
    const html = renderToStaticMarkup(<ScanCheck manifest={manifest} />);
    expect(html).toMatch(/<span class="ui-status ui-status--amber"><svg[\s\S]*?<\/svg>Missing<\/span>/);
  });

  it("the only inline style is the progress bar width", () => {
    const html = renderToStaticMarkup(<ScanCheck manifest={manifest} />);
    expect(styleAttrs(html)).toHaveLength(1);
  });

  it("every button is a kit button, and a SKU fills the scan box through a named link", () => {
    const html = renderToStaticMarkup(<ScanCheck manifest={manifest} />);
    for (const tag of buttonTags(html)) expect(tag).toMatch(/class="ui-/);
    expect(html).toContain('aria-label="Use CAM-FX3-01 in the scan box"');
  });
});

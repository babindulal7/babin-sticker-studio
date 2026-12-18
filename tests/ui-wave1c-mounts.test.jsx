import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ImportView } from "../src/components/import/ImportView.jsx";
import { LibraryView } from "../src/components/library/LibraryView.jsx";
import { SettingsModal } from "../src/components/common/SettingsModal.jsx";
import { DesignerView } from "../src/components/designer/DesignerView.jsx";
import { PrintView } from "../src/components/print/PrintView.jsx";

const noop = () => {};

const SAMPLE_ITEMS = [
  { id: "w1", sku: "CAM-FX3-01", name: "Sony FX3 Cinema Line Camera Kit", category: "Camera", quantity: 1 },
  { id: "w2", sku: "LNS-SIG-2470", name: "Sigma 24-70mm f/2.8 Lens", category: "Lens", quantity: 1 },
];

const DEFAULT_SETTINGS = {
  companyName: "Babin Rentals",
  website: "babinrentals.com",
  defaultTheme: "light",
  defaultCodeType: "qr",
  customTemplates: [],
};

describe("Wave 1C component renders and collapsible workspace controls", () => {
  it("renders ImportView cleanly with empty items and queue", () => {
    const html = renderToStaticMarkup(
      <ImportView
        queue={[]}
        setQueue={noop}
        onOpenPrintQueue={noop}
        items={[]}
        setItems={noop}
        showToast={noop}
        onDone={noop}
        isPhone={false}
        settings={DEFAULT_SETTINGS}
      />
    );
    expect(html).toContain("Import");
  });

  it("renders LibraryView and tucks zero-count categories behind the empty toggle", () => {
    const html = renderToStaticMarkup(
      <LibraryView
        items={SAMPLE_ITEMS}
        setItems={noop}
        queue={[]}
        setQueue={noop}
        settings={DEFAULT_SETTINGS}
        setSettings={noop}
        onEditInDesigner={noop}
        onOpenImport={noop}
        onOpenPrintQueue={noop}
        showToast={noop}
        isPhone={false}
      />
    );
    expect(html).toContain("CAM-FX3-01");
    expect(html).toContain("Show empty (");
  });

  it("renders SettingsModal cleanly when open", () => {
    const html = renderToStaticMarkup(
      <SettingsModal
        isOpen={true}
        onClose={noop}
        settings={DEFAULT_SETTINGS}
        onSaveSettings={noop}
        allItems={SAMPLE_ITEMS}
        allQueue={[]}
        onRestoreBackup={noop}
        onBackupBusyChange={noop}
        showToast={noop}
      />
    );
    expect(html).toContain("Settings");
  });

  it("renders DesignerView with the collapsible controls drawer toggle", () => {
    const html = renderToStaticMarkup(
      <DesignerView
        items={SAMPLE_ITEMS}
        setItems={noop}
        activeItem={SAMPLE_ITEMS[0]}
        setActiveItem={noop}
        selectedIds={[]}
        setSelectedIds={noop}
        queue={[]}
        setQueue={noop}
        settings={DEFAULT_SETTINGS}
        setSettings={noop}
        onOpenLibrary={noop}
        onOpenPrintQueue={noop}
        showToast={noop}
      />
    );
    expect(html).toContain('data-testid="designer-controls-collapse"');
    expect(html).toContain('data-controls="open"');
  });

  it("renders PrintView with the collapsible controls drawer toggle and decluttered empty queue", () => {
    const html = renderToStaticMarkup(
      <PrintView
        items={SAMPLE_ITEMS}
        setItems={noop}
        queue={[]}
        setQueue={noop}
        settings={DEFAULT_SETTINGS}
        setSettings={noop}
        onOpenLibrary={noop}
        showToast={noop}
      />
    );
    expect(html).toContain('data-testid="print-controls-collapse"');
    expect(html).toContain('data-controls="open"');
    expect(html).not.toContain('aria-label="Next page"');
  });
});

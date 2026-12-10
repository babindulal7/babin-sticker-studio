// Render smoke tests for the app shell and the shared UI primitives.
//
// These catch render-time crashes that the unit tests of the pure logic cannot see.
// A component that reads a value before it is initialised, for example in a hook
// dependency list, throws a ReferenceError while rendering and takes the whole app
// down. The browser tests would catch it too, but only after a full build and a
// browser start, so it is worth having a fast check here as well.

import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import App from "../BabinRentals-StickerApp.jsx";
import { QuickSearchModal } from "../src/components/common/QuickSearchModal.jsx";
import { SettingsModal } from "../src/components/common/SettingsModal.jsx";
import { Modal } from "../src/components/common/Modal.jsx";
import { Table } from "../src/components/common/Table.jsx";
import { Button } from "../src/components/common/Button.jsx";
import { Input, Select, Textarea } from "../src/components/common/Input.jsx";
import { ToastProvider } from "../src/components/common/Toast.jsx";

describe("the app shell renders", () => {
  it("renders the whole application without throwing", () => {
    const html = renderToStaticMarkup(<App />);
    expect(typeof html).toBe("string");
    expect(html.length).toBeGreaterThan(0);
  });
});

describe("the modals render while they are closed", () => {
  // Both modals are mounted by the app on every page, so their render path runs
  // even when they are not open. They must not read anything before it exists.
  it("the quick search modal renders when closed", () => {
    expect(() => renderToStaticMarkup(<QuickSearchModal isOpen={false} onClose={() => {}} items={[]} />)).not.toThrow();
  });

  it("the settings modal renders when closed", () => {
    expect(() => renderToStaticMarkup(<SettingsModal isOpen={false} onClose={() => {}} />)).not.toThrow();
  });

  it("the quick search modal renders when open", () => {
    const html = renderToStaticMarkup(
      <QuickSearchModal
        isOpen
        onClose={() => {}}
        items={[{ id: "1", sku: "CAM-01", name: "Camera", category: "Camera" }]}
      />
    );
    expect(html).toContain("quick-search-input");
    expect(html).toContain("CAM-01");
  });
});

describe("the shared primitives render", () => {
  it("the modal renders its panel with the dialog role", () => {
    const html = renderToStaticMarkup(
      <Modal isOpen onClose={() => {}} title="Example">
        <p>Body</p>
      </Modal>
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain("Example");
    expect(html).toContain("Body");
  });

  it("the table renders its rows and headers", () => {
    const html = renderToStaticMarkup(
      <Table
        data={[
          { id: "a", sku: "CAM-01" },
          { id: "b", sku: "CAM-02" },
        ]}
        columns={[{ key: "sku", header: "SKU" }]}
        rowKey="id"
      />
    );
    expect(html).toContain("CAM-01");
    expect(html).toContain("CAM-02");
    expect(html).toContain("SKU");
  });

  it("the button renders its label", () => {
    expect(renderToStaticMarkup(<Button>Save</Button>)).toContain("Save");
  });

  it("the form controls render their labels", () => {
    const html = renderToStaticMarkup(
      <>
        <Input label="Name" value="" onChange={() => {}} />
        <Select label="Category" value="Camera" options={["Camera", "Lens"]} onChange={() => {}} />
        <Textarea label="Notes" value="" onChange={() => {}} />
      </>
    );
    expect(html).toContain("Name");
    expect(html).toContain("Category");
    expect(html).toContain("Notes");
  });
});

describe("the toast container is a single live region", () => {
  // Nested live regions make a screen reader announce the same toast twice, so
  // only the container may carry live region semantics.
  it("announces additions once, from the container", () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <p>content</p>
      </ToastProvider>
    );

    const liveRegions = html.match(/aria-live=/g) ?? [];
    expect(liveRegions.length).toBe(1);
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-relevant="additions"');
    expect(html).not.toContain('role="alert"');
  });
});

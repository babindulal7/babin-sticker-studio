// The label lookup on the Print Queue page's Verify tab: find a printed label by its asset tag, record a scan against
// it, and check a run of labels. It moved here from the Production page, so there is one Verify place.
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LabelLookup } from "../src/components/verify/LabelLookup.jsx";
import { ProductionWorkspace } from "../src/components/production/ProductionWorkspace.jsx";
import { buildAssetIndex } from "../src/utils/assetIdentity.js";
import { findByScan } from "../src/utils/labelLifecycle.js";
import { normalizeScan } from "../src/utils/scanSession.js";

const READY = { status: "ready", error: null, events: [], view: null, recordAll: async () => ({ ok: true }) };

describe("LabelLookup", () => {
  it("offers the find form and the batch scan once the history is ready, even with nothing printed", () => {
    const out = renderToStaticMarkup(<LabelLookup items={[]} history={READY} />);
    expect(out).toMatch(/<button[^>]*disabled=""[^>]*>Find label<\/button>/);
    expect(out).toContain("Type or scan an asset tag to look it up.");
    expect(out).toContain('data-testid="batch-scan-verify"');
    expect(out).not.toContain('role="alert"');
  });

  it("shows why the history cannot be read, and no form that could not work", () => {
    const out = renderToStaticMarkup(
      <LabelLookup items={[]} history={{ ...READY, status: "error", error: "The job history could not be read." }} />
    );
    expect(out).toContain("The job history could not be read.");
    expect(out).not.toContain("Find label");
    expect(out).not.toContain("batch-scan-verify");
  });

  it("waits with a skeleton while the history loads", () => {
    const out = renderToStaticMarkup(<LabelLookup items={[]} history={{ ...READY, status: "loading" }} />);
    expect(out).not.toContain("Find label");
    expect(out).not.toContain('role="alert"');
  });
});

describe("the row density choice", () => {
  it("is offered only when there is more than one label to space out", () => {
    const source = readFileSync(new URL("../src/components/verify/LabelLookup.jsx", import.meta.url), "utf8");
    expect(source).toMatch(/found\.labels\.length > 1 && \(?\s*<RowDensityControl/);
    expect(renderToStaticMarkup(<LabelLookup items={[]} history={READY} />)).not.toContain("Row density");
  });
});

describe("reading a scanned code", () => {
  const items = [{ id: "a", sku: "CAM-A", name: "Camera A", category: "Camera", qrToken: "tok12345678" }];

  it("reads a shop link as its SKU, so a QR code finds the label the scan check passes", () => {
    const read = normalizeScan("https://babinrentals.com/products/camera-a?sku=CAM-A", { items });
    expect(read).toBe("CAM-A");
    expect(findByScan([{ key: "CAM-A#1", sku: "CAM-A", copy: 1 }], read, buildAssetIndex(items)).status).toBe("found");
  });

  it("accepts a link longer than an asset tag in every scan box", () => {
    const out = renderToStaticMarkup(<LabelLookup items={items} history={READY} />);
    expect(out).not.toContain('maxLength="118"');
    expect(out.match(/maxLength="500"/g)).toHaveLength(2);
  });
});

describe("Production without the lookup", () => {
  it("lists five tools and no second Verify", () => {
    const out = renderToStaticMarkup(<ProductionWorkspace items={[]} />);
    expect(out.match(/class="prod-tool"/g)).toHaveLength(5);
    expect(out).not.toContain("Verify / lookup");
    expect(out).not.toContain("Row density");
  });
});

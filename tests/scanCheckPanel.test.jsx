import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ScanCheck } from "../src/components/verify/ScanCheck.jsx";

// Renders the scan check panel to HTML (no browser needed) and checks what the operator sees
// before and after the job is scanned. Interaction logic is covered in scanSession.test.js.

const manifest = {
  jobId: "J-20261209-093012-ab12",
  expected: [
    { sku: "CAM-FX3-01", templateId: "t2x", count: 1 },
    { sku: "KIT_001", templateId: "t4", count: 2 },
  ],
};

describe("scan check panel", () => {
  it("shows the job, the expected labels and the scan box before any read", () => {
    const html = renderToStaticMarkup(<ScanCheck manifest={manifest} />);
    expect(html).toContain("Scan or type");
    expect(html).toContain("CAM-FX3-01");
    expect(html).toContain("KIT_001");
    expect(html).toContain("Check not complete");
    expect(html).toContain("Equipment Tag");
  });

  it("does not show the reprint or recent-read lists until something is scanned", () => {
    const html = renderToStaticMarkup(<ScanCheck manifest={manifest} />);
    expect(html).not.toContain("Labels to print again");
    expect(html).not.toContain("Recent reads");
  });

  it("offers the CSV report button", () => {
    const html = renderToStaticMarkup(<ScanCheck manifest={manifest} />);
    expect(html).toContain("Save scan report (.csv)");
  });
});

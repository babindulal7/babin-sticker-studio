import { describe, it, expect } from "vitest";
import {
  QR_LINK_MIN_HEIGHT_MM,
  TEMPLATES,
  labelQrContent,
  labelQrValue,
  labelShopLink,
  productSlug,
} from "../src/config/tokens.js";
import { createScanSession, normalizeScan, recordScan, SCAN_STATUS } from "../src/utils/scanSession.js";

const FX3 = { sku: "CAM-FX3-01", name: "Sony FX3 Camera Body" };

describe("Bare SKU value (the barcode, and the QR on small labels)", () => {
  it("holds the bare SKU", () => {
    expect(labelQrValue("CAM-FX3-01")).toBe("CAM-FX3-01");
    expect(labelQrValue("CAM-FX3-01")).not.toContain("http");
  });

  it("trims stray spaces and gives an empty value for a missing SKU", () => {
    expect(labelQrValue("  CAM-FX3-01 ")).toBe("CAM-FX3-01");
    expect(labelQrValue(undefined)).toBe("");
  });
});

describe("Label QR content (RULING 2026-12-13)", () => {
  it("names products the way the shop does", () => {
    expect(productSlug("Sony FX5 Body Kit (No Lens)")).toBe("sony-fx5-body-kit-no-lens");
    expect(productSlug("Tilta Mirage matte-box (2 slot)with FSND")).toBe("tilta-mirage-matte-box-2-slot-with-fsnd");
    expect(productSlug("  ")).toBe("");
  });

  it("builds the shop link with the SKU in it", () => {
    expect(labelShopLink(FX3)).toBe("https://babinrentals.com/products/sony-fx3-camera-body?sku=CAM-FX3-01");
  });

  it("uses a saved product link on the shop's own site, and ignores any other saved link", () => {
    const own = { ...FX3, qr_url: "https://www.babinrentals.com/products/fx3-full-kit/" };
    expect(labelShopLink(own)).toBe("https://babinrentals.com/products/fx3-full-kit?sku=CAM-FX3-01");
    for (const qr_url of [
      "https://bqbl.it/abc",
      "https://evil.example/products/x",
      "javascript:alert(1)",
      "not a link",
    ])
      expect(labelShopLink({ ...FX3, qr_url })).toBe(
        "https://babinrentals.com/products/sony-fx3-camera-body?sku=CAM-FX3-01"
      );
  });

  it("puts the link on labels 25 mm tall and up, and the bare SKU on smaller ones", () => {
    for (const [id, t] of Object.entries(TEMPLATES)) {
      const content = labelQrContent(FX3, id);
      if (t.h >= QR_LINK_MIN_HEIGHT_MM) expect(content, id).toContain("https://");
      else expect(content, id).toBe("CAM-FX3-01");
    }
  });

  it("falls back to the bare SKU when there is no name to build a link from", () => {
    expect(labelQrContent({ sku: "CAM-FX3-01" }, "t4")).toBe("CAM-FX3-01");
    expect(labelQrContent({ sku: "", name: "Sony FX3" }, "t4")).toBe("");
  });

  it("escapes SKU characters that would break the link", () => {
    const link = labelShopLink({ sku: "A&B #1", name: "Odd" });
    expect(new URL(link).searchParams.get("sku")).toBe("A&B #1");
  });
});

describe("Scan check reads the SKU out of a link", () => {
  it("takes the sku value from a scanned link and leaves plain reads alone", () => {
    expect(normalizeScan("https://babinrentals.com/products/sony-fx3-camera-body?sku=CAM-FX3-01\r\n")).toBe(
      "CAM-FX3-01"
    );
    expect(normalizeScan(" CAM-FX3-01\n")).toBe("CAM-FX3-01");
    expect(normalizeScan("https://babinrentals.com/products/x")).toBe("https://babinrentals.com/products/x");
  });

  it("counts a link scan as a pass for its SKU", () => {
    const session = createScanSession([{ sku: "CAM-FX3-01", templateId: "t4", count: 1 }]);
    const { scan } = recordScan(session, labelQrContent(FX3, "t4"));
    expect(scan.status).toBe(SCAN_STATUS.pass);
    expect(scan.sku).toBe("CAM-FX3-01");
  });
});

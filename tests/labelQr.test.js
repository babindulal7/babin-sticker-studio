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

  it("never guesses a product link from an item name", () => {
    expect(labelShopLink(FX3)).toBe("");
    expect(labelQrContent(FX3, "t4")).toBe("CAM-FX3-01");
  });

  it("uses a saved HTTPS product link and retains its query parameters", () => {
    const own = { ...FX3, qr_url: "https://babinrentals.com/products/fx3-full-kit/?ref=inventory#top" };
    expect(labelShopLink(own)).toBe("https://babinrentals.com/products/fx3-full-kit/?ref=inventory&sku=CAM-FX3-01");
    for (const qr_url of [
      "https://bqbl.it/abc",
      "https://evil.example/products/x",
      "https://babinrentals.com:8443/products/x",
      "https://user:password@babinrentals.com/products/x",
      "http://babinrentals.com/products/x",
      "javascript:alert(1)",
      "not a link",
    ]) {
      expect(labelShopLink({ ...FX3, qr_url })).toBe("");
      expect(labelQrContent({ ...FX3, qr_url }, "t4")).toBe("CAM-FX3-01");
    }
  });

  it("keeps saved links on legacy labels 25 mm tall and up, and bare SKU on smaller ones", () => {
    const item = { ...FX3, qr_url: "https://babinrentals.com/products/synthetic-fx3" };
    for (const [id, t] of Object.entries(TEMPLATES)) {
      const content = labelQrContent(item, id);
      if (t.h >= QR_LINK_MIN_HEIGHT_MM) expect(content, id).toContain("https://");
      else expect(content, id).toBe("CAM-FX3-01");
    }
  });

  it("falls back to the bare SKU without a saved link", () => {
    expect(labelQrContent({ sku: "CAM-FX3-01" }, "t4")).toBe("CAM-FX3-01");
    expect(labelQrContent({ sku: "", name: "Sony FX3" }, "t4")).toBe("");
  });

  it("escapes SKU characters that would break the link", () => {
    const link = labelShopLink({ sku: "A&B #1", qr_url: "https://babinrentals.com/products/synthetic-odd" });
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
    const item = { ...FX3, qr_url: "https://babinrentals.com/products/synthetic-fx3" };
    const { scan } = recordScan(session, labelQrContent(item, "t4"));
    expect(scan.status).toBe(SCAN_STATUS.pass);
    expect(scan.sku).toBe("CAM-FX3-01");
  });
});

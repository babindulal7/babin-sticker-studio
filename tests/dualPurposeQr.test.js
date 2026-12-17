import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  DEFAULT_QR_BASE_URL,
  DEFAULT_QR_DESIGN_CONFIG,
  QR_ENTITY_TYPES,
  QR_ERROR_LEVELS,
  buildDualPurposeQrUrl,
  ensureBulkQrIdentities,
  ensureItemQrIdentity,
  ensureUnitQrTokens,
  generateQrToken,
  isValidQrToken,
  parseQrPayload,
  resolveQrPayload,
  resolveScannedPayload,
  validateCustomQrUrl,
  validateSavedProductUrl,
  validateQrBaseUrl,
  validateQrPrintability,
} from "../src/utils/qrIdentity.js";
import { decodeQrSvg } from "../src/utils/codeDecode.js";
import { normalizeScan } from "../src/utils/scanSession.js";
import { StickerRender } from "../src/components/sticker/StickerRender.jsx";
import { DEFAULT_SETTINGS } from "../src/config/tokens.js";
import { autoMapHeaders } from "../src/utils/importUtils.js";

function qrSvgFrom(markup) {
  const m = markup.match(/<svg[^>]*aria-label="Scan QR"[^>]*>[\s\S]*?<\/svg>/);
  return m ? m[0] : null;
}

describe("QR-01: Dual-purpose QR payload & stable identity", () => {
  it("generates opaque high-entropy HTTPS URLs without private data", () => {
    const token = generateQrToken();
    expect(isValidQrToken(token)).toBe(true);
    expect(token.length).toBe(12);
    const url = buildDualPurposeQrUrl(token);
    expect(url).toBe(`https://babinrentals.com/e/${token}`);
    expect(url).not.toContain("{");
    expect(url).not.toContain("sku=");
  });

  it("never collides with active or retired tokens", () => {
    const used = new Set(["7Kp4mN9xQ2aB"]);
    const retired = ["9Xm2kP4vR8cD"];
    const item = ensureItemQrIdentity(
      { id: "asset-1", sku: "CAM-FX3-001", name: "Sony FX3", qrToken: "9Xm2kP4vR8cD" },
      { usedTokens: used, retiredTokens: retired }
    );
    expect(item.qrToken).not.toBe("9Xm2kP4vR8cD");
    expect(item.qrToken).not.toBe("7Kp4mN9xQ2aB");
    expect(isValidQrToken(item.qrToken)).toBe(true);
  });

  it("preserves token across name and SKU edits and resolves updated SKU", () => {
    const initial = ensureItemQrIdentity({ id: "asset-1", sku: "CAM-FX3-001", name: "Sony FX3" });
    const printedUrl = buildDualPurposeQrUrl(initial.qrToken);

    // Later, operator renames item and updates SKU
    const updated = { ...initial, sku: "CAM-FX3-PRO-01", name: "Sony FX3 Cinema Body" };
    expect(updated.qrToken).toBe(initial.qrToken);

    const resolved = resolveScannedPayload(printedUrl, { items: [updated] });
    expect(resolved.status).toBe("resolved");
    expect(resolved.assetId).toBe("asset-1");
    expect(resolved.sku).toBe("CAM-FX3-PRO-01");
    expect(resolved.name).toBe("Sony FX3 Cinema Body");
    expect(resolved.url).toBe(printedUrl);
  });

  it("assigns distinct permanent tokens to multiple physical units sharing a product SKU", () => {
    const baseItem = ensureItemQrIdentity({ id: "prod-1", sku: "BAT-VM-98", name: "V-Mount 98Wh", quantity: 3 });
    const first = ensureUnitQrTokens(baseItem, ["BAT-VM-98-01", "BAT-VM-98-02", "BAT-VM-98-03"]);
    expect(first.changed).toBe(true);
    const tokens = Object.values(first.tokensByUnit);
    expect(new Set(tokens).size).toBe(3);
    expect(tokens).not.toContain(baseItem.qrToken);

    // Reprinting the same units reuses the exact same tokens (idempotent)
    const reprint = ensureUnitQrTokens(first.item, ["BAT-VM-98-01", "BAT-VM-98-02", "BAT-VM-98-03"]);
    expect(reprint.changed).toBe(false);
    expect(reprint.tokensByUnit).toEqual(first.tokensByUnit);
  });

  it("bulk identity assignment is idempotent and preserves existing SKUs and serials", () => {
    const items = [
      { id: "1", sku: "CAM-FX3-01", name: "Sony FX3", serial_number: "SN-1001" },
      { id: "2", sku: "LNS-2470-01", name: "Sigma 24-70mm", serial_number: "SN-2002" },
    ];
    const pass1 = ensureBulkQrIdentities(items);
    expect(pass1.changed).toBe(true);
    expect(pass1.items).toHaveLength(2);
    expect(pass1.items[0].sku).toBe("CAM-FX3-01");
    expect(pass1.items[0].serial_number).toBe("SN-1001");
    expect(pass1.items[0].qrToken).not.toBe(pass1.items[1].qrToken);

    const pass2 = ensureBulkQrIdentities(pass1.items);
    expect(pass2.changed).toBe(false);
    expect(pass2.items).toBe(pass1.items);
  });
});

describe("QR-01 / QR-05: Origin, scheme, and token security validation", () => {
  it("validates approved HTTPS base URLs and rejects unsafe or malformed origins", () => {
    expect(validateQrBaseUrl("https://babinrentals.com").ok).toBe(true);
    expect(validateQrBaseUrl("http://babinrentals.com").ok).toBe(false);
    expect(validateQrBaseUrl("http://localhost:5173", { allowLocalhost: false }).ok).toBe(false);
    expect(validateQrBaseUrl("http://localhost:5173", { allowLocalhost: true }).ok).toBe(true);
    expect(validateQrBaseUrl("https://user:pass@babinrentals.com").ok).toBe(false);
    expect(validateQrBaseUrl("https://babinrentals.com/path").ok).toBe(false);
    expect(validateQrBaseUrl("javascript:alert(1)").ok).toBe(false);
    expect(validateQrBaseUrl("https://xn--babinrentals-99a.com").ok).toBe(false);
  });

  it("rejects lookalike domains, unsafe schemes, malformed tokens, and unsupported routes on scan", () => {
    const hostileInputs = [
      "https://babinrentals.com.evil.com/e/7Kp4mN9xQ2aB",
      "https://evil-babinrentals.com/e/7Kp4mN9xQ2aB",
      "http://babinrentals.com/e/7Kp4mN9xQ2aB",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "https://babinrentals.com/e/short",
      "https://babinrentals.com/e/bad!token$123",
      "https://babinrentals.com/e/a/b/c",
      "https://babinrentals.com/admin/reset",
    ];
    for (const raw of hostileInputs) {
      const parsed = parseQrPayload(raw);
      expect(parsed.valid, raw).toBe(false);
      const resolved = resolveScannedPayload(raw, { items: [] });
      expect(resolved.status, raw).toBe("invalid");
    }
  });

  it("hardens normalizeScan against hostile origins and unsafe schemes", () => {
    expect(normalizeScan("https://evil.example/products/x?sku=CAM-FX3-01")).toBe("");
    expect(normalizeScan("javascript:alert(1)")).toBe("");
    expect(normalizeScan("https://babinrentals.com/products/sony-fx3?sku=CAM-FX3-01")).toBe("CAM-FX3-01");
  });

  it("validates explicit Custom URL opt-in strictly as HTTPS", () => {
    expect(validateCustomQrUrl("https://babinrentals.com/guides/fx3").ok).toBe(true);
    expect(validateCustomQrUrl("javascript:alert(1)").ok).toBe(false);
    expect(validateCustomQrUrl("http://babinrentals.com/guides/fx3").ok).toBe(false);
  });
});

describe("QR-02 / QR-07: Scan resolution, ambiguity, offline, and typed entities", () => {
  const items = [
    {
      id: "u-1",
      sku: "CAM-FX3-01",
      name: "Sony FX3 #1",
      qrToken: "7Kp4mN9xQ2aB",
      entityType: "equipment_unit",
      serial_number: "SN-01",
    },
    {
      id: "u-2",
      sku: "DUP-SKU",
      name: "Shared SKU Unit A",
      qrToken: "8Lq5nP2yR3bC",
      entityType: "equipment_unit",
      serial_number: "SN-A",
    },
    {
      id: "u-3",
      sku: "DUP-SKU",
      name: "Shared SKU Unit B",
      qrToken: "9Mr6pQ3zS4cD",
      entityType: "equipment_unit",
      serial_number: "SN-B",
    },
    { id: "r-1", sku: "RACK-A2", name: "Camera Rack A2", qrToken: "4Hn8wT5vK6dE", entityType: "rack" },
  ];

  it("returns both SKU and URL for dual-purpose token scans", () => {
    const res = resolveScannedPayload("https://babinrentals.com/e/7Kp4mN9xQ2aB", { items });
    expect(res.status).toBe("resolved");
    expect(res.entityType).toBe("equipment_unit");
    expect(res.assetId).toBe("u-1");
    expect(res.sku).toBe("CAM-FX3-01");
    expect(res.url).toBe("https://babinrentals.com/e/7Kp4mN9xQ2aB");
  });

  it("never silently selects an arbitrary asset when a legacy SKU matches multiple units", () => {
    const res = resolveScannedPayload("DUP-SKU", { items });
    expect(res.status).toBe("ambiguous");
    expect(res.matches).toHaveLength(2);
    expect(res.assetId).toBeNull();
  });

  it("reports retired and offline-unresolved tokens cleanly", () => {
    const retired = resolveScannedPayload("https://babinrentals.com/e/5Jp9xV6wL7eF", {
      items,
      retiredTokens: ["5Jp9xV6wL7eF"],
    });
    expect(retired.status).toBe("retired");

    const offline = resolveScannedPayload("https://babinrentals.com/e/6Kq2yW7xM8fG", {
      items,
      offline: true,
    });
    expect(offline.status).toBe("offline_unresolved");
    expect(offline.sku).toBeNull();
    expect(offline.url).toBe("https://babinrentals.com/e/6Kq2yW7xM8fG");
  });

  it("returns malformed_url instead of throwing URIError on invalid percent-encoding", () => {
    for (const badUrl of ["https://babinrentals.com/items/%E0%A4%A", "https://babinrentals.com/items/%ZZ"]) {
      const parsed = parseQrPayload(badUrl);
      expect(parsed.valid).toBe(false);
      expect(parsed.kind).toBe("malformed_url");
      expect(() => resolveScannedPayload(badUrl, { items })).not.toThrow();
    }
  });

  it("protects rack/shelf/location internal details on public scans while allowing staff scans", () => {
    const staffScan = resolveScannedPayload("https://babinrentals.com/e/4Hn8wT5vK6dE", { items, role: "staff" });
    expect(staffScan.status).toBe("resolved");
    expect(staffScan.entityType).toBe("rack");
    expect(staffScan.sku).toBe("RACK-A2");

    const publicScan = resolveScannedPayload("https://babinrentals.com/e/4Hn8wT5vK6dE", { items, role: "public" });
    expect(publicScan.status).toBe("resolved");
    expect(publicScan.publicSafeOnly).toBe(true);
    expect(publicScan.assetId).toBeNull();
    expect(publicScan.sku).toBeNull();
    expect(publicScan.name).not.toContain("A2");
  });

  it("supports all expected entity types", () => {
    expect(QR_ENTITY_TYPES).toEqual(
      expect.arrayContaining(["equipment_unit", "equipment_product", "rack", "shelf", "case", "location"])
    );
  });
});

describe("QR-03 / QR-09: Rendered QR decodes across modes, shapes, and EC levels", () => {
  const item = {
    id: "fx3-1",
    sku: "CAM-FX3-01",
    name: "Sony FX3",
    category: "Camera",
    qrToken: "7Kp4mN9xQ2aB",
    qr_url: "https://babinrentals.com/products/synthetic-fx3",
  };
  const settings = {
    ...DEFAULT_SETTINGS,
    codeOnSmallLabels: true,
    qrBaseUrl: DEFAULT_QR_BASE_URL,
    qrResolverStatus: "verified",
  };

  it("decodes exact HTTPS dual-purpose URL from rendered SVG across rectangular, square, round, and oval shapes", () => {
    const expected = "https://babinrentals.com/products/synthetic-fx3?sku=CAM-FX3-01";
    const qrConfig = { ...DEFAULT_QR_DESIGN_CONFIG, mode: "dual-purpose", errorCorrectionLevel: "M" };

    for (const templateId of ["t3", "t4", "tsq", "tcr", "tov"]) {
      const markup = renderToStaticMarkup(
        React.createElement(StickerRender, {
          templateId,
          item,
          theme: "light",
          codeType: "qr",
          settings,
          qrConfig,
        })
      );
      const svg = qrSvgFrom(markup);
      expect(svg, templateId).not.toBeNull();
      const decoded = decodeQrSvg(svg);
      expect(decoded.text, templateId).toBe(expected);
      expect(decoded.ecLevel, templateId).toBe("M");
    }
  });

  it("supports all QR modes and error-correction levels", () => {
    for (const ec of QR_ERROR_LEVELS) {
      const qrConfig = { ...DEFAULT_QR_DESIGN_CONFIG, mode: "dual-purpose", errorCorrectionLevel: ec };
      const markup = renderToStaticMarkup(
        React.createElement(StickerRender, {
          templateId: "t3",
          item,
          theme: "light",
          codeType: "qr",
          settings,
          qrConfig,
        })
      );
      const decoded = decodeQrSvg(qrSvgFrom(markup));
      expect(decoded.text).toBe("https://babinrentals.com/products/synthetic-fx3?sku=CAM-FX3-01");
      expect(decoded.ecLevel).toBe(ec);
    }

    expect(resolveQrPayload({ item, templateId: "t3", settings, qrConfig: { mode: "sku-only" } })).toBe("CAM-FX3-01");
    expect(resolveQrPayload({ item, templateId: "t3", settings, qrConfig: { mode: "website-only" } })).toBe(
      "https://babinrentals.com/products/synthetic-fx3"
    );
    expect(
      resolveQrPayload({
        item,
        templateId: "t3",
        settings,
        qrConfig: { mode: "custom-url", customUrl: "https://babinrentals.com/custom/1" },
      })
    ).toBe("https://babinrentals.com/custom/1");
  });

  it("warns on printability when payload is too dense for a small thermal label", () => {
    const tight = validateQrPrintability({
      payload: "https://babinrentals.com/e/7Kp4mN9xQ2aB",
      templateId: "t1",
      errorCorrectionLevel: "H",
      paperSize: "Roll",
      rollDpi: 203,
    });
    expect(tight.level).not.toBe("ok");
    expect(tight.issues.length).toBeGreaterThan(0);

    const comfortable = validateQrPrintability({
      payload: "https://babinrentals.com/e/7Kp4mN9xQ2aB",
      templateId: "t4",
      errorCorrectionLevel: "M",
      paperSize: "A4",
    });
    expect(comfortable.ok).toBe(true);
    expect(comfortable.quietModules).toBeGreaterThanOrEqual(4);
  });

  it("auto-maps common spreadsheet link headers to qr_url during import", () => {
    expect(autoMapHeaders(["Item Name", "SKU", "Product Link"]).qr_url).toBe("Product Link");
    expect(autoMapHeaders(["Item Name", "SKU", "Website"]).qr_url).toBe("Website");
    expect(autoMapHeaders(["Item Name", "SKU", "URL"]).qr_url).toBe("URL");
  });
});

describe("permanent QR identity conflict safety", () => {
  const token = "7Kp4mN9xQ2aB";
  const a = { id: "a", sku: "A", qrToken: token };
  const b = { id: "b", sku: "B", unitQrTokens: { "B-01": token } };

  it("fails closed when secure randomness is unavailable", () => {
    vi.stubGlobal("crypto", undefined);
    try {
      expect(() => generateQrToken()).toThrow(/Secure random/);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("refuses duplicate existing product/unit tokens without changing inventory", () => {
    const items = [a, b];
    expect(() => ensureBulkQrIdentities(items)).toThrow(/conflict/);
    expect(items).toEqual([a, b]);
    expect(a.qrToken).toBe(token);
    expect(b.unitQrTokens["B-01"]).toBe(token);
  });

  it("never resolves a duplicate token to an arbitrary asset, including public scans", () => {
    const url = buildDualPurposeQrUrl(token);
    for (const role of ["staff", "public"]) {
      const result = resolveScannedPayload(url, { items: [a, b], role });
      expect(result.status).toBe("ambiguous");
      expect(result.assetId).toBeNull();
      expect(result.sku).toBeNull();
    }
  });
});

describe("unverified live resolver fallback", () => {
  const item = {
    id: "chiopt-test",
    sku: "LEN-CH75250-01",
    name: "CHIOPT XTREME 75–250mm T3.2 Cine Zoom",
    shortName: "CHIOPT 75–250 T3.2",
    qrToken: "fMAkYXWbr1bf",
    category: "Lens",
  };
  const request = { item, templateId: "t2x", qrConfig: DEFAULT_QR_DESIGN_CONFIG };
  it("keeps an assigned token but does not print token URLs by default", () => {
    expect(resolveQrPayload({ ...request, settings: { qrResolverStatus: "unverified" } })).toBe(item.sku);
    expect(item.qrToken).toBe("fMAkYXWbr1bf");
    expect(resolveQrPayload({ ...request, settings: { qrResolverStatus: "verified" } })).toBe(item.sku);
  });
  it("uses an explicitly saved equipment page with the SKU, never a guessed slug", () => {
    const linked = { ...item, qr_url: "https://babinrentals.com/products/example-existing-product" };
    const payload = resolveQrPayload({ ...request, item: linked });
    expect(payload).toBe("https://babinrentals.com/products/example-existing-product?sku=LEN-CH75250-01");
    expect(normalizeScan(payload)).toBe(item.sku);
    expect(resolveQrPayload({ ...request, item: linked, templateId: "t1l" })).toBe(payload);
    expect(resolveQrPayload({ ...request, item: linked, settings: { qrResolverStatus: "verified" } })).toBe(payload);
  });
  it("rejects unapproved origins, unsafe schemes, token paths and missing links", () => {
    for (const qr_url of [
      "",
      "https://babinrentals.com.evil.test/products/x",
      "http://babinrentals.com/products/x",
      "https://user:pass@babinrentals.com/products/x",
      "https://babinrentals.com/e/fMAkYXWbr1bf",
    ]) {
      expect(resolveQrPayload({ ...request, item: { ...item, qr_url } })).toBe(item.sku);
    }
  });
  it("does not use product URLs for internal rack and shelf labels", () => {
    expect(
      resolveQrPayload({
        ...request,
        item: { ...item, entityType: "rack", qr_url: "https://babinrentals.com/products/example" },
      })
    ).toBe(item.sku);
  });
  it("renders the compact lens label with its short name, SKU and actual fallback QR", () => {
    const markup = renderToStaticMarkup(
      React.createElement(StickerRender, {
        templateId: "t2x",
        item,
        settings: DEFAULT_SETTINGS,
        qrConfig: DEFAULT_QR_DESIGN_CONFIG,
      })
    );
    expect(markup).toContain(item.shortName);
    expect(markup.replace(/\r?\n/g, "")).toContain(item.sku);
    expect(decodeQrSvg(qrSvgFrom(markup)).text).toBe(item.sku);
  });

  it("falls back to product_url/public_url when qr_url is absent, and honours explicit blank qr_url", () => {
    const legacy = { ...item, product_url: "https://babinrentals.com/products/legacy-lens" };
    expect(resolveQrPayload({ ...request, item: legacy })).toBe(
      "https://babinrentals.com/products/legacy-lens?sku=LEN-CH75250-01"
    );
    const cleared = { ...legacy, qr_url: "" };
    expect(resolveQrPayload({ ...request, item: cleared })).toBe(item.sku);
  });

  it("keeps validateQrPrintability in sync with t1, t3 large, t2x compact, and Roll 203 dpi rendering", () => {
    const t1 = validateQrPrintability({ payload: "CAM-FX3-01", templateId: "t1", theme: "light" });
    expect(t1.marginModules).toBe(0);
    expect(t1.moduleMm).toBeCloseTo(8.2 / 21, 3);

    const t3Large = validateQrPrintability({
      payload: "CAM-FX3-01",
      templateId: "t3",
      theme: "light",
      sizePreset: "large",
    });
    // Clamped to inner height (30 - 2*2.5 = 25 mm), inset 1.5 mm each side -> drawMm = 22 mm
    expect(t3Large.moduleMm).toBeCloseTo(22 / (21 + 2 * t3Large.marginModules), 4);

    const rollMarkup = renderToStaticMarkup(
      React.createElement(StickerRender, {
        templateId: "t2x",
        item: { ...item, qr_url: "https://babinrentals.com/products/sony-fx3-cinema-camera" },
        settings: { ...DEFAULT_SETTINGS, paperSize: "A4" },
        qrConfig: DEFAULT_QR_DESIGN_CONFIG,
        paperSize: "Roll",
        rollDpi: 203,
      })
    );
    const rollPlan = validateQrPrintability({
      payload: "https://babinrentals.com/products/sony-fx3-cinema-camera?sku=LEN-CH75250-01",
      templateId: "t2x",
      theme: "light",
      paperSize: "Roll",
      rollDpi: 203,
    });
    expect(rollPlan.moduleMm).toBeGreaterThanOrEqual(0.375);
    expect(qrSvgFrom(rollMarkup)).not.toBeNull();
  });
});

describe("Saved product link reaches the dual-purpose QR", () => {
  const request = { templateId: "t1", settings: {}, qrConfig: { mode: "dual-purpose" } };
  const link = "https://babinrentals.com/products/cam-1";

  it("encodes a link saved from the Designer (qr_url, product_url and public_url together)", () => {
    const item = { sku: "CAM-1", qr_url: link, product_url: link, public_url: link };
    expect(resolveQrPayload({ ...request, item })).toBe(`${link}?sku=CAM-1`);
  });

  it("still encodes a link an older Designer save left only in product_url or public_url", () => {
    expect(resolveQrPayload({ ...request, item: { sku: "CAM-1", product_url: link } })).toBe(`${link}?sku=CAM-1`);
    expect(resolveQrPayload({ ...request, item: { sku: "CAM-1", public_url: link } })).toBe(`${link}?sku=CAM-1`);
  });

  it("keeps a cleared qr_url cleared instead of reviving an old product_url", () => {
    expect(resolveQrPayload({ ...request, item: { sku: "CAM-1", qr_url: "", product_url: link } })).toBe("CAM-1");
  });

  it("explains why the Designer refuses a link the QR could not hold", () => {
    expect(validateSavedProductUrl(link)).toMatchObject({ ok: true, url: link });
    expect(validateSavedProductUrl("https://babinrentals.com/equipment/cam-1").error).toMatch(/\/products\//);
    expect(validateSavedProductUrl("https://example.com/products/cam-1").error).toMatch(/babinrentals\.com/);
    expect(validateSavedProductUrl("http://babinrentals.com/products/cam-1").ok).toBe(false);
  });
});

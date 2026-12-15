import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QrSettingsPanel } from "../src/components/designer/QrSettingsPanel.jsx";
import { QrScanModal } from "../src/components/library/QrScanModal.jsx";
import { LibraryView } from "../src/components/library/LibraryView.jsx";
import { DEFAULT_SETTINGS } from "../src/config/tokens.js";
import { DEFAULT_QR_DESIGN_CONFIG } from "../src/utils/qrIdentity.js";

describe("QrSettingsPanel static markup (QR-03)", () => {
  const item = {
    id: "fx3-1",
    sku: "CAM-FX3-01",
    name: "Sony FX3",
    category: "Camera",
    qrToken: "7Kp4mN9xQ2aB",
  };

  it("renders safe SKU fallback, unverified resolver alert, display toggles, and decode verify button", () => {
    const html = renderToStaticMarkup(
      <QrSettingsPanel
        qrConfig={DEFAULT_QR_DESIGN_CONFIG}
        onChange={() => {}}
        item={item}
        templateId="t3"
        settings={DEFAULT_SETTINGS}
      />
    );

    expect(html).toContain("CAM-FX3-01");
    expect(html).not.toContain("https://babinrentals.com/e/7Kp4mN9xQ2aB");
    expect(html).toContain('data-testid="qr-unverified-resolver-alert"');
    expect(html).toContain('data-testid="qr-verify-decode"');
    expect(html).not.toContain('data-testid="qr-open-product-link"');
    expect(html).toContain("Dual-purpose (Link + SKU)");
    expect(html).toContain("SKU only (Legacy)");
    expect(html).toContain("Website link only");
    expect(html).toContain("Custom URL (Opt-in)");
    expect(html).toContain("Show QR code");
    expect(html).toContain("Show equipment name");
    expect(html).toContain("Show SKU");
    expect(html).toContain("Show serial number");
    expect(html).toContain("Show company logo");
    expect(html).toContain("Show website text");
  });

  it("uses a saved product URL regardless of resolver status", () => {
    const html = renderToStaticMarkup(
      <QrSettingsPanel
        qrConfig={DEFAULT_QR_DESIGN_CONFIG}
        onChange={() => {}}
        item={{ ...item, qr_url: "https://babinrentals.com/products/synthetic-fx3" }}
        templateId="t3"
        settings={{ ...DEFAULT_SETTINGS, qrResolverStatus: "verified" }}
      />
    );
    expect(html).not.toContain('data-testid="qr-unverified-resolver-alert"');
    expect(html).toContain("https://babinrentals.com/products/synthetic-fx3?sku=CAM-FX3-01");
    expect(html).toContain('data-testid="qr-open-product-link"');
    expect(html).toContain('href="https://babinrentals.com/products/synthetic-fx3?sku=CAM-FX3-01"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("not website");
  });

  it("shows error for unsafe Custom URL scheme", () => {
    const html = renderToStaticMarkup(
      <QrSettingsPanel
        qrConfig={{ ...DEFAULT_QR_DESIGN_CONFIG, mode: "custom-url", customUrl: "javascript:alert(1)" }}
        onChange={() => {}}
        item={item}
        templateId="t3"
        settings={DEFAULT_SETTINGS}
      />
    );
    expect(html).toContain("Custom URL must use HTTPS");
  });
});

describe("LibraryView & QrScanModal static markup (QR-02 / QR-04)", () => {
  const items = [
    {
      id: "fx3-1",
      sku: "CAM-FX3-01",
      name: "Sony FX3",
      category: "Camera",
      qrToken: "7Kp4mN9xQ2aB",
      entityType: "equipment_unit",
    },
  ];

  it("renders Scan QR button in LibraryView", () => {
    const html = renderToStaticMarkup(
      <LibraryView
        items={items}
        setItems={() => {}}
        onOpenDesigner={() => {}}
        onAddToQueue={() => {}}
        showToast={() => {}}
        settings={DEFAULT_SETTINGS}
      />
    );
    expect(html).toContain('data-testid="library-scan-qr"');
    expect(html).toContain("Scan QR");
  });

  it("renders QrScanModal input and camera controls", () => {
    const html = renderToStaticMarkup(
      <QrScanModal isOpen onClose={() => {}} items={items} settings={DEFAULT_SETTINGS} onViewEquipment={() => {}} />
    );
    expect(html).toContain('data-testid="qr-scan-input"');
    expect(html).toContain("Use camera scanner");
  });
});

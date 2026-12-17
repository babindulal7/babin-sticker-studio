import React, { useId, useMemo, useState } from "react";
import QRCode from "qrcode";
import { CheckCircle2, Copy, ShieldAlert } from "lucide-react";
import {
  DEFAULT_QR_BASE_URL,
  DEFAULT_QR_DESIGN_CONFIG,
  normalizeQrDesignConfig,
  resolveQrPayload,
  savedProductUrl,
  validateCustomQrUrl,
  validateQrPrintability,
  validateSavedProductUrl,
} from "../../utils/qrIdentity.js";
import { decodeQrMatrix, matrixFromQrModel } from "../../utils/codeDecode.js";
import { layoutTemplate, parseContents } from "../../config/tokens.js";
import { qrToggleNote } from "../sticker/StickerRender.jsx";
import { Button } from "../common/Button.jsx";
import { InlineAlert } from "../common/InlineAlert.jsx";
import { Input, Select } from "../common/Input.jsx";
import { StatusChip } from "../common/StatusChip.jsx";

const MODE_OPTIONS = [
  { value: "dual-purpose", label: "Dual-purpose (Link + SKU)" },
  { value: "sku-only", label: "SKU only (Legacy)" },
  { value: "website-only", label: "Website link only" },
  { value: "custom-url", label: "Custom URL (Opt-in)" },
];

const EC_OPTIONS = [
  { value: "L", label: "L — Low (7% recovery, smallest)" },
  { value: "M", label: "M — Medium (15%, standard)" },
  { value: "Q", label: "Q — Quartile (25%)" },
  { value: "H", label: "H — High (30%, densest)" },
];

const SIZE_OPTIONS = [
  { value: "auto", label: "Auto (recommended)" },
  { value: "compact", label: "Compact" },
  { value: "standard", label: "Standard" },
  { value: "large", label: "Large" },
];

const PLACEMENT_OPTIONS = [
  { value: "right", label: "Right side" },
  { value: "left", label: "Left side" },
];

export function QrSettingsPanel({
  qrConfig,
  onChange,
  item,
  templateId,
  theme = "light",
  settings = null,
  onUpdateProductUrl = null,
}) {
  const cfg = useMemo(() => normalizeQrDesignConfig(qrConfig || DEFAULT_QR_DESIGN_CONFIG), [qrConfig]);
  const [verifyResult, setVerifyResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [editingUrl, setEditingUrl] = useState(false);
  const [urlDraft, setUrlDraft] = useState("");
  const [urlError, setUrlError] = useState("");
  const nameNoteId = useId();
  const nameNote = qrToggleNote(templateId, "name");
  const placementNote = qrToggleNote(templateId, "placement");

  const patch = (updates) => {
    setVerifyResult(null);
    onChange({ ...cfg, ...updates });
  };

  const payload = useMemo(
    () => resolveQrPayload({ item, templateId, settings, qrConfig: cfg }),
    [item, templateId, settings, cfg]
  );

  const customUrlCheck = useMemo(
    () => (cfg.mode === "custom-url" ? validateCustomQrUrl(cfg.customUrl) : { ok: true, error: null }),
    [cfg.mode, cfg.customUrl]
  );

  const hasContents = useMemo(() => {
    const t = layoutTemplate(templateId);
    return Boolean(t && t.h >= 45 && parseContents(item?.contents).length > 0);
  }, [templateId, item?.contents]);

  const printability = useMemo(
    () =>
      validateQrPrintability({
        payload,
        templateId,
        theme,
        hasContents,
        errorCorrectionLevel: cfg.errorCorrectionLevel,
        sizePreset: cfg.sizePreset,
        paperSize: settings?.paperSize || "A4",
        rollDpi: settings?.rollDpi ?? 203,
      }),
    [
      payload,
      templateId,
      theme,
      hasContents,
      cfg.errorCorrectionLevel,
      cfg.sizePreset,
      settings?.paperSize,
      settings?.rollDpi,
    ]
  );

  const usesPublicLink = cfg.mode === "dual-purpose" || cfg.mode === "website-only";
  const savedItemUrl = savedProductUrl(item);
  const savedLinkCheck = savedItemUrl
    ? validateSavedProductUrl(savedItemUrl, { baseUrl: settings?.qrBaseUrl || DEFAULT_QR_BASE_URL })
    : null;
  const linkCandidate = payload !== String(item?.sku ?? "").trim() ? payload : savedItemUrl;
  const canOpenProductLink = usesPublicLink && !item?.manual && Boolean(linkCandidate);
  const productLink = canOpenProductLink ? validateCustomQrUrl(linkCandidate) : null;

  const handleVerifyDecode = () => {
    if (!payload) {
      setVerifyResult({ ok: false, message: "No valid QR payload to verify." });
      return;
    }
    try {
      const model = QRCode.create(payload, { errorCorrectionLevel: cfg.errorCorrectionLevel });
      const decoded = decodeQrMatrix(matrixFromQrModel(model));
      if (decoded.text === payload) {
        setVerifyResult({
          ok: true,
          message: `Verified: QR v${decoded.version} (EC ${decoded.ecLevel}) decodes to exact payload.`,
        });
      } else {
        setVerifyResult({
          ok: false,
          message: `Mismatch: decoded "${decoded.text}" instead of expected payload.`,
        });
      }
    } catch (err) {
      setVerifyResult({
        ok: false,
        message: `Decode verification failed: ${err?.message || "unreadable QR"}`,
      });
    }
  };

  const handleCopyPayload = async () => {
    if (!payload || typeof navigator === "undefined" || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <section className="dsg-section" data-testid="qr-settings-section">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <h2 className="dsg-title" style={{ margin: 0 }}>
          QR &amp; display
        </h2>
        <StatusChip
          tone={printability.level === "ok" ? "green" : printability.level === "warn" ? "amber" : "red"}
          data-testid="qr-printability-chip"
        >
          {printability.level === "ok"
            ? `v${printability.version} · ${printability.moduleMm.toFixed(2)} mm`
            : printability.level === "warn"
              ? "Check size"
              : "Too dense"}
        </StatusChip>
      </div>

      <div className="dsg-stack">
        <Select
          label="QR mode"
          name="qr-mode"
          value={cfg.mode}
          onChange={(mode) => patch({ mode })}
          options={MODE_OPTIONS}
        />

        {cfg.mode === "custom-url" && (
          <Input
            label="Custom HTTPS URL"
            value={cfg.customUrl}
            onChange={(customUrl) => patch({ customUrl })}
            placeholder="https://babinrentals.com/..."
            error={!customUrlCheck.ok ? customUrlCheck.error : null}
          />
        )}

        {usesPublicLink && payload === String(item?.sku ?? "").trim() && (
          <InlineAlert tone="warn" data-testid="qr-unverified-resolver-alert">
            {savedLinkCheck && !savedLinkCheck.ok
              ? `The saved link can't go in the QR. ${savedLinkCheck.error} `
              : "No valid saved product link. "}
            This sticker uses the SKU only. You can still print it.
          </InlineAlert>
        )}

        {!item?.manual && (productLink?.ok || onUpdateProductUrl) && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            {productLink?.ok && (
              <a
                href={productLink.url}
                target="_blank"
                rel="noopener noreferrer"
                className="ui-link"
                data-testid="qr-open-test-link"
                style={{ fontSize: 12 }}
              >
                Open test link
              </a>
            )}
            {onUpdateProductUrl && !editingUrl && (
              <button
                type="button"
                className="ui-link"
                style={{ fontSize: 12 }}
                onClick={() => {
                  setUrlDraft(savedItemUrl);
                  setUrlError("");
                  setEditingUrl(true);
                }}
              >
                {savedItemUrl ? "Edit saved product URL" : "Set saved product URL"}
              </button>
            )}
          </div>
        )}

        {editingUrl && onUpdateProductUrl && (
          <div className="dsg-stack" data-testid="qr-saved-url-editor">
            <Input
              label="Saved product HTTPS URL"
              value={urlDraft}
              onChange={(v) => {
                setUrlDraft(v);
                setUrlError("");
              }}
              placeholder={`${settings?.qrBaseUrl || DEFAULT_QR_BASE_URL}/products/...`}
              error={urlError || null}
            />
            <div className="dsg-row">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const trimmed = urlDraft.trim();
                  if (trimmed) {
                    // Same rule the QR applies, so a link that would be dropped is refused here with the reason.
                    const check = validateSavedProductUrl(trimmed, {
                      baseUrl: settings?.qrBaseUrl || DEFAULT_QR_BASE_URL,
                    });
                    if (!check.ok) {
                      setUrlError(check.error || "Enter a valid HTTPS URL.");
                      return;
                    }
                    onUpdateProductUrl(item, check.url);
                  } else {
                    onUpdateProductUrl(item, "");
                  }
                  setEditingUrl(false);
                }}
              >
                Save URL
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setEditingUrl(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        <Select
          label="Error correction"
          name="qr-ec-level"
          value={cfg.errorCorrectionLevel}
          onChange={(errorCorrectionLevel) => patch({ errorCorrectionLevel })}
          options={EC_OPTIONS}
        />

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <Select
            label="QR size"
            name="qr-size-preset"
            value={cfg.sizePreset}
            onChange={(sizePreset) => patch({ sizePreset })}
            options={SIZE_OPTIONS}
          />
          <Select
            label="QR placement"
            name="qr-placement"
            value={cfg.placement}
            onChange={(placement) => patch({ placement })}
            options={PLACEMENT_OPTIONS}
            helperText={placementNote}
          />
        </div>

        <details className="dsg-disclosure">
          <summary>Visible label elements</summary>
          <div className="dsg-stack">
            <label className="ui-check">
              <input type="checkbox" checked={cfg.showQr} onChange={(e) => patch({ showQr: e.target.checked })} />
              <span>Show QR code</span>
            </label>
            <div>
              <label className="ui-check">
                <input
                  type="checkbox"
                  checked={cfg.showName}
                  onChange={(e) => patch({ showName: e.target.checked })}
                  aria-describedby={nameNote ? nameNoteId : undefined}
                />
                <span>Show equipment name</span>
              </label>
              {nameNote && (
                <p className="ui-help" id={nameNoteId} style={{ paddingLeft: 30 }}>
                  {nameNote}
                </p>
              )}
            </div>
            <label className="ui-check">
              <input type="checkbox" checked={cfg.showSku} onChange={(e) => patch({ showSku: e.target.checked })} />
              <span>Show SKU</span>
            </label>
            <label className="ui-check">
              <input
                type="checkbox"
                checked={cfg.showSerial}
                onChange={(e) => patch({ showSerial: e.target.checked })}
              />
              <span>Show serial number</span>
            </label>
            <label className="ui-check">
              <input type="checkbox" checked={cfg.showBrand} onChange={(e) => patch({ showBrand: e.target.checked })} />
              <span>Show company logo</span>
            </label>
            <label className="ui-check">
              <input
                type="checkbox"
                checked={cfg.showWebsite}
                onChange={(e) => patch({ showWebsite: e.target.checked })}
              />
              <span>Show website text</span>
            </label>
          </div>
        </details>

        <div
          style={{
            padding: "8px 10px",
            borderRadius: 6,
            background: "var(--surface-2, rgba(0,0,0,0.04))",
            border: "1px solid var(--border)",
            fontSize: 12,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
            <span style={{ fontWeight: 600 }}>Encoded QR payload</span>
            <button
              type="button"
              className="ui-link"
              onClick={handleCopyPayload}
              disabled={!payload}
              style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11 }}
            >
              <Copy size={12} aria-hidden="true" />
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <code
            data-testid="qr-encoded-payload"
            style={{
              display: "block",
              wordBreak: "break-all",
              fontSize: 11,
              color: "var(--text)",
            }}
          >
            {payload || "(none)"}
          </code>
        </div>

        <div className="dsg-row">
          <Button
            variant="secondary"
            size="sm"
            data-testid="qr-verify-decode"
            leftIcon={<CheckCircle2 size={14} />}
            onClick={handleVerifyDecode}
            disabled={!payload}
          >
            Verify QR decode
          </Button>
        </div>

        {productLink?.ok && (
          <div className="dsg-stack">
            <a
              className="ui-link"
              data-testid="qr-open-product-link"
              href={productLink.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open product link in browser
            </a>
            <small style={{ color: "var(--text-2)" }}>
              Open the page to check availability. QR decode verifies encoded text, not website availability.
            </small>
          </div>
        )}

        {verifyResult && (
          <InlineAlert tone={verifyResult.ok ? "ok" : "error"} data-testid="qr-verify-result">
            {verifyResult.message}
          </InlineAlert>
        )}

        {printability.issues.length > 0 && (
          <InlineAlert
            tone={printability.level === "error" ? "error" : "warn"}
            data-testid="qr-printability-alert"
            icon={ShieldAlert}
          >
            {printability.issues.join(" ")}
          </InlineAlert>
        )}
      </div>
    </section>
  );
}

export default QrSettingsPanel;

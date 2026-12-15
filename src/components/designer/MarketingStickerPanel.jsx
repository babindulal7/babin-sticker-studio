import React from "react";
import { validateCustomQrUrl } from "../../utils/qrIdentity.js";
import { Button, InlineAlert } from "../common/index.js";

const OFFICIAL_HOME_URL = "https://babinrentals.com";

export function MarketingStickerPanel({ marketing, onChange, onApplyToSticker, onApplyPublicQr }) {
  const value = marketing || { message: "", website: "", contact: "", campaign: "" };
  const websiteTrimmed = String(value.website || "").trim();
  const urlCheck = websiteTrimmed ? validateCustomQrUrl(websiteTrimmed) : { ok: true, url: "" };

  const patch = (updates) => onChange?.({ ...value, ...updates });

  return (
    <details className="dsg-disclosure" data-testid="marketing-sticker-panel">
      <summary>Marketing &amp; branding details</summary>
      <div className="dsg-stack">
        <p className="ui-help">
          Public branding stickers keep marketing QR destinations separate from internal equipment and warehouse codes.
          No automatic tracking or publication.
        </p>
        <label className="dsg-stack">
          <span>Marketing message</span>
          <input
            className="ui-input"
            maxLength={80}
            value={value.message || ""}
            placeholder="BOOK GEAR AT BABINRENTALS.COM"
            onChange={(e) => patch({ message: e.target.value })}
          />
        </label>
        <label className="dsg-stack">
          <span>Verified public website (HTTPS)</span>
          <input
            className="ui-input"
            maxLength={200}
            value={value.website || ""}
            placeholder={OFFICIAL_HOME_URL}
            onChange={(e) => patch({ website: e.target.value })}
          />
        </label>
        {websiteTrimmed && !urlCheck.ok && (
          <InlineAlert tone="error">{urlCheck.error || "Enter a valid HTTPS URL."}</InlineAlert>
        )}
        <label className="dsg-stack">
          <span>Contact line (optional)</span>
          <input
            className="ui-input"
            maxLength={60}
            value={value.contact || ""}
            placeholder="Email or phone entered by you"
            onChange={(e) => patch({ contact: e.target.value })}
          />
        </label>
        <label className="dsg-stack">
          <span>Campaign label (optional)</span>
          <input
            className="ui-input"
            maxLength={40}
            value={value.campaign || ""}
            placeholder="WINTER-PROMO"
            onChange={(e) => patch({ campaign: e.target.value })}
          />
        </label>
        <div className="dsg-row" style={{ flexWrap: "wrap", gap: 6 }}>
          <Button variant="secondary" size="sm" onClick={() => patch({ website: OFFICIAL_HOME_URL })}>
            Use {OFFICIAL_HOME_URL}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!value.message && !value.contact && !value.website}
            onClick={() => onApplyToSticker?.(value)}
          >
            Apply text to sticker
          </Button>
          {websiteTrimmed && urlCheck.ok && onApplyPublicQr && (
            <Button variant="secondary" size="sm" onClick={() => onApplyPublicQr(urlCheck.url)}>
              Set verified QR link
            </Button>
          )}
        </div>
      </div>
    </details>
  );
}

import React from "react";
import QRCode from "qrcode";
import { STICKER_LOGO } from "../../config/stickerLogo.js";
import { STICKER_FONT_FAMILY } from "../../config/fonts.js";
import { boundDraftText, DRAFT_SIZE, validateLayoutDraft } from "../../utils/layoutDraft.js";
import { QrCodeSvg } from "../sticker/QrCodeSvg.jsx";

/** Artwork proof for the existing constrained 70 x 30 mm layout. Not a production template yet. */
export function LayoutArtwork({ elements, item, scale = 3.78 }) {
  if (!item?.sku || !validateLayoutDraft(elements) || !Number.isFinite(scale) || scale <= 0) return null;
  const sku = String(item.sku).trim();
  const code = elements.find((element) => element.id === "code");
  const codeSide = Math.min(code.w, code.h);
  let moduleMm = 0;
  try {
    moduleMm = codeSide / (QRCode.create(sku, { errorCorrectionLevel: "M" }).modules.size + 8);
  } catch {
    // Never claim an unencodable payload is printable.
  }
  return (
    <div className="prod-stack">
      <div
        data-testid="layout-artwork-proof"
        aria-label="70 by 30 millimeter artwork proof"
        style={{
          position: "relative",
          width: DRAFT_SIZE.w * scale,
          height: DRAFT_SIZE.h * scale,
          background: "#fff",
          color: "#000",
          outline: "1px solid #aaa",
          fontFamily: STICKER_FONT_FAMILY,
        }}
      >
        {elements.map((element) => (
          <div
            key={element.id}
            data-layout-layer={element.id}
            style={{
              position: "absolute",
              left: element.x * scale,
              top: element.y * scale,
              width: element.w * scale,
              height: element.h * scale,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {element.id === "logo" ? (
              <img
                src={STICKER_LOGO}
                alt="Babin Rentals"
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            ) : element.id === "code" ? (
              moduleMm > 0 && (
                <QrCodeSvg
                  value={sku}
                  size={codeSide * scale}
                  margin={4}
                  bgColor="#FFFFFF"
                  errorCorrectionLevel="M"
                />
              )
            ) : (
              <span
                style={{
                  width: "100%",
                  fontSize: (element.fontMm ?? 2.5) * scale,
                  lineHeight: 1,
                  textAlign: element.align ?? "center",
                  overflowWrap: "anywhere",
                }}
              >
                {boundDraftText(element, item)}
              </span>
            )}
          </div>
        ))}
      </div>
      <p className="prod-note">
        SKU-only QR artwork proof. Check text fit and physical scan quality; this layout cannot be queued yet.
      </p>
      {moduleMm < 0.3 && (
        <p className="prod-note" role="status">
          QR may be too dense. Use a larger code area or shorter approved payload.
        </p>
      )}
    </div>
  );
}

import React, { useState } from "react";
import { STICKER_LOGO } from "../../config/stickerLogo.js";
import { STICKER_FONT_FAMILY, SKU_FEATURES } from "../../config/fonts.js";
import { ARTWORK_TEMPLATE, artworkPlan } from "../../utils/layoutArtwork.js";
import { QrCodeSvg } from "../sticker/QrCodeSvg.jsx";

/** Shared physical-scale artwork. The proof wrapper adds notes outside the label. */
export function LayoutArtwork({
  elements,
  item,
  scale = 3.78,
  settings = null,
  artworkOnly = false,
  theme = "light",
  templateId = ARTWORK_TEMPLATE,
}) {
  // A saved logo that will not load is replaced by the built-in logo, as on the printed sticker. The file that
  // failed is remembered, so a different saved logo is tried.
  const [failedLogo, setFailedLogo] = useState(null);
  const customLogo = settings?.customLogo && settings.customLogo !== failedLogo ? settings.customLogo : null;
  if (!item?.sku || !Number.isFinite(scale) || scale <= 0) return null;
  let plan;
  try {
    plan = artworkPlan(elements, item, settings, templateId);
  } catch {
    return null;
  }
  const { layers, w, h, payload, side, moduleMm, text } = plan;
  const background = theme === "dark" ? "#000" : theme === "warning" ? "#F5C542" : "#fff";
  // The logo follows the printed sticker: a saved logo is not blended, and the built-in logo is multiplied on the
  // warning background.
  const logoBlend = customLogo ? "normal" : theme === "warning" ? "multiply" : undefined;
  const artwork = (
    <div
      data-testid="layout-artwork-proof"
      aria-label={`${w} by ${h} millimeter editable label`}
      style={{
        position: "relative",
        width: w * scale,
        height: h * scale,
        flexShrink: 0,
        background,
        color: theme === "dark" ? "#fff" : "#000",
        fontFamily: STICKER_FONT_FAMILY,
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
        // Layers outside the label are clipped, so what the proof shows is what prints.
        overflow: "hidden",
      }}
    >
      {layers.map((element) => (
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
            // On the warning background the QR's white square would show as a box; multiply lets it take the background.
            mixBlendMode: element.id === "logo" ? logoBlend : theme === "warning" ? "multiply" : undefined,
          }}
        >
          {element.id === "logo" ? (
            <img
              src={customLogo || STICKER_LOGO}
              alt="Babin Rentals"
              onError={customLogo ? () => setFailedLogo(customLogo) : undefined}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "contain",
                // A saved logo is shown as it was saved; the built-in logo is inverted on the dark background.
                filter: customLogo ? "none" : theme === "dark" ? "invert(1)" : "none",
              }}
            />
          ) : element.id === "code" ? (
            moduleMm > 0 && (
              <QrCodeSvg value={payload} size={side * scale} margin={4} bgColor="#FFFFFF" errorCorrectionLevel="M" />
            )
          ) : (
            <span
              style={{
                width: "100%",
                fontSize: text[element.id].size * scale,
                fontWeight: element.id === "sku" ? 800 : 700,
                fontFeatureSettings: SKU_FEATURES,
                lineHeight: 1.12,
                textAlign: element.align ?? "center",
                whiteSpace: "pre",
              }}
            >
              {text[element.id].text}
            </span>
          )}
        </div>
      ))}
    </div>
  );
  if (artworkOnly) return artwork;
  return (
    <div className="prod-stack">
      {artwork}
      <p className="prod-note">Editable artwork proof. Check text fit and physical scan quality before printing.</p>
      {moduleMm < 0.3 && (
        <p className="prod-note" role="status">
          QR may be too dense. Use a larger code area or shorter approved payload.
        </p>
      )}
      {Object.values(text).some((layer) => !layer.fits) && (
        <p className="prod-note" role="status">
          Text may overflow its layer. Increase the layer size or reduce the selected font size.
        </p>
      )}
    </div>
  );
}

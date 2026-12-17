import React, { useState } from "react";
import {
  layoutTemplate,
  resolveLayoutTemplateId,
  getEquipmentType,
  parseContents,
  contentsCount,
  labelQrContent,
  labelName,
  fitLabelName,
  codeQuietZoneMm,
  qrOuterMm,
  labelPadMm,
  QR_FRAME_MM,
  isRoundTemplate,
  roundCodeMm,
} from "../../config/tokens.js";
import { STICKER_FONT_FAMILY, SKU_FEATURES, emWidth } from "../../config/fonts.js";
import { STICKER_LOGO } from "../../config/stickerLogo.js";
import { QrCodeSvg } from "./QrCodeSvg.jsx";
import { BarcodeSvg } from "./BarcodeSvg.jsx";
import {
  labelCodeType,
  labelQrGeometry,
  SIDE_LOGO_TEMPLATE_IDS,
  sideLogoQrGeometry,
} from "../../utils/codeGeometry.js";
import { normalizeQrDesignConfig, resolveQrPayload } from "../../utils/qrIdentity.js";
import { TypeBadge } from "./TypeBadge.jsx";
import { dataUrlImageAspect } from "../../utils/imageAspect.js";
import { LayoutArtwork } from "../production/LayoutArtwork.jsx";
import { artworkTemplateSupported } from "../../utils/layoutArtwork.js";

export const STICKER_THEMES = {
  light: { bg: "#FFFFFF", fg: "#000000", border: "#BBBBBB", logoFilter: "none" },
  dark: { bg: "#000000", fg: "#FFFFFF", border: "#3A3A3A", logoFilter: "invert(1)" },
  warning: { bg: "#F5C542", fg: "#000000", border: "#000000", logoFilter: "none" },
};

export function StickerRender({
  templateId,
  item,
  scale = 3.78,
  showDielines = false,
  showCutMarks = false,
  theme = "light",
  codeType = "qr",
  logoPlacement = "auto",
  fontScale = "auto",
  showPhone = null,
  showCategoryBadge = null,
  settings = null,
  qrConfig = null,
  editableArtwork = null,
  paperSize = null,
  rollDpi = null,
  outline = true,
}) {
  const [customLogoFailed, setCustomLogoFailed] = useState(false);
  const id = resolveLayoutTemplateId(templateId);
  const t = layoutTemplate(id);
  if (!t) return null;
  if (editableArtwork && artworkTemplateSupported(id)) {
    return (
      <LayoutArtwork
        elements={editableArtwork}
        templateId={id}
        item={item}
        scale={scale}
        settings={settings}
        theme={theme}
        artworkOnly
      />
    );
  }

  const px = (mm) => mm * scale;
  const colors = STICKER_THEMES[theme] || STICKER_THEMES.light;
  // Photo-style blending: removes the logo's white box on yellow stickers
  const logoBlend = theme === "warning" ? "multiply" : theme === "dark" ? "screen" : "normal";

  const qrCfg = qrConfig ? normalizeQrDesignConfig(qrConfig) : null;
  const showQrToggle = qrCfg ? qrCfg.showQr : true;
  const showNameToggle = qrCfg ? qrCfg.showName : true;
  const showSkuToggle = qrCfg ? qrCfg.showSku : true;
  const showSerialToggle = qrCfg ? qrCfg.showSerial : true;
  const showBrandToggle = qrCfg ? qrCfg.showBrand : true;
  const showWebsiteToggle = qrCfg ? qrCfg.showWebsite : true;
  const qrEcLevel = qrCfg?.errorCorrectionLevel || "M";
  const qrSizeMult = qrCfg?.sizePreset === "compact" ? 0.86 : qrCfg?.sizePreset === "large" ? 1.12 : 1;
  const qrOnLeft = qrCfg?.placement === "left";

  const sku = item?.sku || "SKU-XXXX";
  const serial = String(item?.serial_number ?? "").trim();
  const cableLength = String(item?.cableLength ?? "").trim();
  const rawWebsite = (settings?.website || "babinrentals.com").replace(/^https?:\/\//, "");
  const website = showWebsiteToggle ? rawWebsite : "";
  const qrValue = qrCfg
    ? resolveQrPayload({ item, templateId: id, settings, qrConfig: qrCfg })
    : item?.sku
      ? labelQrContent(item, id, { website: settings?.website })
      : sku;
  // Blank squares drawn around the QR inside its box, so its quiet zone is wide enough to scan.
  const qrMargin = (hasContents = false, outerMm = null) =>
    labelQrGeometry(id, qrValue, { theme, hasContents, errorCorrectionLevel: qrEcLevel, legacy: true, outerMm })
      ?.marginModules ?? 0;
  const phone = (showPhone ?? settings?.showPhone ?? true) ? settings?.phone || "9712052571" : "";
  const brand = settings?.brand || "Babin Rentals";
  const property = settings?.propertyText || `PROPERTY OF ${brand.toUpperCase()}`;
  // A manual label shows the word typed for its corner (RACK, CASE), with no gear icon, or nothing.
  const manual = item?.manual === true;
  const typeKey = getEquipmentType(item?.category, item?.name);
  const showBadge = showCategoryBadge ?? settings?.showCategoryBadge ?? true;
  const category = !showBadge
    ? ""
    : manual
      ? String(item?.badge ?? "")
          .trim()
          .toUpperCase()
      : typeKey.toUpperCase();
  const placement = !showBrandToggle
    ? "hidden"
    : logoPlacement !== "auto"
      ? logoPlacement
      : settings?.logoPlacement || "left";
  const sizeSetting = fontScale !== "auto" ? fontScale : settings?.fontScale || "standard";
  const mult = sizeSetting === "large" ? 1.1 : sizeSetting === "compact" ? 0.9 : 1;
  // A barcode too thin to scan on this label prints as a QR code instead (labelCodeType). The QR toggle
  // then turns that QR off, as it does for any other QR.
  const resolvedCode = labelCodeType({
    templateId: id,
    requested: codeType,
    settings,
    sku,
    hasContents: t.h >= 45 && parseContents(item?.contents).length > 0,
    logoHidden: placement === "hidden",
  });
  const code = resolvedCode === "qr" && !showQrToggle ? "none" : resolvedCode;
  // Every code sits on white. On black or yellow it gets a white panel with a quiet zone.
  const qz = codeQuietZoneMm(theme, t.h);
  const codeBox = {
    boxBg: "#FFFFFF",
    boxPadding: qz ? px(qz) : 0,
    borderRadius: qz ? px(0.6) : 0,
  };
  // A barcode needs its quiet zone at the two ends only; top and bottom stay thin so the label keeps its height.
  const barBox = { ...codeBox, boxPadding: qz ? `${px(0.3)}px ${px(qz)}px` : 1 };
  // White and yellow stickers frame the QR in a thin black line, like the logo's. The frame sits inside the
  // code's space, so the code gets a little smaller; its white gap is the quiet zone the yellow stickers already use.
  // The 32x10 micro label keeps its plain code, since a frame would leave it too small to scan.
  const qrBox =
    theme !== "dark" && id !== "t1"
      ? {
          boxBg: "#FFFFFF",
          boxPadding: px(codeQuietZoneMm("warning", t.h)),
          borderRadius: px(0.6),
          boxBorder: `${px(QR_FRAME_MM)}px solid ${colors.fg}`,
        }
      : codeBox;

  const text = (mm, extra = {}) => ({
    fontSize: px(mm),
    lineHeight: 1.12,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    flexShrink: 0,
    ...extra,
  });

  // The narrow 15 mm tall labels set their small lines at 2.1 mm, or smaller when a wrapped SKU takes an extra line.
  const smallMm = (widthMm) => (sku.includes("-") && (widthMm - 0.7) / emWidth(sku) < 2.2 ? 1.8 : 2.1);

  // Largest SKU size that still shows every character (measured from the font).
  // A long SKU in a narrow space breaks at a hyphen instead of shrinking away.
  const skuLine = (widthMm, maxMm, singleLine = false) => {
    let lines = [sku];
    const fit = () => Math.min(maxMm * mult, (widthMm - 0.7) / Math.max(...lines.map(emWidth)));
    const parts = sku.split("-");
    if (!singleLine && fit() < 2.2 && parts.length > 1) {
      const splits = parts
        .slice(1)
        .map((_, i) => [parts.slice(0, i + 1).join("-") + "-", parts.slice(i + 1).join("-")]);
      lines = splits.sort((x, y) => Math.max(x[0].length, x[1].length) - Math.max(y[0].length, y[1].length))[0];
    }
    const size = lines.length > 1 ? Math.min(fit(), 2.4) : fit();
    return (
      <div
        // The size is fitted to the width above, so the line needs no overflow box. Hiding overflow here cut the
        // glyph box, which is taller than the tight 1.05 line height, and the responsive audit reported it as clipped.
        style={text(size, {
          fontFeatureSettings: SKU_FEATURES,
          fontWeight: 800,
          whiteSpace: "pre",
          lineHeight: 1.05,
          textOverflow: "clip",
          overflow: "visible",
        })}
      >
        {lines.join("\n")}
      </div>
    );
  };

  // A thin frame round the logo, in the sticker's ink. The frame sits inside the logo's slot. The gap
  // between frame and logo grows with the logo (about a tenth of its height) so a large logo still
  // has room to breathe, and the corners round off in step.
  const LOGO_FRAME_MM = 0.3;
  const logoRoom = (heightMm) => Math.min(2.2, Math.max(0.5, heightMm * 0.1));
  const logoInsetFor = (heightMm) => (LOGO_FRAME_MM + logoRoom(heightMm)) * 2;
  const logo = (heightMm, maxWidthMm) => {
    if (placement === "hidden") return null;
    const custom = settings?.customLogo && !customLogoFailed ? settings.customLogo : null;
    const logoRoomMm = logoRoom(heightMm);
    const inset = logoInsetFor(heightMm);
    return (
      <div
        style={{
          display: "inline-flex",
          alignSelf: "center",
          flexShrink: 0,
          boxSizing: "border-box",
          padding: px(logoRoomMm),
          border: `${px(LOGO_FRAME_MM)}px solid ${colors.fg}`,
          borderRadius: px(Math.min(2.2, 0.5 + logoRoomMm * 0.7)),
        }}
      >
        <img
          src={custom || STICKER_LOGO}
          alt={brand}
          onError={custom ? () => setCustomLogoFailed(true) : undefined}
          style={{
            height: px(heightMm - inset),
            maxWidth: px(maxWidthMm - inset),
            width: "auto",
            objectFit: "contain",
            flexShrink: 0,
            filter: custom ? "none" : colors.logoFilter,
            mixBlendMode: custom ? "normal" : logoBlend,
          }}
        />
      </div>
    );
  };

  const column = (children) => (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: px(t.h <= 15 ? 0.3 : Math.min(1.5, t.h * 0.028)),
      }}
    >
      {children}
    </div>
  );

  const frame = (children, padMm) => (
    <div
      style={{
        width: px(t.w),
        height: px(t.h),
        position: "relative",
        overflow: "hidden",
        boxSizing: "border-box",
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        gap: px(1.2),
        padding: px(padMm),
        background: colors.bg,
        color: colors.fg,
        // The thin outline shows the label's edge on screen; a sheet going to the cutter
        // leaves it off, since the blade cuts the edge.
        border: outline ? `1px solid ${colors.border}` : "none",
        borderRadius: isRoundTemplate(t)
          ? "50%"
          : t.custom
            ? px(t.radius)
            : id === "tc"
              ? 0
              : px(Math.min(2, t.h * 0.12)),
        fontFamily: STICKER_FONT_FAMILY,
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      {showCutMarks && (
        <div
          style={{
            position: "absolute",
            inset: -1,
            borderRadius: isRoundTemplate(t) ? "50%" : undefined,
            border: "1px dashed rgba(128,128,128,0.5)",
            pointerEvents: "none",
          }}
        />
      )}
      {showDielines && (
        <>
          <div
            style={{
              position: "absolute",
              inset: px(-t.bleed),
              borderRadius: isRoundTemplate(t) ? "50%" : undefined,
              border: "1.5px dashed #E8A13A",
              pointerEvents: "none",
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: px(t.safe),
              borderRadius: isRoundTemplate(t) ? "50%" : undefined,
              border: "1px dashed #39B6D8",
              pointerEvents: "none",
            }}
          />
        </>
      )}
      {children}
    </div>
  );

  // Text sized to fill a width, no larger than maxMm.
  const fitMm = (str, widthMm, maxMm) => Math.min(maxMm, (widthMm - 0.6) / Math.max(emWidth(str), 1));

  // Compact, unframed version of the real logo. Preserve its aspect ratio and never substitute text for the mark.
  const compactLogo = (widthMm, heightMm, extra = {}) => (
    <div
      data-label-layer="logo"
      style={{
        width: px(widthMm),
        height: px(heightMm),
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        flexShrink: 0,
        ...extra,
      }}
    >
      <img
        src={settings?.customLogo && !customLogoFailed ? settings.customLogo : STICKER_LOGO}
        alt={brand}
        onError={settings?.customLogo && !customLogoFailed ? () => setCustomLogoFailed(true) : undefined}
        style={{
          display: "block",
          maxWidth: "100%",
          maxHeight: "100%",
          objectFit: "contain",
          filter: settings?.customLogo && !customLogoFailed ? "none" : colors.logoFilter,
          mixBlendMode: settings?.customLogo && !customLogoFailed ? "normal" : logoBlend,
        }}
      />
    </div>
  );

  const nameLine = (widthMm, sizeMm, lines = 1) => {
    const fitted = fitLabelName(item, sizeMm, widthMm, lines);
    return (
      <div
        data-label-layer="name"
        style={{
          ...text(fitted.sizeMm, { fontWeight: 700, whiteSpace: "normal" }),
          display: "-webkit-box",
          WebkitBoxOrient: "vertical",
          WebkitLineClamp: fitted.lines,
        }}
      >
        {fitted.text}
      </div>
    );
  };

  // Curved templates: positions are chosen to keep the QR inside the ellipse.
  // Square and round put the name/SKU beneath the logo and code; oval uses a horizontal arrangement.
  if (isRoundTemplate(t) || (id === "tsq" && code !== "barcode")) {
    const circle = t.shape === "circle";
    const oval = t.shape === "oval";
    const side = oval || circle ? roundCodeMm(t) : qrOuterMm(id);
    const hasCode = code === "qr";
    const codeLeft = circle ? t.w * 0.3 : oval ? t.w * 0.62 : t.w - side - 3;
    const codeTop = circle ? t.h * 0.17 : oval ? (t.h - side) / 2 : 3;
    const logoLeft = circle ? t.w * 0.12 : oval ? t.w * 0.085 : 3;
    const logoW = circle ? t.w * 0.17 : oval ? t.w * 0.2 : t.w * 0.33;
    const logoH = circle ? t.h * 0.2 : oval ? t.h * 0.42 : side;
    const textLeft = oval ? logoLeft + logoW + 0.6 : circle ? t.w * 0.24 : 3;
    const textRight = oval ? (hasCode ? codeLeft - 0.6 : t.w * 0.9) : circle ? t.w * 0.76 : t.w - 3;
    const textWidth = textRight - textLeft;
    const bodyTop = oval ? t.h * 0.24 : circle ? t.h * 0.735 : codeTop + side + 0.8;
    const bodyHeight = oval ? t.h * 0.52 : circle ? t.h * 0.17 : t.h - bodyTop - 3;
    return frame(
      <>
        {compactLogo(logoW, logoH, {
          position: "absolute",
          left: px(logoLeft),
          top: px(circle ? t.h * 0.37 : oval ? (t.h - logoH) / 2 : codeTop),
        })}
        {hasCode && (
          <div data-label-layer="qr" style={{ position: "absolute", left: px(codeLeft), top: px(codeTop) }}>
            <QrCodeSvg
              value={qrValue}
              size={px(side)}
              margin={qrMargin()}
              errorCorrectionLevel={qrEcLevel}
              {...qrBox}
            />
          </div>
        )}
        <div
          style={{
            position: "absolute",
            left: px(textLeft),
            top: px(bodyTop),
            width: px(textWidth),
            height: px(bodyHeight),
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            textAlign: oval ? "left" : "center",
            gap: px(circle ? 0.15 : 0.35),
          }}
        >
          {nameLine(textWidth, circle ? 1.45 : oval ? 2 : 2.6, oval ? 2 : 1)}
          <div data-label-layer="sku">{skuLine(textWidth, circle ? 1.65 : oval ? 2.6 : 3.2, circle)}</div>
          {id === "tsq" && phone && <div style={text(fitMm(phone, textWidth, 2), { fontWeight: 800 })}>{phone}</div>}
        </div>
      </>,
      0
    );
  }

  // Hidden property tag 32x10: a second label out of sight, so ownership can be proved if the
  // main label is peeled off. Compact logo, SKU and phone; no code.
  if (id === "tp") {
    const pad = 0.9;
    const logoW = 6;
    const width = t.w - pad * 2 - logoW - 1.2;
    return frame(
      <>
        {compactLogo(logoW, 5)}
        {column(
          <>
            <div style={text(fitMm(property, width, 1.7), { fontWeight: 800 })}>{property}</div>
            {skuLine(width, 2.4)}
            <div style={text(fitMm(phone || website, width, 1.7), { fontWeight: 800 })}>{phone || website}</div>
          </>
        )}
      </>,
      pad
    );
  }

  // Prep check tag 51x25: hung on gear that passed prep, signed and dated by hand.
  if (id === "tq") {
    const pad = 2;
    const logoW = 10;
    const width = t.w - pad * 2 - logoW - 1.2;
    const writeLine = (label) => (
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          gap: px(1),
          height: px(3.4),
          flexShrink: 0,
        }}
      >
        <div style={text(2, { fontWeight: 800 })}>{label}</div>
        <div style={{ flex: 1, height: px(2.8), borderBottom: `${px(0.25)}px solid ${colors.fg}` }} />
      </div>
    );
    return frame(
      <>
        {compactLogo(logoW, 8)}
        {column(
          <>
            <div style={text(fitMm("PREP CHECKED", width, 3.2), { fontWeight: 800 })}>PREP CHECKED</div>
            {skuLine(width, 2.8)}
            {writeLine("BY")}
            {writeLine("DATE")}
          </>
        )}
      </>,
      pad
    );
  }

  // Micro 32x10: compact logo and full SKU take priority over optional contact text.
  if (id === "t1") {
    const pad = 0.9;
    const codeMm = code === "qr" ? qrOuterMm(id) : 0;
    const logoW = codeMm ? 4.8 : 6;
    const width = t.w - pad * 2 - logoW - 1.2 - (codeMm ? codeMm + 1.2 : 0);
    return frame(
      <>
        {compactLogo(logoW, 5)}
        <div style={{ width: px(width), minWidth: 0, display: "flex", flexDirection: "column", gap: px(0.25) }}>
          {nameLine(width, 1.45, 2)}
          <div data-label-layer="sku">{skuLine(width, 2.05)}</div>
        </div>
        {codeMm > 0 && (
          <QrCodeSvg
            value={qrValue}
            size={px(codeMm)}
            margin={qrMargin()}
            errorCorrectionLevel={qrEcLevel}
            {...qrBox}
          />
        )}
      </>,
      pad
    );
  }

  // Cable flag: the two ends fold back to back around the cable
  if (id === "tc") {
    const panel = (t.w - 14 - 3) / 2;
    const half = (children) => (
      <div
        style={{
          width: px(panel),
          height: "100%",
          display: "flex",
          alignItems: "center",
          gap: px(1.2),
          overflow: "hidden",
        }}
      >
        {children}
      </div>
    );
    const cableColumn = (children) => (
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: px(0.3) }}>{children}</div>
    );
    const logoW = 9;
    const textW = panel - logoW - 1.2;
    return frame(
      <>
        {half(
          <>
            {compactLogo(logoW, 8)}
            {cableColumn(
              <>
                {nameLine(textW, 1.9)}
                {skuLine(textW, 2.6, true)}
                {cableLength && (
                  <div style={text(fitMm(cableLength, textW, 2.1), { fontWeight: 800 })}>{cableLength}</div>
                )}
                {!cableLength && <div style={text(fitMm(phone, textW, 1.7), { fontWeight: 800 })}>{phone}</div>}
              </>
            )}
          </>
        )}
        <div
          style={{
            width: px(14 - 2.4),
            height: "100%",
            borderLeft: `1px dashed ${colors.border}`,
            borderRight: `1px dashed ${colors.border}`,
          }}
        />
        {half(
          code === "qr" ? (
            <>
              <QrCodeSvg
                value={qrValue}
                size={px(qrOuterMm(id))}
                margin={qrMargin()}
                errorCorrectionLevel={qrEcLevel}
                {...qrBox}
              />
              {cableColumn(
                <>
                  {skuLine(panel - qrOuterMm(id) - 1.2, 2.6, true)}
                  <div style={text(2.1, { fontWeight: 800 })}>{phone}</div>
                  <div style={text(2.1, { fontWeight: 800 })}>{website}</div>
                </>
              )}
            </>
          ) : (
            cableColumn(
              <>
                {skuLine(panel, 3.2, true)}
                {code === "barcode" && <BarcodeSvg value={sku} height={px(4)} width={1} {...barBox} />}
                <div style={text(2.1, { fontWeight: 800 })}>
                  {[brand.toUpperCase(), phone].filter(Boolean).join(" ")}
                </div>
                {code !== "barcode" && <div style={text(2.1, { fontWeight: 800 })}>{website}</div>}
              </>
            )
          )
        )}
      </>,
      1.5
    );
  }

  // Approved standard equipment layout: centered left logo, name/SKU center, code on the right.
  // Preserve the previous special-purpose and barcode layouts until they have their own acceptance.
  if (SIDE_LOGO_TEMPLATE_IDS.includes(id) && code !== "barcode" && (!qrCfg || qrCfg.sizePreset === "auto")) {
    const pad = labelPadMm(t);
    const gap = 1.2;
    const availableW = t.w - 2 * pad;
    const availableH = t.h - 2 * pad;
    const geometry =
      code === "qr"
        ? sideLogoQrGeometry(id, qrValue, {
            theme,
            errorCorrectionLevel: qrEcLevel,
            paperSize: paperSize || settings?.paperSize || "A4",
            rollDpi: rollDpi ?? settings?.rollDpi ?? 203,
          })
        : null;
    const qrW = geometry?.outerMm || 0;
    const textRoom = availableW - (qrW ? qrW + gap : 0);
    // Give the logo roughly a quarter of the label, but protect room for the name and SKU.
    const logoW = Math.min(t.w * 0.25, textRoom * 0.38);
    const logoH = Math.min(availableH, logoW / (600 / 393) + 1);
    const textW = textRoom - logoW - gap;
    const fitted = fitLabelName(item, Math.min(3.4, t.h * 0.105) * mult, textW, 2);
    const footer = manual && category ? category : website || phone;
    const footerSize = fitMm(footer, textW, Math.max(1.5, t.h * 0.063));
    const serialSize = fitMm(`S/N ${serial}`, textW, 1.8);
    const showFooter = footer && footerSize >= 1.1;
    return frame(
      <>
        <div
          data-label-layer="logo"
          style={{ alignSelf: "center", flexShrink: 0, width: px(logoW), display: "flex", justifyContent: "center" }}
        >
          <img
            src={settings?.customLogo && !customLogoFailed ? settings.customLogo : STICKER_LOGO}
            alt={brand}
            onError={settings?.customLogo && !customLogoFailed ? () => setCustomLogoFailed(true) : undefined}
            style={{
              display: "block",
              maxWidth: "100%",
              maxHeight: px(logoH),
              objectFit: "contain",
              filter: settings?.customLogo && !customLogoFailed ? "none" : colors.logoFilter,
              mixBlendMode: settings?.customLogo && !customLogoFailed ? "normal" : logoBlend,
            }}
          />
        </div>
        <div
          style={{
            width: px(textW),
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: px(0.65),
          }}
        >
          <div
            data-label-layer="name"
            style={{
              ...text(fitted.sizeMm, { fontWeight: 700, whiteSpace: "normal" }),
              display: "-webkit-box",
              WebkitBoxOrient: "vertical",
              WebkitLineClamp: fitted.lines,
            }}
          >
            {fitted.text}
          </div>
          <div data-label-layer="sku">{skuLine(textW, Math.min(3.6, t.h * 0.14))}</div>
          {showSerialToggle && serial && serialSize >= 1.2 && (
            <div style={text(serialSize, { fontWeight: 700 })}>{`S/N ${serial}`}</div>
          )}
          {showFooter && <div style={text(footerSize, { fontWeight: 700 })}>{footer}</div>}
        </div>
        {geometry && (
          <div data-label-layer="qr" style={{ flexShrink: 0 }}>
            <QrCodeSvg
              value={qrValue}
              size={px(geometry.outerMm)}
              margin={geometry.marginModules}
              errorCorrectionLevel={qrEcLevel}
              {...qrBox}
            />
          </div>
        )}
      </>,
      pad
    );
  }

  // Compact rectangle: prioritise readable identity over the optional contact footer.
  if ((id === "t1l" || id === "t2") && code !== "barcode") {
    const pad = labelPadMm(t);
    const qrW = code === "qr" ? qrOuterMm(id) : 0;
    const logoW = Math.min(t.w * 0.21, 9);
    const width = t.w - 2 * pad - logoW - 1.2 - (qrW ? qrW + 1.2 : 0);
    const footerMm = fitMm(phone, width, 1.65);
    return frame(
      <>
        {compactLogo(logoW, t.h * 0.58)}
        <div style={{ width: px(width), minWidth: 0, display: "flex", flexDirection: "column", gap: px(0.3) }}>
          {nameLine(width, 1.75, 2)}
          <div data-label-layer="sku">{skuLine(width, 2.6)}</div>
          {phone && id !== "t2" && footerMm >= 1.3 && <div style={text(footerMm, { fontWeight: 700 })}>{phone}</div>}
        </div>
        {qrW > 0 && (
          <QrCodeSvg value={qrValue} size={px(qrW)} margin={qrMargin()} errorCorrectionLevel={qrEcLevel} {...qrBox} />
        )}
      </>,
      pad
    );
  }

  // Flight Case labels (100 x 45) list the contents instead of the property line
  // A case label with a contents list gives the footer to the contents, not to the case's own serial.
  const listsContents = t.h >= 45 && parseContents(item?.contents).length > 0;
  const showSerial = showSerialToggle && Boolean(serial) && t.h >= 29 && !listsContents;
  const showIfFound = t.h >= 45 && settings?.showIfFound !== false;
  // Contents share the footer with the "If found" line; the footer keeps its four lines.
  const contentsMax = Math.max(2, 3 - (showIfFound ? 1 : 0));
  const contentLines = t.h >= 45 ? parseContents(item?.contents, contentsMax) : [];
  const hasContents = contentLines.length > 0;
  // A case label says how many things belong inside, so a return can be checked complete.
  const itemCount = hasContents ? contentsCount(item?.contents) : 0;
  const categoryText = itemCount ? `${itemCount} ${itemCount === 1 ? "ITEM" : "ITEMS"}` : category;
  // Flight Case barcodes go in the top row beside the logo, so the text column keeps room for contents
  const topBarcode = code === "barcode" && t.h >= 45;
  const pad = labelPadMm(t, hasContents);
  const inner = t.h - pad * 2;
  const baseQrMm = code === "qr" ? qrOuterMm(id, { hasContents }) : 0;
  // Keep QR square and within label height while honouring sizePreset
  const qrMm = baseQrMm > 0 ? Math.min(inner, baseQrMm * qrSizeMult) : 0;
  // With no code the right side is free, so on labels 25 mm and taller the logo becomes a tall block
  // on the left and the text sits beside it. It takes at most 40% of the width so the SKU
  // stays large. Smaller labels keep the logo on top, so the SKU stays on one line.
  const LOGO_ASPECT = 600 / 393;
  const caseSideLogo = id === "t4" && code === "qr";
  const sideLogo = (code === "none" && placement !== "hidden" && t.h >= 25) || caseSideLogo;
  const sideLogoMaxW = (t.w - pad * 2) * (caseSideLogo ? 0.21 : 0.4);
  const sideWidthFor = (h) => (h - logoInsetFor(h)) * LOGO_ASPECT + logoInsetFor(h);
  let sideLogoH = sideLogo ? inner : 0;
  while (sideLogoH > 0 && sideWidthFor(sideLogoH) > sideLogoMaxW) sideLogoH -= 0.1;
  const sideLogoW = sideLogo ? sideWidthFor(sideLogoH) : 0;
  const textW = t.w - pad * 2 - (qrMm ? qrMm + 1.2 : 0) - (sideLogo ? sideLogoW + 1.2 : 0);
  const badgeMm = t.h >= 45 ? 5 : Math.min(t.h * 0.22, 4.4);
  // A serial number takes a footer line, so below Flight Case size the name keeps to one line.
  const nameLines = t.h >= 25 && code !== "barcode" && !(showSerial && (t.h < 45 || hasContents)) ? 2 : 1;
  // A 19 mm label has no height for the name as well as a barcode; the SKU and barcode identify the item.
  const showName = showNameToggle && !(code === "barcode" && t.h <= 19);
  const baseFootMm = Math.max(2.1, t.h * 0.072);
  const baseNameMm = Math.max(2.2, t.h * 0.098) * mult;
  const logoMm = t.h * (code === "barcode" ? 0.21 : hasContents ? 0.21 : t.h >= 45 ? 0.27 : 0.32);
  // A label 29 mm or taller, or a smaller one with a barcode, can carry more than its height holds, which
  // would push the phone number off the label. Logo, name, SKU, barcode and footer then shrink together.
  const columnBarcode = code === "barcode" && !topBarcode;
  const barcodeMm = columnBarcode ? t.h * (t.h >= 45 ? 0.11 : 0.16) : 0;
  let fitH = 1;
  if (t.h >= 25) {
    const footLines =
      (hasContents ? contentLines.length * 0.9 : t.h >= 45 ? 1 : 0) +
      (showSerial ? 0.9 : 0) +
      (showIfFound && phone ? 1 : 0) +
      1;
    const topMm = Math.max(sideLogo || placement === "hidden" ? 0 : logoMm, badgeMm);
    const scalable =
      topMm +
      (showName ? nameLines * baseNameMm * 1.12 : 0) +
      t.h * 0.17 * mult * 1.05 +
      barcodeMm +
      footLines * baseFootMm * 1.12;
    // Not scaled: the gaps between the column's rows, the footer's rule and padding, and the barcode's margin.
    const gaps = (columnBarcode ? 4 : 3) * Math.min(1.5, t.h * 0.028);
    const rule = t.h >= 45 ? 1.2 : t.h >= 29 ? 0.8 : 0;
    // A little slack, so font rounding or a fallback font cannot push the footer's last line off the label.
    const slack = 1;
    fitH = Math.min(1, (inner - gaps - rule - slack - (columnBarcode ? 0.6 : 0)) / scalable);
  }
  const footMm = baseFootMm * fitH;
  const nameMm = baseNameMm * fitH;
  const fittedName = fitLabelName(item, nameMm, textW, nameLines);
  // Phone and website share the footer line, shrinking to fit the text column. Below 1.1 mm the
  // website would be too small to read, so the footer keeps the phone alone.
  const footerFull = [phone, website].filter(Boolean).join(" · ");
  const footerFitMm = (textW - 0.6) / Math.max(emWidth(footerFull), 1);
  const websiteInFooter = footerFitMm >= 1.1;
  const footerText = websiteInFooter ? footerFull : phone;
  const footerMm = websiteInFooter ? Math.min(footMm, footerFitMm) : footMm;
  // flexShrink 0 keeps a two-line name from being squashed by the SKU

  const details = (
    <>
      {showName && (
        <div
          style={{
            ...text(fittedName.sizeMm, { fontWeight: 700, whiteSpace: "normal" }),
            display: "-webkit-box",
            flexShrink: 0,
            WebkitBoxOrient: "vertical",
            WebkitLineClamp: fittedName.lines,
          }}
        >
          {fittedName.text}
        </div>
      )}
      {showSkuToggle && skuLine(textW, Math.max(3.4, t.h * 0.17) * fitH)}
      {code === "barcode" && !topBarcode && (
        <div style={{ alignSelf: "flex-start", maxWidth: "100%" }}>
          <BarcodeSvg value={sku} height={px(barcodeMm * fitH)} width={1.2} {...barBox} />
        </div>
      )}
      <div
        style={{
          flexShrink: 0,
          ...(t.h >= 29 ? { borderTop: `${px(0.2)}px solid ${colors.fg}`, paddingTop: px(t.h >= 45 ? 1 : 0.6) } : {}),
        }}
      >
        {t.h >= 45 && contentLines.length === 0 && <div style={text(footMm, { fontWeight: 800 })}>{property}</div>}
        {contentLines.map((line, i) => (
          <div key={i} style={text(footMm * 0.9, { fontWeight: 700 })}>
            {line}
          </div>
        ))}
        {showSerial && (
          <div
            style={text(fitMm(`S/N ${serial}`, textW, footMm * 0.9), {
              fontWeight: 700,
              fontFeatureSettings: SKU_FEATURES,
            })}
          >{`S/N ${serial}`}</div>
        )}
        {showIfFound && phone && <div style={text(footMm, { fontWeight: 800 })}>IF FOUND, PLEASE CALL</div>}
        <div style={text(footerMm, { fontWeight: 800 })}>{footerText}</div>
      </div>
    </>
  );

  // Mini 45x15: logo beside the text because there is no height for a top row
  if (id === "t1l") {
    const logoW = placement === "hidden" ? 0 : 13;
    const lineW = textW - logoW - (logoW ? 1.2 : 0);
    // The website shrinks to the narrow text column beside the logo and QR code
    const webMm = Math.min(smallMm(lineW), (lineW - 0.6) / Math.max(emWidth(website), 1));
    return frame(
      <>
        {logo(9, 13)}
        {column(
          <>
            {skuLine(textW - logoW - (logoW ? 1.2 : 0), 3.6)}
            {code === "barcode" ? (
              <BarcodeSvg value={sku} height={px(4)} width={1} {...barBox} />
            ) : (
              <div style={text(smallMm(lineW), { fontWeight: 700 })}>{labelName(item, smallMm(lineW), lineW)}</div>
            )}
            <div style={text(smallMm(lineW), { fontWeight: 800 })}>{phone}</div>
            <div style={text(webMm, { fontWeight: 800 })}>{website}</div>
          </>
        )}
        {qrMm > 0 && (
          <QrCodeSvg
            value={qrValue}
            size={px(qrMm)}
            margin={qrMargin(hasContents, qrMm)}
            errorCorrectionLevel={qrEcLevel}
            {...qrBox}
          />
        )}
      </>,
      pad
    );
  }

  // The category word shrinks to the room beside the badge and the logo, down to CATEGORY_WORD_MIN_MM. Below
  // that it is left out rather than cut off by the label edge; the badge still shows the category. The logo
  // keeps its size either way.
  const CATEGORY_WORD_MIN_MM = 1.8;
  const categoryWordMm = (roomMm) => {
    if (!categoryText || roomMm <= 0) return null;
    // The word is drawn with 0.08em letter-spacing, which adds to each character's advance width.
    const em = emWidth(categoryText) + 0.08 * [...categoryText].length;
    const size = Math.min(footMm, (roomMm - 0.6) / em);
    // A footer already under the minimum keeps its own size, as the footer does, rather than losing the word.
    return size >= Math.min(CATEGORY_WORD_MIN_MM, footMm) ? size : null;
  };
  const badgeRoomMm = manual ? 0 : badgeMm + 0.9;
  const sideWordMm = categoryWordMm(textW - badgeRoomMm);
  const topLogoH = logoMm * fitH;
  // The top-row logo is as wide as its own proportions give, up to the text width. A custom logo's proportions are
  // read from its header, so a wide one takes the room it really takes; the built-in logo's are the fallback.
  const topLogoAspect =
    (settings?.customLogo && !customLogoFailed ? dataUrlImageAspect(settings.customLogo) : null) ?? LOGO_ASPECT;
  const topLogoW =
    placement === "hidden"
      ? 0
      : Math.min(textW, (topLogoH - logoInsetFor(topLogoH)) * topLogoAspect + logoInsetFor(topLogoH));
  const topWordMm = categoryWordMm(textW - (topLogoW ? topLogoW + 1 : 0) - badgeRoomMm);

  if (sideLogo) {
    return frame(
      <>
        <div style={{ alignSelf: "center", display: "flex", flexShrink: 0 }}>
          {caseSideLogo ? compactLogo(sideLogoW, sideLogoH) : logo(sideLogoH, sideLogoW)}
        </div>
        {column(
          <>
            {categoryText && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  alignItems: "center",
                  gap: px(0.9),
                }}
              >
                {t.h >= 29 && sideWordMm && (
                  <div style={text(sideWordMm, { fontWeight: 800, letterSpacing: "0.08em" })}>{categoryText}</div>
                )}
                {!manual && <TypeBadge type={typeKey} size={px(badgeMm)} ink={colors.fg} paper={colors.bg} />}
              </div>
            )}
            {details}
          </>
        )}
        {caseSideLogo && (
          <QrCodeSvg
            value={qrValue}
            size={px(qrMm)}
            margin={qrMargin(hasContents, qrMm)}
            errorCorrectionLevel={qrEcLevel}
            {...qrBox}
          />
        )}
      </>,
      pad
    );
  }

  const qrNode =
    qrMm > 0 ? (
      <QrCodeSvg
        value={qrValue}
        size={px(qrMm)}
        margin={qrMargin(hasContents, qrMm)}
        errorCorrectionLevel={qrEcLevel}
        {...qrBox}
      />
    ) : null;

  return frame(
    <>
      {qrOnLeft && qrNode}
      {column(
        <>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: px(1),
            }}
          >
            {logo(logoMm * fitH, textW)}
            {topBarcode ? (
              <div style={{ maxWidth: px(textW * 0.6), overflow: "hidden" }}>
                <BarcodeSvg value={sku} height={px(t.h * 0.12)} width={1} {...barBox} />
              </div>
            ) : (
              categoryText && (
                <div style={{ display: "flex", alignItems: "center", gap: px(0.9), flexShrink: 0 }}>
                  {!manual && <TypeBadge type={typeKey} size={px(badgeMm)} ink={colors.fg} paper={colors.bg} />}
                  {t.h >= 29 && topWordMm && (
                    <div style={text(topWordMm, { fontWeight: 800, letterSpacing: "0.08em" })}>{categoryText}</div>
                  )}
                </div>
              )
            )}
          </div>
          {details}
        </>
      )}
      {!qrOnLeft && qrNode}
    </>,
    pad
  );
}

/** The sticker's paper colour, for bleed printed round a label that will be cut out. */
export function stickerPaper(theme) {
  return (STICKER_THEMES[theme] || STICKER_THEMES.light).bg;
}

export default StickerRender;

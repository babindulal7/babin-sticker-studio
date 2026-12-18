import React, { useState } from "react";
import {
  layoutTemplate,
  resolveLayoutTemplateId,
  getEquipmentType,
  parseContents,
  contentsCount,
  labelQrContent,
  fitLabelName,
  codeQuietZoneMm,
  qrOuterMm,
  labelPadMm,
  QR_FRAME_MM,
  isRoundTemplate,
  roundCodeMm,
} from "../../config/tokens.js";
import { STICKER_FONT_FAMILY, SKU_FEATURES, emWidth, fitsInLines } from "../../config/fonts.js";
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
import { renderDesignToSvgString } from "../../utils/freeDesignSvg.js";
import { artworkTemplateSupported } from "../../utils/layoutArtwork.js";

export const STICKER_THEMES = {
  light: { bg: "#FFFFFF", fg: "#000000", border: "#BBBBBB", logoFilter: "none" },
  dark: { bg: "#000000", fg: "#FFFFFF", border: "#3A3A3A", logoFilter: "invert(1)" },
  warning: { bg: "#F5C542", fg: "#000000", border: "#000000", logoFilter: "none" },
};

// Where a label draws its logo. "side" draws it in the left column and also on the top row (Top bar), so both
// settings show. "left" draws it in the left column only, so Top bar has no effect there. "top" draws it on the top
// row only, so the left column has no effect.
export function logoPositionKind({ templateId, codeType = "qr", settings = null, item = null, qrConfig = null }) {
  const id = resolveLayoutTemplateId(templateId);
  const t = layoutTemplate(id);
  if (!t) return "left";
  const sku = item?.sku || "SKU-XXXX";
  const hasContents = t.h >= 45 && parseContents(item?.contents).length > 0;
  const code = labelCodeType({ templateId: id, requested: codeType, settings, sku, hasContents, logoHidden: false });
  const qrCfg = qrConfig ? normalizeQrDesignConfig(qrConfig) : null;
  if (isRoundTemplate(t) || ["tp", "tq", "t1", "tc"].includes(id)) return "left";
  if (["tsq", "t1l", "t2"].includes(id) && code !== "barcode") return "left";
  if (code === "barcode") return "top";
  if (id === "t4") return "side";
  // With no code, a label 25 mm or taller has room for the logo on the left (sideLogo in StickerRender).
  if (code === "none" && t.h >= 25) return "side";
  if (SIDE_LOGO_TEMPLATE_IDS.includes(id) && (!qrCfg || qrCfg.sizePreset === "auto")) return "side";
  return "top";
}

// What the logo position control says when its choice is not drawn on the label it previews.
export function logoPositionNote(kind, placement) {
  if (placement === "header" && kind === "left") {
    return "Top bar is not drawn on this label size. The logo stays in the left column.";
  }
  if (placement === "left" && kind === "top") {
    return "The left column is not drawn on this label size. The logo sits in the top bar.";
  }
  return null;
}

// The fixed compact and round layouts draw their own code and text. The QR placement moves nothing on any of them,
// and a tp or tq tag draws no name line. The SKU toggle, and the name toggle on the other compact and round labels,
// change what prints, so they get no note.
const FIXED_COMPACT_IDS = ["t1", "t1l", "t2", "tc", "tp", "tq", "tsq"];
const NO_NAME_LINE_IDS = ["tp", "tq"];

// What a QR panel toggle says when this label's layout does not draw it, as logoPositionNote does for the logo.
export function qrToggleNote(templateId, toggle) {
  const id = resolveLayoutTemplateId(templateId);
  const t = layoutTemplate(id);
  if (!t || !(isRoundTemplate(t) || FIXED_COMPACT_IDS.includes(id))) return null;
  if (toggle === "placement") return "Not used on this label's layout.";
  if (toggle === "name" && NO_NAME_LINE_IDS.includes(id)) return "Not used on this label's layout.";
  return null;
}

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
  freeDesignSnapshot = null,
  paperSize = null,
  rollDpi = null,
  outline = true,
}) {
  // The custom logo address that failed to load. Only that address falls back to the built-in logo, so a
  // logo chosen later gets its own try.
  const [failedLogo, setFailedLogo] = useState(null);
  const customLogoFailed = Boolean(settings?.customLogo) && settings.customLogo === failedLogo;
  const id = resolveLayoutTemplateId(templateId);
  const t = layoutTemplate(id);
  if (!t) return null;
  if (freeDesignSnapshot) {
    const svg = renderDesignToSvgString(freeDesignSnapshot, {
      inlineUniqueIds: true,
      logoUri: settings?.customLogo || undefined,
      includeCutContour: Boolean(showCutMarks),
    });
    const wPx = freeDesignSnapshot.widthMm * scale;
    const hPx = freeDesignSnapshot.heightMm * scale;
    return (
      <div
        data-free-design-id={freeDesignSnapshot.id}
        style={{
          width: wPx,
          height: hPx,
          overflow: "hidden",
          outline: outline ? "1px solid rgba(0,0,0,0.12)" : "none",
        }}
        dangerouslySetInnerHTML={{
          __html: svg.replace(/<svg\s+([^>]*?)>/, `<svg $1 style="display:block;width:${wPx}px;height:${hPx}px">`),
        }}
      />
    );
  }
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
  // Every layout asks these before it gives an element room, so a removed element's space goes to the rest.
  // Hidden draws no logo on any layout, and the text takes its space. Top bar draws the logo on the top row: the
  // side-logo layouts give way to it, and the layouts with their own logo position keep it where they put it.
  const logoHidden = placement === "hidden";
  const hasLogo = !logoHidden;
  const logoOnTop = placement === "header";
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
    if (!showSkuToggle) return null;
    let lines = [sku];
    const widthFit = () => (widthMm - 0.7) / Math.max(...lines.map(emWidth));
    const fit = () => Math.min(maxMm * mult, widthFit());
    const parts = sku.split("-");
    // Break only when the width makes the SKU small. A layout whose own largest size is under 2.2 mm (the micro
    // tag) used to break every SKU, even one that fitted on its line.
    if (!singleLine && widthFit() < Math.min(2.2, maxMm * mult) && parts.length > 1) {
      const splits = parts
        .slice(1)
        .map((_, i) => [parts.slice(0, i + 1).join("-") + "-", parts.slice(i + 1).join("-")]);
      lines = splits.sort((x, y) => Math.max(x[0].length, x[1].length) - Math.max(y[0].length, y[1].length))[0];
    }
    const size = lines.length > 1 ? Math.min(fit(), 2.4) : fit();
    return (
      <div
        data-label-layer="sku"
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
          onError={custom ? () => setFailedLogo(settings.customLogo) : undefined}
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
  const compactLogo = (widthMm, heightMm, extra = {}) =>
    !hasLogo ? null : (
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
          onError={settings?.customLogo && !customLogoFailed ? () => setFailedLogo(settings.customLogo) : undefined}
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

  // A wrapped name breaks into lines of like length, so a last word is not left alone on its line.
  const nameStyle = (fitted, extra = {}) => ({
    ...text(fitted.sizeMm, { fontWeight: 700, whiteSpace: "normal" }),
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: fitted.lines,
    textWrap: "balance",
    ...extra,
  });

  const nameBlock = (fitted, extra = {}) =>
    fitted && (
      <div data-label-layer="name" style={nameStyle(fitted, extra)}>
        {fitted.text}
      </div>
    );

  // Lines a fitted name really takes: a short name allowed two lines may need one.
  const usedLines = (fitted, widthMm) => {
    for (let n = 1; n < fitted.lines; n += 1) if (fitsInLines(fitted.text, fitted.sizeMm, widthMm, n)) return n;
    return fitted.lines;
  };
  // Height the SKU takes when skuLine draws it in this width, no larger than capMm.
  const skuHeightMm = (widthMm, capMm, singleLine = false) => {
    if (!showSkuToggle) return 0;
    const widthFit = (widthMm - 0.7) / emWidth(sku);
    if (!singleLine && sku.includes("-") && widthFit < Math.min(2.2, capMm * mult)) return 2 * 2.4 * 1.05;
    return Math.min(capMm * mult, widthFit) * 1.05;
  };
  /**
   * Sizes the name and SKU for a text block of widthMm x heightMm. With everything on the label they keep their
   * approved sizes (nameMm, skuMm). When `grow` is set, because the logo, code, name or SKU was removed, they take
   * the largest size that still fits the block, so the freed room is filled instead of left blank. A stack taller
   * than the block shrinks until it fits. fixedMm is the height of the rows that do not scale (phone, serial).
   */
  const fillStack = ({
    widthMm,
    heightMm,
    nameMm,
    skuMm,
    lines = 2,
    fixedMm = 0,
    gapMm = 0.4,
    skuWidthMm = widthMm,
    singleLineSku = false,
    grow = false,
    maxGrow = 2.4,
  }) => {
    const measure = (k) => {
      const fitted = showNameToggle ? fitLabelName(item, nameMm * k, widthMm, lines) : null;
      const nameH = fitted ? usedLines(fitted, widthMm) * fitted.sizeMm * 1.12 : 0;
      const skuH = skuHeightMm(skuWidthMm, skuMm * k, singleLineSku);
      return { fitted, skuMm: skuMm * k, height: nameH + skuH + fixedMm + (nameH && skuH ? gapMm : 0) };
    };
    const base = measure(1);
    if (base.height > heightMm) {
      for (let k = 0.95; k > 0.6; k -= 0.05) {
        const m = measure(k);
        if (m.height <= heightMm) return m;
      }
      return measure(0.6);
    }
    if (!grow) return base;
    for (let k = maxGrow; k > 1.001; k -= 0.05) {
      const m = measure(k);
      if (m.height <= heightMm * 0.94) return m;
    }
    return base;
  };

  // Curved templates and the square. With everything shown the logo, code and text keep their approved places.
  // When the logo, the code or the text is turned off, what is left moves into the freed space and grows, so
  // the label never prints with a hole where the missing element was.
  if (isRoundTemplate(t) || (id === "tsq" && code !== "barcode")) {
    const circle = t.shape === "circle";
    const oval = t.shape === "oval";
    const side = oval || circle ? roundCodeMm(t) : qrOuterMm(id);
    const hasCode = code === "qr";
    const tsqPhone = id === "tsq" ? phone : "";
    const hasText = showNameToggle || showSkuToggle || Boolean(tsqPhone);
    // Each shape gives: the logo's box, the code's corner, the text block, and the largest name and SKU type.
    let logoBox = null;
    let codeAt = null;
    let body;
    if (circle) {
      // Text sits under the graphics, where the circle narrows: the name on the wider lines, the SKU on the last.
      const lower = (nameW, skuW) => ({
        left: (t.w - nameW) / 2,
        width: nameW,
        skuW,
        top: t.h * 0.735,
        height: t.h * 0.177,
        align: "center",
        nameMm: 1.45,
        skuMm: 1.65,
        gap: 0.15,
      });
      if (hasCode) {
        codeAt = { left: hasLogo ? t.w * 0.3 : (t.w - side) / 2, top: hasText ? t.h * 0.17 : (t.h - side) / 2 };
        if (hasLogo) logoBox = { left: t.w * 0.12, top: hasText ? t.h * 0.37 : t.h * 0.4, w: t.w * 0.17, h: t.h * 0.2 };
        body = lower(t.w * 0.6, t.w * 0.52);
      } else if (hasLogo) {
        // No code: the logo takes the middle and the text below it is set larger.
        const w = t.w * (hasText ? 0.5 : 0.62);
        const h = w / (600 / 393);
        logoBox = { left: (t.w - w) / 2, top: hasText ? t.h * 0.17 : (t.h - h) / 2, w, h };
        body = { ...lower(t.w * 0.64, t.w * 0.6), top: t.h * 0.53, height: t.h * 0.3, nameMm: 2, skuMm: 2.8, gap: 0.3 };
      } else {
        // Text only: the block fills the middle of the circle.
        body = {
          ...lower(t.w * 0.74, t.w * 0.74),
          top: t.h * 0.25,
          height: t.h * 0.5,
          nameMm: 2.6,
          skuMm: 3.6,
          gap: 0.4,
        };
      }
    } else if (oval) {
      const logoW = t.w * (hasText ? 0.2 : 0.26);
      const logoH = t.h * (hasText ? 0.42 : 0.5);
      let left = t.w * 0.13;
      let right = t.w * 0.88;
      if (!hasText) {
        // Logo and code alone sit together in the middle.
        const pairW = (hasLogo ? logoW : 0) + (hasLogo && hasCode ? 2 : 0) + (hasCode ? side : 0);
        const start = (t.w - pairW) / 2;
        if (hasLogo) logoBox = { left: start, top: (t.h - logoH) / 2, w: logoW, h: logoH };
        if (hasCode) codeAt = { left: start + pairW - side, top: (t.h - side) / 2 };
      } else {
        if (hasLogo) {
          logoBox = { left: t.w * 0.085, top: (t.h - logoH) / 2, w: logoW, h: logoH };
          left = logoBox.left + logoW + 0.6;
        }
        if (hasCode) {
          codeAt = { left: t.w * 0.62, top: (t.h - side) / 2 };
          right = codeAt.left - 0.6;
        }
      }
      // Each element that is off gives its width to the text, which then sets larger.
      const freed = (hasLogo ? 0 : 1) + (hasCode ? 0 : 1);
      body = {
        left,
        width: right - left,
        skuW: right - left,
        top: t.h * 0.24,
        height: t.h * 0.52,
        align: freed === 2 ? "center" : "left",
        nameMm: [2, 2.4, 2.8][freed],
        skuMm: [2.6, 3.2, 3.8][freed],
        gap: 0.35,
      };
    } else {
      // Square: logo and code share the top row, text fills the width below.
      const edge = 3;
      const graphics = hasLogo || hasCode;
      if (hasCode) codeAt = { left: hasLogo ? t.w - side - edge : (t.w - side) / 2, top: edge };
      if (hasLogo) {
        const w = hasCode ? t.w * 0.33 : t.w * 0.6;
        logoBox = { left: hasCode ? edge : (t.w - w) / 2, top: edge, w, h: side };
      }
      const top = graphics ? edge + side + 0.8 : edge;
      body = {
        left: edge,
        width: t.w - edge * 2,
        skuW: t.w - edge * 2,
        top,
        height: t.h - top - edge,
        align: "center",
        nameMm: graphics ? 2.6 : 3.4,
        skuMm: graphics ? 3.2 : 4.4,
        gap: 0.35,
      };
    }
    // On the circle a name that takes two lines pushes the SKU lower, where the curve leaves it less width.
    const nameText = showNameToggle ? fitLabelName(item, body.nameMm, body.width, 2).text : "";
    const twoLines = Boolean(nameText) && !fitsInLines(nameText, body.nameMm, body.width, 1);
    const skuW = circle && hasCode && twoLines ? t.w * 0.44 : body.skuW;
    const fill = fillStack({
      widthMm: body.width,
      skuWidthMm: skuW,
      heightMm: body.height,
      nameMm: body.nameMm,
      skuMm: body.skuMm,
      fixedMm: tsqPhone ? 2 * 1.12 + body.gap : 0,
      gapMm: body.gap,
      singleLineSku: circle,
      grow: !hasLogo || !hasCode || !showNameToggle || !showSkuToggle,
    });
    return frame(
      <>
        {logoBox &&
          compactLogo(logoBox.w, logoBox.h, { position: "absolute", left: px(logoBox.left), top: px(logoBox.top) })}
        {codeAt && (
          <div data-label-layer="qr" style={{ position: "absolute", left: px(codeAt.left), top: px(codeAt.top) }}>
            <QrCodeSvg
              value={qrValue}
              size={px(side)}
              margin={qrMargin()}
              errorCorrectionLevel={qrEcLevel}
              {...qrBox}
            />
          </div>
        )}
        {hasText && (
          <div
            style={{
              position: "absolute",
              left: px(body.left),
              top: px(body.top),
              width: px(body.width),
              height: px(body.height),
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              alignItems: body.align === "center" ? "center" : "stretch",
              textAlign: body.align,
              gap: px(body.gap),
            }}
          >
            {nameBlock(fill.fitted, { maxWidth: "100%" })}
            {skuLine(skuW, fill.skuMm, circle)}
            {tsqPhone && <div style={text(fitMm(tsqPhone, body.width, 2), { fontWeight: 800 })}>{tsqPhone}</div>}
          </div>
        )}
      </>,
      0
    );
  }

  // Hidden property tag 32x10: a second label out of sight, so ownership can be proved if the
  // main label is peeled off. Compact logo, SKU and phone; no code.
  if (id === "tp") {
    const pad = 0.9;
    const logoW = hasLogo ? 6 : 0;
    const width = t.w - pad * 2 - (logoW ? logoW + 1.2 : 0);
    return frame(
      <>
        {compactLogo(logoW, 5)}
        {column(
          <>
            <div style={text(fitMm(property, width, 1.7), { fontWeight: 800 })}>{property}</div>
            {/* Without the logo the SKU has the width for one larger line; two would push the phone off the tag. */}
            {skuLine(width, hasLogo ? 2.4 : 3.2, !hasLogo)}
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
    const logoW = hasLogo ? 10 : 0;
    const width = t.w - pad * 2 - (logoW ? logoW + 1.2 : 0);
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
    const logoW = !hasLogo ? 0 : codeMm ? 4.8 : 6;
    const width = t.w - pad * 2 - (logoW ? logoW + 1.2 : 0) - (codeMm ? codeMm + 1.2 : 0);
    const fill = fillStack({
      widthMm: width,
      heightMm: t.h - pad * 2,
      nameMm: 1.45,
      skuMm: 2.05,
      gapMm: 0.25,
      grow: !hasLogo || !showNameToggle || !showSkuToggle,
    });
    return frame(
      <>
        {compactLogo(logoW, 5)}
        <div style={{ width: px(width), minWidth: 0, display: "flex", flexDirection: "column", gap: px(0.25) }}>
          {nameBlock(fill.fitted)}
          {skuLine(width, fill.skuMm)}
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
    const logoW = hasLogo ? 9 : 0;
    const textW = panel - (logoW ? logoW + 1.2 : 0);
    const cableFill = fillStack({
      widthMm: textW,
      heightMm: t.h - 3,
      nameMm: 1.9,
      skuMm: 2.6,
      fixedMm: (cableLength ? 2.1 : phone ? 1.7 : 0) * 1.12 + 0.3,
      gapMm: 0.3,
      singleLineSku: true,
      grow: !hasLogo || !showNameToggle || !showSkuToggle,
    });
    return frame(
      <>
        {half(
          <>
            {compactLogo(logoW, 8)}
            {cableColumn(
              <>
                {/* Two lines for the name: the panel has the height, and one line cut long names short. */}
                {nameBlock(cableFill.fitted)}
                {skuLine(textW, cableFill.skuMm, true)}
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
  // "Top bar" logo, barcodes and a chosen QR size keep the header layout further down.
  // The logo and the code each take room only when they are shown. With one of them off the text column
  // widens and its type grows; with both off the text is centred across the label.
  if (
    SIDE_LOGO_TEMPLATE_IDS.includes(id) &&
    code !== "barcode" &&
    placement !== "header" &&
    (!qrCfg || qrCfg.sizePreset === "auto")
  ) {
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
    // Give the logo roughly a quarter of the label (a little more with no code), but protect room for the name and SKU.
    const logoW = hasLogo ? Math.min(t.w * (qrW ? 0.25 : 0.34), textRoom * (qrW ? 0.38 : 0.42)) : 0;
    const logoH = Math.min(availableH, logoW / (600 / 393) + 1);
    const textW = textRoom - (logoW ? logoW + gap : 0);
    const footer = manual && category ? category : website || phone;
    const footerSize = fitMm(footer, textW, Math.max(1.5, t.h * 0.063));
    const serialSize = fitMm(`S/N ${serial}`, textW, 1.8);
    const showFooter = footer && footerSize >= 1.1;
    const showSerialLine = showSerialToggle && serial && serialSize >= 1.2;
    const rowGap = 0.65;
    // Type grows into the space a hidden logo, code, name or SKU leaves, and shrinks if the stack would be
    // taller than the label.
    // A category icon sits above the name on the side-logo labels; a manual label shows its word instead.
    const showIcon = !manual && showBadge;
    const iconMm = Math.min(t.h * 0.22, 4.4);
    const fixedRows = [
      showIcon ? iconMm * 1.05 : 0,
      showSerialLine ? serialSize * 1.12 : 0,
      showFooter ? footerSize * 1.12 : 0,
    ].filter(Boolean);
    const fill = fillStack({
      widthMm: textW,
      heightMm: availableH,
      nameMm: Math.min(3.4, t.h * 0.105) * mult,
      skuMm: Math.min(3.6, t.h * 0.14),
      fixedMm: fixedRows.reduce((a, v) => a + v + rowGap, 0),
      gapMm: rowGap,
      grow: !hasLogo || !qrW || !showNameToggle || !showSkuToggle,
    });
    const qrLayer = geometry && (
      <div data-label-layer="qr" style={{ flexShrink: 0 }}>
        <QrCodeSvg
          value={qrValue}
          size={px(geometry.outerMm)}
          margin={geometry.marginModules}
          errorCorrectionLevel={qrEcLevel}
          {...qrBox}
        />
      </div>
    );
    return frame(
      <>
        {qrOnLeft && qrLayer}
        {hasLogo && (
          <div
            data-label-layer="logo"
            style={{ alignSelf: "center", flexShrink: 0, width: px(logoW), display: "flex", justifyContent: "center" }}
          >
            <img
              src={settings?.customLogo && !customLogoFailed ? settings.customLogo : STICKER_LOGO}
              alt={brand}
              onError={settings?.customLogo && !customLogoFailed ? () => setFailedLogo(settings.customLogo) : undefined}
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
        )}
        <div
          style={{
            width: px(textW),
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            textAlign: !hasLogo && !qrW ? "center" : "left",
            gap: px(rowGap),
          }}
        >
          {showIcon && (
            <div data-label-layer="category" style={{ display: "flex" }}>
              <TypeBadge type={typeKey} size={px(iconMm)} ink={colors.fg} paper={colors.bg} />
            </div>
          )}
          {nameBlock(fill.fitted)}
          {skuLine(textW, fill.skuMm)}
          {showSerialLine && <div style={text(serialSize, { fontWeight: 700 })}>{`S/N ${serial}`}</div>}
          {showFooter && <div style={text(footerSize, { fontWeight: 700 })}>{footer}</div>}
        </div>
        {!qrOnLeft && qrLayer}
      </>,
      pad
    );
  }

  // Compact rectangle: prioritise readable identity over the optional contact footer.
  if ((id === "t1l" || id === "t2") && code !== "barcode") {
    const pad = labelPadMm(t);
    const qrW = code === "qr" ? qrOuterMm(id) : 0;
    const logoW = hasLogo ? Math.min(t.w * 0.21, 9) : 0;
    const width = t.w - 2 * pad - (logoW ? logoW + 1.2 : 0) - (qrW ? qrW + 1.2 : 0);
    const footerMm = fitMm(phone, width, 1.65);
    // The text sets larger when the logo is off, or when the name or SKU is off and leaves its line free.
    const showPhoneLine = phone && id !== "t2" && footerMm >= 1.3;
    const fill = fillStack({
      widthMm: width,
      heightMm: t.h - 2 * pad,
      nameMm: 1.75,
      skuMm: 2.6,
      fixedMm: showPhoneLine ? footerMm * 1.12 + 0.3 : 0,
      gapMm: 0.3,
      grow: !hasLogo || !showNameToggle || !showSkuToggle,
    });
    return frame(
      <>
        {compactLogo(logoW, t.h * 0.58)}
        <div
          style={{
            width: px(width),
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            textAlign: !hasLogo && !qrW ? "center" : "left",
            gap: px(0.3),
          }}
        >
          {nameBlock(fill.fitted)}
          {skuLine(width, fill.skuMm)}
          {showPhoneLine && <div style={text(footerMm, { fontWeight: 700 })}>{phone}</div>}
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
  // The case logo sits in the left column only: Top bar moves it to the top row, and Hidden draws none.
  const caseSideLogo = id === "t4" && code === "qr" && placement === "left";
  const sideLogo = (code === "none" && !logoHidden && !logoOnTop && t.h >= 25) || caseSideLogo;
  const sideLogoMaxW = (t.w - pad * 2) * (caseSideLogo ? 0.21 : 0.4);
  const sideWidthFor = (h) => (h - logoInsetFor(h)) * LOGO_ASPECT + logoInsetFor(h);
  let sideLogoH = sideLogo ? inner : 0;
  while (sideLogoH > 0 && sideWidthFor(sideLogoH) > sideLogoMaxW) sideLogoH -= 0.1;
  const sideLogoW = sideLogo && !logoHidden ? sideWidthFor(sideLogoH) : 0;
  // The case logo script runs to its edge, so it keeps a further 1 mm clear of the name.
  const textW = t.w - pad * 2 - (qrMm ? qrMm + 1.2 : 0) - (sideLogoW ? sideLogoW + 1.2 : 0) - (caseSideLogo ? 1 : 0);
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
  // Height of everything in the column but the name and SKU, for the fill below.
  let fixedColumnMm = 0;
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
      (showSkuToggle ? t.h * 0.17 * mult * 1.05 : 0) +
      barcodeMm +
      footLines * baseFootMm * 1.12;
    // Not scaled: the gaps between the column's rows, the footer's rule and padding, and the barcode's margin.
    const gaps = (columnBarcode ? 4 : 3) * Math.min(1.5, t.h * 0.028);
    const rule = t.h >= 45 ? 1.2 : t.h >= 29 ? 0.8 : 0;
    // A little slack, so font rounding or a fallback font cannot push the footer's last line off the label.
    const slack = 1;
    fitH = Math.min(1, (inner - gaps - rule - slack - (columnBarcode ? 0.6 : 0)) / scalable);
    fixedColumnMm =
      (topMm + barcodeMm + footLines * baseFootMm * 1.12) * fitH + gaps + rule + slack + (columnBarcode ? 0.6 : 0);
  }
  // With the code, logo, name or SKU off, the name and SKU take the largest size the freed room holds.
  let grow = 1;
  if (t.h >= 25 && (code === "none" || !hasLogo || !showName || !showSkuToggle)) {
    for (let g = 2.4; g > 1.001; g -= 0.05) {
      const n = showName ? fitLabelName(item, baseNameMm * fitH * g, textW, nameLines) : null;
      const nameH = n ? usedLines(n, textW) * n.sizeMm * 1.12 : 0;
      if (fixedColumnMm + nameH + skuHeightMm(textW, Math.max(3.4, t.h * 0.17) * fitH * g) <= inner) {
        grow = g;
        break;
      }
    }
  }
  const footMm = baseFootMm * fitH;
  const nameMm = baseNameMm * fitH * grow;
  const fittedName = fitLabelName(item, nameMm, textW, nameLines);
  // Phone and website share the footer line, shrinking to fit the text column. Below 1.1 mm the
  // website would be too small to read, so the footer keeps the phone alone.
  const footerFull = [phone, website].filter(Boolean).join(" · ");
  const footerFitMm = (textW - 0.6) / Math.max(emWidth(footerFull), 1);
  const websiteInFooter = footerFitMm >= 1.1;
  const footerText = websiteInFooter ? footerFull : phone;
  const footerMm = websiteInFooter ? Math.min(footMm, footerFitMm) : footMm;
  // The owner line and the "if found" line share one size, small enough that neither is cut at the column's edge.
  const IF_FOUND = "IF FOUND, PLEASE CALL";
  const ownerMm = Math.min(
    footMm,
    fitMm(property, textW, footMm),
    showIfFound && phone ? fitMm(IF_FOUND, textW, footMm) : footMm
  );
  // On the 100 x 45 mm case label each footer line is refit to the text column, so none is cut short. Other labels keep
  // their sizes.
  const footerLineMm = (str, maxMm) => (id === "t4" ? fitMm(str, textW, maxMm) : maxMm);
  // flexShrink 0 keeps a two-line name from being squashed by the SKU

  const details = (
    <>
      {showName && (
        <div data-label-layer="name" style={nameStyle(fittedName)}>
          {fittedName.text}
        </div>
      )}
      {skuLine(textW, Math.max(3.4, t.h * 0.17) * fitH * grow)}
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
        {t.h >= 45 && contentLines.length === 0 && <div style={text(ownerMm, { fontWeight: 800 })}>{property}</div>}
        {contentLines.map((line, i) => (
          <div key={i} style={text(footerLineMm(line, footMm * 0.9), { fontWeight: 700 })}>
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
        {showIfFound && phone && <div style={text(ownerMm, { fontWeight: 800 })}>{IF_FOUND}</div>}
        <div style={text(footerLineMm(footerText, footerMm), { fontWeight: 800 })}>{footerText}</div>
      </div>
    </>
  );

  // Mini 45x15: logo beside the text because there is no height for a top row
  if (id === "t1l") {
    const logoW = placement === "hidden" ? 0 : 13;
    const lineW = textW - logoW - (logoW ? 1.2 : 0);
    // The website shrinks to the narrow text column beside the logo
    const webMm = Math.min(smallMm(lineW), (lineW - 0.6) / Math.max(emWidth(website), 1));
    return frame(
      <>
        {logo(9, 13)}
        {column(
          <>
            {skuLine(textW - logoW - (logoW ? 1.2 : 0), 3.6)}
            <BarcodeSvg value={sku} height={px(4)} width={1} {...barBox} />
            <div style={text(smallMm(lineW), { fontWeight: 800 })}>{phone}</div>
            <div style={text(webMm, { fontWeight: 800 })}>{website}</div>
          </>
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

  if (sideLogo) {
    return frame(
      <>
        {caseSideLogo && qrOnLeft && qrNode}
        {hasLogo && (
          <div style={{ alignSelf: "center", display: "flex", flexShrink: 0, marginRight: px(caseSideLogo ? 1 : 0) }}>
            {caseSideLogo ? compactLogo(sideLogoW, sideLogoH) : logo(sideLogoH, sideLogoW)}
          </div>
        )}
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
        {caseSideLogo && !qrOnLeft && qrNode}
      </>,
      pad
    );
  }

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

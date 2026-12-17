// The name and SKU a label prints at, worked out the way StickerRender lays them out for the round, square and
// standard rectangle layouts. The sizing below follows its fillStack, skuLine and grow rules, so the print plan's
// warnings match the drawn label. The print plan uses it to warn before printing when a name would be cut short, or
// a SKU would be shrunk below the smallest readable size by its label's width. A test checks it against the drawn
// label for every size. The layouts the renderer draws with their own code (micro, prep, cable, hidden-property,
// mini, compact, and the side-logo rectangles unless the logo sits in the header) return null: they are not mirrored,
// so they get no name or SKU warning.

import {
  NAME_MIN_MM,
  fitLabelName,
  isRoundTemplate,
  labelPadMm,
  layoutTemplate,
  parseContents,
  qrOuterMm,
  resolveLayoutTemplateId,
  roundCodeMm,
} from "../config/tokens.js";
import { emWidth, fitsInLines } from "../config/fonts.js";
import { SIDE_LOGO_TEMPLATE_IDS, labelCodeType } from "./codeGeometry.js";
import { normalizeQrDesignConfig } from "./qrIdentity.js";

// The smallest type a name or SKU is printed at and still read as text (mm).
export const READABLE_TEXT_MM = NAME_MIN_MM;

// Layouts that are not mirrored, whatever the code. The compact tag (t2) is one only with a code; with a barcode it
// takes the standard layout.
const SPECIAL_IDS = ["t1", "t1l", "tc", "tp", "tq"];
const LOGO_ASPECT = 600 / 393;
const LOGO_FRAME_MM = 0.3;
const logoRoom = (heightMm) => Math.min(2.2, Math.max(0.5, heightMm * 0.1));
const logoInsetFor = (heightMm) => (LOGO_FRAME_MM + logoRoom(heightMm)) * 2;
const sideWidthFor = (heightMm) => (heightMm - logoInsetFor(heightMm)) * LOGO_ASPECT + logoInsetFor(heightMm);

// The SKU's size as StickerRender's skuLine sets it: the largest that shows every character, split at a hyphen when
// the width makes it smaller than 2.2 mm. `capMm` is the layout's cap before the font setting's multiplier.
function skuFit(sku, widthMm, capMm, mult, singleLine = false) {
  let lines = [sku];
  const widthFit = () => (widthMm - 0.7) / Math.max(...lines.map(emWidth));
  const fit = () => Math.min(capMm * mult, widthFit());
  const parts = sku.split("-");
  if (!singleLine && widthFit() < Math.min(2.2, capMm * mult) && parts.length > 1) {
    const splits = parts.slice(1).map((_, i) => [parts.slice(0, i + 1).join("-") + "-", parts.slice(i + 1).join("-")]);
    lines = splits.sort((x, y) => Math.max(x[0].length, x[1].length) - Math.max(y[0].length, y[1].length))[0];
  }
  const sizeMm = lines.length > 1 ? Math.min(fit(), 2.4) : fit();
  return { sizeMm, capMm: capMm * mult };
}

// `fits` is false when the name cannot be drawn in full at its lines, or when it was squeezed below its own size.
const nameResult = (fitted, boxMm, squeezed = false) => ({
  text: fitted.text,
  sizeMm: fitted.sizeMm,
  lines: fitted.lines,
  boxMm,
  fits: !squeezed && fitsInLines(fitted.text, fitted.sizeMm, boxMm, fitted.lines),
});

// A SKU that is not drawn has no size: sizeMm and capMm are null and it is never shrunk.
const skuResult = (fitted) =>
  fitted
    ? { sizeMm: fitted.sizeMm, capMm: fitted.capMm, shrunk: fitted.sizeMm < fitted.capMm - 1e-9 }
    : { sizeMm: null, capMm: null, shrunk: false };

/**
 * The name and SKU of one label as the renderer prints them. Options take the renderer's own meanings: codeType,
 * logoPlacement and fontScale as the print page passes them, qrConfig when the label has one, and settings for the
 * app-wide defaults. Returns null for the layouts that are not mirrored. `name` is null when the name is not drawn,
 * and `sku.sizeMm` is null when the SKU is not drawn.
 */
export function labelTextLayout(
  templateId,
  { item = null, codeType = "qr", logoPlacement = "auto", fontScale = "auto", qrConfig = null, settings = null } = {}
) {
  const id = resolveLayoutTemplateId(templateId);
  const t = layoutTemplate(id);
  if (!t) return null;

  const qrCfg = qrConfig ? normalizeQrDesignConfig(qrConfig) : null;
  const showQrToggle = qrCfg ? qrCfg.showQr : true;
  const showNameToggle = qrCfg ? qrCfg.showName : true;
  const showSkuToggle = qrCfg ? qrCfg.showSku : true;
  const showSerialToggle = qrCfg ? qrCfg.showSerial : true;
  const showBrandToggle = qrCfg ? qrCfg.showBrand : true;
  const qrSizeMult = qrCfg?.sizePreset === "compact" ? 0.86 : qrCfg?.sizePreset === "large" ? 1.12 : 1;
  const sku = item?.sku || "SKU-XXXX";
  const serial = String(item?.serial_number ?? "").trim();
  const phone = (settings?.showPhone ?? true) ? settings?.phone || "9712052571" : "";
  const placement = !showBrandToggle
    ? "hidden"
    : logoPlacement !== "auto"
      ? logoPlacement
      : settings?.logoPlacement || "left";
  const hasLogo = placement !== "hidden";
  const sizeSetting = fontScale !== "auto" ? fontScale : settings?.fontScale || "standard";
  const mult = sizeSetting === "large" ? 1.1 : sizeSetting === "compact" ? 0.9 : 1;

  const contentsCount = t.h >= 45 ? parseContents(item?.contents).length : 0;
  const hasContents = contentsCount > 0;
  const showSerial = showSerialToggle && Boolean(serial) && t.h >= 29 && !hasContents;
  const showIfFound = t.h >= 45 && settings?.showIfFound !== false;
  const contentsMax = Math.max(2, 3 - (showIfFound ? 1 : 0));
  const contentLines = t.h >= 45 ? Math.min(contentsCount, contentsMax) : 0;

  const resolvedCode = labelCodeType({
    templateId: id,
    requested: codeType,
    settings,
    sku,
    hasContents,
    logoHidden: placement === "hidden",
  });
  const code = resolvedCode === "qr" && !showQrToggle ? "none" : resolvedCode;

  const round = isRoundTemplate(t) || (id === "tsq" && code !== "barcode");
  if (!round && (SPECIAL_IDS.includes(id) || (id === "t2" && code !== "barcode"))) return null;
  if (
    !round &&
    SIDE_LOGO_TEMPLATE_IDS.includes(id) &&
    code !== "barcode" &&
    placement !== "header" &&
    (!qrCfg || qrCfg.sizePreset === "auto")
  ) {
    return null;
  }

  // Lines a fitted name really takes: a short name allowed two lines may need only one.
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
  // Sizes the name and SKU for a text block; grows them into freed room, or shrinks a stack taller than the block.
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

  if (round) {
    const circle = t.shape === "circle";
    const oval = t.shape === "oval";
    const side = oval || circle ? roundCodeMm(t) : qrOuterMm(id);
    const hasCode = code === "qr";
    const tsqPhone = id === "tsq" ? phone : "";
    const hasText = showNameToggle || showSkuToggle || Boolean(tsqPhone);
    // Each shape's text block: its width, the SKU's width, its height, its gap, and the largest name and SKU type.
    let body;
    if (circle) {
      const lower = (nameW, skuW) => ({
        width: nameW,
        skuW,
        height: t.h * 0.177,
        nameMm: 1.45,
        skuMm: 1.65,
        gap: 0.15,
      });
      if (hasCode) {
        body = lower(t.w * 0.6, t.w * 0.52);
      } else if (hasLogo) {
        // No code: the logo takes the middle and the text below it is set larger.
        body = { ...lower(t.w * 0.64, t.w * 0.6), height: t.h * 0.3, nameMm: 2, skuMm: 2.8, gap: 0.3 };
      } else {
        // Text only: the block fills the middle of the circle.
        body = { ...lower(t.w * 0.74, t.w * 0.74), height: t.h * 0.5, nameMm: 2.6, skuMm: 3.6, gap: 0.4 };
      }
    } else if (oval) {
      const logoW = t.w * (hasText ? 0.2 : 0.26);
      // With the logo hidden the text starts where the logo would be, as in the hidden-logo layout.
      let left = t.w * 0.085;
      let right = t.w * (hasLogo ? 0.88 : 0.9);
      if (hasText) {
        if (hasLogo) left = t.w * 0.085 + logoW + 0.6;
        if (hasCode) right = t.w * 0.62 - 0.6;
      }
      // A removed code gives its width to the text, which then sets larger. A hidden logo gives the text its width only.
      body = {
        width: right - left,
        skuW: right - left,
        height: t.h * 0.52,
        nameMm: hasCode ? 2 : 2.4,
        skuMm: hasCode ? 2.6 : 3.2,
        gap: 0.35,
      };
    } else {
      // Square: logo and code share the top row, text fills the width below.
      const edge = 3;
      const graphics = hasLogo || hasCode;
      const top = graphics ? edge + side + 0.8 : edge;
      body = {
        width: t.w - edge * 2,
        skuW: t.w - edge * 2,
        height: t.h - top - edge,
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
      grow: !hasCode || !showNameToggle || !showSkuToggle,
    });
    // On a round or square label the stack squeezes the name when its block is too short for both lines and the SKU,
    // so a name squeezed below its own size is cut short, as one that cannot fit its lines is.
    const squeezed = Boolean(fill.fitted) && fill.fitted.sizeMm < body.nameMm - 1e-9;
    return {
      code,
      name: fill.fitted ? nameResult(fill.fitted, body.width, squeezed) : null,
      sku: skuResult(showSkuToggle ? skuFit(sku, skuW, fill.skuMm, mult, circle) : null),
    };
  }

  // Standard rectangles: the logo, code and text column, with a height fit and the grow rule for freed room.
  const pad = labelPadMm(t, hasContents);
  const inner = t.h - pad * 2;
  const baseQrMm = code === "qr" ? qrOuterMm(id, { hasContents }) : 0;
  const qrMm = baseQrMm > 0 ? Math.min(inner, baseQrMm * qrSizeMult) : 0;
  const caseSideLogo = id === "t4" && code === "qr" && placement !== "header";
  const logoOnTop = placement === "header";
  const sideLogo = (code === "none" && hasLogo && !logoOnTop && t.h >= 25) || caseSideLogo;
  const sideLogoMaxW = (t.w - pad * 2) * (caseSideLogo ? 0.21 : 0.4);
  let sideLogoH = sideLogo ? inner : 0;
  while (sideLogoH > 0 && sideWidthFor(sideLogoH) > sideLogoMaxW) sideLogoH -= 0.1;
  const sideLogoW = sideLogo && hasLogo ? sideWidthFor(sideLogoH) : 0;
  const textW =
    t.w - pad * 2 - (qrMm ? qrMm + 1.2 : 0) - (sideLogoW ? sideLogoW + 1.2 : 0) - (caseSideLogo && hasLogo ? 1 : 0);

  const nameLines = t.h >= 25 && code !== "barcode" && !(showSerial && (t.h < 45 || hasContents)) ? 2 : 1;
  const showName = showNameToggle && !(code === "barcode" && t.h <= 19);
  const baseFootMm = Math.max(2.1, t.h * 0.072);
  const baseNameMm = Math.max(2.2, t.h * 0.098) * mult;
  const logoMm = t.h * (code === "barcode" ? 0.21 : hasContents ? 0.21 : t.h >= 45 ? 0.27 : 0.32);
  const badgeMm = t.h >= 45 ? 5 : Math.min(t.h * 0.22, 4.4);
  const topBarcode = code === "barcode" && t.h >= 45;
  const columnBarcode = code === "barcode" && !topBarcode;
  const barcodeMm = columnBarcode ? t.h * (t.h >= 45 ? 0.11 : 0.16) : 0;
  let fitH = 1;
  // Height of everything in the column but the name and SKU, for the grow rule below.
  let fixedColumnMm = 0;
  if (t.h >= 25) {
    const footLines =
      (hasContents ? contentLines * 0.9 : t.h >= 45 ? 1 : 0) +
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
    const gaps = (columnBarcode ? 4 : 3) * Math.min(1.5, t.h * 0.028);
    const rule = t.h >= 45 ? 1.2 : t.h >= 29 ? 0.8 : 0;
    const slack = 1;
    fitH = Math.min(1, (inner - gaps - rule - slack - (columnBarcode ? 0.6 : 0)) / scalable);
    fixedColumnMm =
      (topMm + barcodeMm + footLines * baseFootMm * 1.12) * fitH + gaps + rule + slack + (columnBarcode ? 0.6 : 0);
  }
  // With the code, name or SKU off, the name and SKU take the largest size the freed room holds. A hidden logo does not
  // change their size: it only widens the room.
  let grow = 1;
  if (t.h >= 25 && (code === "none" || !showName || !showSkuToggle)) {
    for (let g = 2.4; g > 1.001; g -= 0.05) {
      const n = showName ? fitLabelName(item, baseNameMm * fitH * g, textW, nameLines) : null;
      const nameH = n ? usedLines(n, textW) * n.sizeMm * 1.12 : 0;
      if (fixedColumnMm + nameH + skuHeightMm(textW, Math.max(3.4, t.h * 0.17) * fitH * g) <= inner) {
        grow = g;
        break;
      }
    }
  }
  const nameMm = baseNameMm * fitH * grow;
  const fittedName = fitLabelName(item, nameMm, textW, nameLines);
  const skuFitted = showSkuToggle ? skuFit(sku, textW, Math.max(3.4, t.h * 0.17) * fitH * grow, mult, false) : null;
  return {
    code,
    name: showName ? nameResult(fittedName, textW) : null,
    sku: skuResult(skuFitted),
  };
}

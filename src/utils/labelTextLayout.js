// The name and SKU a label prints at, worked out the way StickerRender lays them out for the generic and round
// layouts. The print plan uses it to warn before printing when a name would be cut short, or a SKU would be shrunk
// below the smallest readable size by its label's width. A test checks it against the drawn label for every size.
// The special layouts (micro, prep, cable, hidden-property, compact and side-logo rectangles) return null: they are
// not mirrored, so they get no name or SKU warning.

import {
  NAME_MIN_MM,
  fitLabelName,
  isRoundTemplate,
  labelPadMm,
  layoutTemplate,
  parseContents,
  qrOuterMm,
  resolveLayoutTemplateId,
} from "../config/tokens.js";
import { emWidth, fitsInLines } from "../config/fonts.js";
import { SIDE_LOGO_TEMPLATE_IDS, labelCodeType } from "./codeGeometry.js";
import { normalizeQrDesignConfig } from "./qrIdentity.js";

// The smallest type a name or SKU is printed at and still read as text (mm).
export const READABLE_TEXT_MM = NAME_MIN_MM;

const SPECIAL_IDS = ["t1", "t1l", "t2", "tc", "tp", "tq"];
const LOGO_ASPECT = 600 / 393;
const LOGO_FRAME_MM = 0.3;
const logoRoom = (heightMm) => Math.min(2.2, Math.max(0.5, heightMm * 0.1));
const logoInset = (heightMm) => (LOGO_FRAME_MM + logoRoom(heightMm)) * 2;
const sideWidthFor = (heightMm) => (heightMm - logoInset(heightMm)) * LOGO_ASPECT + logoInset(heightMm);

// The SKU's size as StickerRender's skuLine sets it: the largest that shows every character, split at a hyphen when
// a single line would be below 2.2 mm. `capMm` is the layout's cap before the font setting's multiplier.
function skuFit(sku, widthMm, capMm, mult, singleLine = false) {
  let lines = [sku];
  const fit = () => Math.min(capMm * mult, (widthMm - 0.7) / Math.max(...lines.map(emWidth)));
  const parts = sku.split("-");
  if (!singleLine && fit() < 2.2 && parts.length > 1) {
    const splits = parts.slice(1).map((_, i) => [parts.slice(0, i + 1).join("-") + "-", parts.slice(i + 1).join("-")]);
    lines = splits.sort((x, y) => Math.max(x[0].length, x[1].length) - Math.max(y[0].length, y[1].length))[0];
  }
  const sizeMm = lines.length > 1 ? Math.min(fit(), 2.4) : fit();
  return { sizeMm, capMm: capMm * mult };
}

/**
 * The name and SKU of one label as the renderer prints them. Options take the renderer's own meanings: codeType,
 * logoPlacement and fontScale as the print page passes them, qrConfig when the label has one, and settings for the
 * app-wide defaults. Returns null for the special layouts.
 */
export function labelTextLayout(
  templateId,
  { item = null, codeType = "qr", logoPlacement = "auto", fontScale = "auto", qrConfig = null, settings = null } = {}
) {
  const id = resolveLayoutTemplateId(templateId);
  const t = layoutTemplate(id);
  if (!t || SPECIAL_IDS.includes(id)) return null;

  const qrCfg = qrConfig ? normalizeQrDesignConfig(qrConfig) : null;
  const showQrToggle = qrCfg ? qrCfg.showQr : true;
  const showNameToggle = qrCfg ? qrCfg.showName : true;
  const showSerialToggle = qrCfg ? qrCfg.showSerial : true;
  const showBrandToggle = qrCfg ? qrCfg.showBrand : true;
  const qrSizeMult = qrCfg?.sizePreset === "compact" ? 0.86 : qrCfg?.sizePreset === "large" ? 1.12 : 1;
  const skuText = item?.sku || "SKU-XXXX";
  const serial = String(item?.serial_number ?? "").trim();
  const phone = (settings?.showPhone ?? true) ? settings?.phone || "9712052571" : "";
  const placement = !showBrandToggle
    ? "hidden"
    : logoPlacement !== "auto"
      ? logoPlacement
      : settings?.logoPlacement || "left";
  const sizeSetting = fontScale !== "auto" ? fontScale : settings?.fontScale || "standard";
  const mult = sizeSetting === "large" ? 1.1 : sizeSetting === "compact" ? 0.9 : 1;

  const contentsCount = t.h >= 45 ? parseContents(item?.contents).length : 0;
  const hasContents = contentsCount > 0;
  const listsContents = hasContents;
  const showSerial = showSerialToggle && Boolean(serial) && t.h >= 29 && !listsContents;
  const showIfFound = t.h >= 45 && settings?.showIfFound !== false;
  const contentsMax = Math.max(2, 3 - (showIfFound ? 1 : 0));
  const contentLines = t.h >= 45 ? Math.min(contentsCount, contentsMax) : 0;

  const resolvedCode = labelCodeType({
    templateId: id,
    requested: codeType,
    settings,
    sku: skuText,
    hasContents,
    logoHidden: placement === "hidden",
  });
  const code = resolvedCode === "qr" && !showQrToggle ? "none" : resolvedCode;

  const round = isRoundTemplate(t) || (id === "tsq" && code !== "barcode");
  if (!round && SIDE_LOGO_TEMPLATE_IDS.includes(id) && code !== "barcode" && (!qrCfg || qrCfg.sizePreset === "auto")) {
    return null;
  }

  if (round) {
    const circle = t.shape === "circle";
    const oval = t.shape === "oval";
    const hasCode = code === "qr";
    let textLeft;
    let textRight;
    let nameSizeMm;
    let nameLines;
    let skuCapMm;
    if (circle) {
      textLeft = t.w * 0.24;
      textRight = t.w * 0.76;
      nameSizeMm = 1.45;
      nameLines = 1;
      skuCapMm = 1.65;
    } else if (oval) {
      const logoLeft = t.w * 0.085;
      const logoW = t.w * 0.2;
      textLeft = logoLeft + logoW + 0.6;
      textRight = hasCode ? t.w * 0.62 - 0.6 : t.w * 0.9;
      nameSizeMm = 2;
      nameLines = 2;
      skuCapMm = 2.6;
    } else {
      textLeft = 3;
      textRight = t.w - 3;
      nameSizeMm = 2.6;
      nameLines = 1;
      skuCapMm = 3.2;
    }
    const textWidth = textRight - textLeft;
    const name = fitLabelName(item, nameSizeMm, textWidth, nameLines);
    const skuFitted = skuFit(skuText, textWidth, skuCapMm, mult, circle);
    return {
      code,
      name: {
        text: name.text,
        sizeMm: name.sizeMm,
        lines: name.lines,
        boxMm: textWidth,
        fits: fitsInLines(name.text, name.sizeMm, textWidth, name.lines),
      },
      sku: { sizeMm: skuFitted.sizeMm, capMm: skuFitted.capMm, shrunk: skuFitted.sizeMm < skuFitted.capMm - 1e-9 },
    };
  }

  const pad = labelPadMm(t, hasContents);
  const inner = t.h - pad * 2;
  const baseQrMm = code === "qr" ? qrOuterMm(id, { hasContents }) : 0;
  const qrMm = baseQrMm > 0 ? Math.min(inner, baseQrMm * qrSizeMult) : 0;
  const caseSideLogo = id === "t4" && code === "qr";
  const sideLogo = (code === "none" && placement !== "hidden" && t.h >= 25) || caseSideLogo;
  const sideLogoMaxW = (t.w - pad * 2) * (caseSideLogo ? 0.21 : 0.4);
  let sideLogoH = sideLogo ? inner : 0;
  while (sideLogoH > 0 && sideWidthFor(sideLogoH) > sideLogoMaxW) sideLogoH -= 0.1;
  const sideLogoW = sideLogo ? sideWidthFor(sideLogoH) : 0;
  const textW = t.w - pad * 2 - (qrMm ? qrMm + 1.2 : 0) - (sideLogo ? sideLogoW + 1.2 : 0);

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
      t.h * 0.17 * mult * 1.05 +
      barcodeMm +
      footLines * baseFootMm * 1.12;
    const gaps = (columnBarcode ? 4 : 3) * Math.min(1.5, t.h * 0.028);
    const rule = t.h >= 45 ? 1.2 : t.h >= 29 ? 0.8 : 0;
    const slack = 1;
    fitH = Math.min(1, (inner - gaps - rule - slack - (columnBarcode ? 0.6 : 0)) / scalable);
  }
  const name = fitLabelName(item, baseNameMm * fitH, textW, nameLines);
  const skuFitted = skuFit(skuText, textW, Math.max(3.4, t.h * 0.17) * fitH, mult, false);
  return {
    code,
    name: showName
      ? {
          text: name.text,
          sizeMm: name.sizeMm,
          lines: name.lines,
          boxMm: textW,
          fits: fitsInLines(name.text, name.sizeMm, textW, name.lines),
        }
      : null,
    sku: { sizeMm: skuFitted.sizeMm, capMm: skuFitted.capMm, shrunk: skuFitted.sizeMm < skuFitted.capMm - 1e-9 },
  };
}

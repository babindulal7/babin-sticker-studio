// What a design's QR code holds and whether it can be read once printed. One answer for the QR panel, the Quick panel and
// the batch check, so a warning in one of them is never missing from another.
import { layoutTemplate, parseContents, resolveCodeType } from "../config/tokens.js";
import {
  DEFAULT_QR_BASE_URL,
  DEFAULT_QR_DESIGN_CONFIG,
  normalizeQrDesignConfig,
  resolveQrPayload,
  savedProductUrl,
  validateQrPrintability,
  validateSavedProductUrl,
} from "./qrIdentity.js";

/**
 * @returns {{ payload: string, printability: object, usesPublicLink: boolean, savedItemUrl: string,
 *   savedLinkCheck: object | null, linkNote: string | null }} `linkNote` says why a code that should hold the product's
 *   link holds only its SKU.
 */
export function qrDesignCheck({ item, templateId, theme = "light", settings = null, qrConfig = null }) {
  const cfg = normalizeQrDesignConfig(qrConfig || DEFAULT_QR_DESIGN_CONFIG);
  const payload = resolveQrPayload({ item, templateId, settings, qrConfig: cfg });
  const t = layoutTemplate(templateId);
  const printability = validateQrPrintability({
    payload,
    templateId,
    theme,
    hasContents: Boolean(t && t.h >= 45 && parseContents(item?.contents).length > 0),
    errorCorrectionLevel: cfg.errorCorrectionLevel,
    sizePreset: cfg.sizePreset,
    paperSize: settings?.paperSize || "A4",
    rollDpi: settings?.rollDpi ?? 203,
  });
  const usesPublicLink = cfg.mode === "dual-purpose" || cfg.mode === "website-only";
  const savedItemUrl = savedProductUrl(item);
  const savedLinkCheck = savedItemUrl
    ? validateSavedProductUrl(savedItemUrl, { baseUrl: settings?.qrBaseUrl || DEFAULT_QR_BASE_URL })
    : null;
  const skuOnly = usesPublicLink && payload === String(item?.sku ?? "").trim();
  const why =
    savedLinkCheck && !savedLinkCheck.ok
      ? `The saved link can't go in the QR. ${savedLinkCheck.error}`
      : "No valid saved product link.";
  return {
    payload,
    printability,
    usesPublicLink,
    savedItemUrl,
    savedLinkCheck,
    linkNote: skuOnly ? `${why} This sticker uses the SKU only. You can still print it.` : null,
  };
}

/** The reasons a design's QR code may not scan, over all its sizes. Empty for a barcode, text only, or a size with no code. */
export function qrScanProblems({ item, draft, settings = null }) {
  if (draft.options.codeType !== "qr") return [];
  const found = draft.sizes.flatMap((templateId) =>
    resolveCodeType({ templateId, requested: "qr", settings }) === "none"
      ? []
      : qrDesignCheck({ item, templateId, theme: draft.options.theme, settings, qrConfig: draft.options.qrConfig })
          .printability.issues
  );
  return [...new Set(found)];
}

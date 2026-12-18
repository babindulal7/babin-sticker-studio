// What a design's QR code holds and whether its stickers can be printed and read. One answer for the QR panel, the Quick
// panel and the batch check, so a warning in one of them is never missing from another.
import { layoutTemplate, parseContents, resolveCodeType } from "../config/tokens.js";
import { resolveSizeOptions } from "./designerDrafts.js";
import { minQrModuleMm } from "./jobPlanner.js";
import { artworkPlan } from "./layoutArtwork.js";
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

// A custom layer layout, checked by the rules the print page uses: text that does not fit stops the whole print job.
function artworkProblems(elements, item, settings, templateId) {
  let plan;
  try {
    plan = artworkPlan(elements, item, settings, templateId);
  } catch (error) {
    return { blocking: [`Custom layout: ${error.message}`], scan: [] };
  }
  const blocking = [];
  if (!plan.payload || plan.moduleMm <= 0) blocking.push("Custom layout: its QR code cannot be made.");
  if (Object.values(plan.text).some((layer) => !layer.fits)) {
    blocking.push("Custom layout: some text does not fit at the smallest readable size. Enlarge its layer.");
  }
  const smallest = minQrModuleMm({ roll: settings?.paperSize === "Roll", dpi: settings?.rollDpi ?? null });
  const small = plan.moduleMm > 0 && plan.moduleMm < smallest - 1e-6;
  return {
    blocking,
    scan: small
      ? [`Custom layout: QR squares are ${plan.moduleMm.toFixed(2)} mm (minimum ${smallest.toFixed(2)} mm).`]
      : [],
  };
}

/**
 * What is wrong with a product's design, over all its sizes:
 *   blocking  it would stop the print job
 *   scan      its QR code may not scan
 *   advice    it will scan, but could be better
 */
export function designProblems({ item, draft, settings = null }) {
  const found = { blocking: [], scan: [], advice: [] };
  for (const templateId of draft.sizes) {
    const options = resolveSizeOptions(draft.options, templateId, item);
    if (options.editableArtwork) {
      const { blocking, scan } = artworkProblems(options.editableArtwork, item, settings, templateId);
      found.blocking.push(...blocking);
      found.scan.push(...scan);
      continue;
    }
    if (options.codeType !== "qr" || options.qrConfig?.showQr === false) continue;
    if (resolveCodeType({ templateId, requested: "qr", settings }) === "none") continue;
    const { issues, problems = issues } = qrDesignCheck({
      item,
      templateId,
      theme: options.theme,
      settings,
      qrConfig: options.qrConfig,
    }).printability;
    found.scan.push(...problems);
    found.advice.push(...issues.filter((issue) => !problems.includes(issue)));
  }
  return Object.fromEntries(Object.entries(found).map(([kind, list]) => [kind, [...new Set(list)]]));
}

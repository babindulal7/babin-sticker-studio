import { layoutTemplate, resolveLayoutTemplateId, makeSequencedSku, unitItem } from "../config/tokens.js";
import { FONT_FACE_CSS } from "../config/fonts.js";
import { printerCalibrationCss } from "./calibration.js";
import type { PrinterProfile } from "./calibration.js";

// The primary print button's label. An empty queue has nothing to count, so it does not read "0 Stickers (1 Page)".
export function printButtonLabel({
  count,
  totalPages,
  paperSize,
  rollRows,
}: {
  count: number;
  totalPages: number;
  paperSize: string;
  rollRows?: boolean;
}): string {
  if (count === 0) return "Print stickers";
  const unit = paperSize === "Roll" ? (rollRows ? "Row" : "Label") : "Page";
  return `Print ${count} Stickers (${totalPages} ${unit}${totalPages === 1 ? "" : "s"})`;
}

// The empty Outputs panel. A queue that already has labels is not waiting for labels, so the browser's limit is named.
export function outputsEmptyHint(count: number): string {
  return count > 0
    ? "Job bundles and cut files are not available in the browser. Use the desktop app to save them."
    : "Job bundles and cut files appear here once the queue has labels.";
}

/**
 * Escapes unsafe characters for HTML embedding
 */
export function escapeHtml(str: string | null | undefined): string {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export interface SequenceConfig {
  enabled: boolean;
  prefix?: string;
  start?: number;
  pad?: number;
}

export interface LabelEntry {
  templateId: string;
  item: { sku: string; [key: string]: unknown };
  options: Record<string, unknown>;
  _sequenceIndex: number;
  _uniqueKey: string;
}

/**
 * Expands an item + quantity + sequenceConfig into an array of individual label objects
 * with properly sequenced, zero-padded SKUs.
 */
export function expandSequencedLabels({
  item,
  templateId = "t3",
  qty = 1,
  sequenceConfig = { enabled: true },
  options = {},
}: {
  item: { sku: string; [key: string]: unknown } | null | undefined;
  templateId?: string;
  qty?: number;
  sequenceConfig?: SequenceConfig;
  options?: Record<string, unknown>;
}): LabelEntry[] {
  const count = Math.max(1, parseInt(String(qty), 10) || 1);
  const resolvedTemplate = resolveLayoutTemplateId(templateId);

  const numbered = Boolean(sequenceConfig?.enabled) && count > 1;
  return Array.from({ length: count }, (_, idx) => {
    const sequencedSku = makeSequencedSku(item?.sku, sequenceConfig, idx);
    const baseItem = (item ?? { sku: "" }) as { sku: string; serial_number?: string; [key: string]: unknown };
    return {
      templateId: resolvedTemplate,
      item: unitItem(baseItem, sequencedSku, numbered),
      options: { ...options },
      _sequenceIndex: idx,
      _uniqueKey: `${item?.sku || "item"}-${idx}-${Date.now()}-${Math.random()}`,
    };
  });
}

export interface PaperDimensions {
  w: number;
  h: number;
  name: string;
}

/**
 * Returns physical paper dimensions in millimeters.
 * When paperSize is "Roll" and a templateId is provided, matches the exact dimensions of that template.
 */
export function getPaperDimensions(paperSize: string = "A4", templateId: string | null = null): PaperDimensions {
  if (paperSize === "A3") return { w: 297, h: 420, name: "A3 Sheet" };
  if (paperSize === "Letter") return { w: 215.9, h: 279.4, name: "US Letter" };
  if (paperSize === "Roll") {
    if (templateId) {
      const resolved = resolveLayoutTemplateId(templateId);
      const t = layoutTemplate(resolved);
      if (t) {
        return {
          w: t.w,
          h: t.h,
          name: `Thermal Roll (${t.name} ${t.size})`,
        };
      }
    }
    return { w: 62, h: 100, name: "Thermal Roll (Standard 62x100mm)" };
  }
  return { w: 210, h: 297, name: "A4 Sheet" };
}

// Sheet orientation: portrait is the sheet as it is named (A4 is 210 x 297 mm). Landscape turns the
// sheet round (A4 is 297 x 210 mm). A roll has no orientation: its page is the label itself.
export type SheetOrientation = "portrait" | "landscape";
export const SHEET_ORIENTATIONS: readonly SheetOrientation[] = ["portrait", "landscape"];
const SHEET_ORIENTATION_KEY = "babin_sheet_orientation";

/** The orientation the operator last chose on the Print page (and Print Now follows). Portrait unless landscape was chosen. */
export function savedSheetOrientation(): SheetOrientation {
  try {
    return globalThis.localStorage?.getItem(SHEET_ORIENTATION_KEY) === "landscape" ? "landscape" : "portrait";
  } catch {
    return "portrait";
  }
}

/** Remembers the chosen orientation. Keeping the choice is a convenience, so a storage failure is not an error. */
export function saveSheetOrientation(value: SheetOrientation): void {
  try {
    globalThis.localStorage?.setItem(SHEET_ORIENTATION_KEY, value === "landscape" ? "landscape" : "portrait");
  } catch {
    /* preference only */
  }
}

/**
 * The page a job prints on, in mm, for a paper in the chosen orientation. Rolls are never turned, and
 * an orientation that is not known is read as portrait (the planner reports it as an error).
 */
export function sheetDimensions(
  paperSize: string = "A4",
  orientation: SheetOrientation = "portrait",
  templateId: string | null = null
): PaperDimensions {
  const dims = getPaperDimensions(paperSize, templateId);
  if (paperSize === "Roll" || orientation !== "landscape") return dims;
  return { ...dims, w: dims.h, h: dims.w, name: `${dims.name}, landscape` };
}

/**
 * Name of the printed page a roll label of this size goes on. Each size gets its own named @page,
 * so a roll queue that mixes sizes prints every label on a page of its own size.
 */
export function rollPageName(templateId: string): string {
  return `br-${resolveLayoutTemplateId(templateId)}`;
}

/**
 * Name of the printed page one row of labels side by side goes on (ST-R03): the label size and the row width,
 * so a row prints on a page as wide as the roll's row.
 */
export function rollRowPageName(templateId: string, rowWidthMm: number): string {
  return `${rollPageName(templateId)}-row-${Math.round(rowWidthMm * 1000)}`;
}

/** The @page rule for a row of labels side by side: as wide as the row, as long as the label. */
export function rollRowPageRule(templateId: string, rowWidthMm: number): string {
  const t = layoutTemplate(resolveLayoutTemplateId(templateId));
  return `@page ${rollRowPageName(templateId, rowWidthMm)} { size: ${rowWidthMm}mm ${t.h}mm; margin: 0mm; }`;
}

/** @page rules for every label size in a roll job. */
export function rollPageRules(templateIds: string[] = []): string {
  return [...new Set(templateIds.map(resolveLayoutTemplateId))]
    .map((id) => {
      const t = layoutTemplate(id);
      return `@page ${rollPageName(id)} { size: ${t.w}mm ${t.h}mm; margin: 0mm; }`;
    })
    .join("\n      ");
}

export interface BuildPrintDocumentHtmlOptions {
  contentHtml?: string;
  paperSize?: string;
  paperDims?: PaperDimensions;
  sheetMargin?: number;
  title?: string;
  brandName?: string;
  autoClose?: boolean;
  suppressWindowPrint?: boolean;
  rollTemplateIds?: string[];
  rollRowWidthMm?: number | null;
  calibration?: PrinterProfile | null;
}

/**
 * Builds the complete, safe HTML document for printing stickers.
 * Uses strict @page geometry, print-color-adjust, and a readiness script that
 * waits for fonts and images before invoking window.print().
 *
 * When suppressWindowPrint is true (e.g. in Electron native printing),
 * omits the automatic window.print() script to avoid double-printing.
 */
export function buildPrintDocumentHtml({
  contentHtml = "",
  paperSize = "Roll",
  paperDims = { w: 62, h: 100, name: "Thermal Roll (Standard 62x100mm)" },
  sheetMargin = 5,
  title = "Print Stickers",
  brandName = "Babin Rentals",
  autoClose = true,
  suppressWindowPrint = false,
  rollTemplateIds = [],
  rollRowWidthMm = null,
  calibration = null,
}: BuildPrintDocumentHtmlOptions): string {
  const calibrationCss = printerCalibrationCss(calibration);
  const isRoll = paperSize === "Roll";
  const pageSizeCss = `@page { size: ${paperDims.w}mm ${paperDims.h}mm; margin: 0mm; }${
    isRoll && rollTemplateIds.length ? `\n      ${rollPageRules(rollTemplateIds)}` : ""
  }${
    isRoll && rollRowWidthMm && rollTemplateIds.length
      ? `\n      ${[...new Set(rollTemplateIds.map(resolveLayoutTemplateId))].map((id) => rollRowPageRule(id, rollRowWidthMm)).join("\n      ")}`
      : ""
  }`;

  const safeTitle = escapeHtml(title || `Print Stickers - ${brandName}`);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
    <style>
      ${FONT_FACE_CSS}
      ${pageSizeCss}
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }
      html, body {
        margin: 0;
        padding: 0;
        background: #FFFFFF;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        color-adjust: exact !important;
      }
      .page-sheet {
        position: relative;
        width: ${paperDims.w}mm;
        height: ${paperDims.h}mm;
        page-break-after: always;
        break-after: page;
        overflow: hidden;
        margin: 0 auto;
        padding: ${sheetMargin}mm;
      }
      .page-sheet:last-child {
        page-break-after: auto;
        break-after: auto;
      }
      .roll-label {
        page-break-after: always;
        break-after: page;
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0;
        padding: 0;
        width: 100%;
        min-height: 100%;
      }
      .roll-label:last-child {
        page-break-after: auto;
        break-after: auto;
      }
      @media screen {
        body { background: #E5E7EB; padding: 20px; }
        .page-sheet { background: #FFFFFF; box-shadow: 0 4px 12px rgba(0,0,0,0.15); margin-bottom: 20px; }
        .roll-label { background: #FFFFFF; box-shadow: 0 4px 12px rgba(0,0,0,0.15); margin-bottom: 20px; padding: 10px; }
      }${calibrationCss}
    </style>
  </head>
  <body>
    ${contentHtml}
    ${
      suppressWindowPrint
        ? ""
        : `<script>
      (function() {
        var printed = false;
        async function runPrint() {
          if (printed) return;
          printed = true;
          try {
            if (document.fonts && document.fonts.ready) {
              await document.fonts.ready;
            }
            var imgs = Array.from(document.images);
            await Promise.all(imgs.map(function(img) {
              if (img.complete) return Promise.resolve();
              return new Promise(function(resolve) {
                img.onload = img.onerror = resolve;
              });
            }));
          } catch (e) {}

          // Allow two rendering frames for SVG and styles to settle
          requestAnimationFrame(function() {
            requestAnimationFrame(function() {
              window.focus();
              try {
                window.print();
              } catch (err) {
                console.error("Print failed:", err);
              }
            });
          });
        }

        window.addEventListener('load', runPrint);
        if (document.readyState === 'complete') {
          runPrint();
        }

        ${
          autoClose
            ? `window.addEventListener('afterprint', function() {
          setTimeout(function() { window.close(); }, 300);
        });`
            : ""
        }
      })();
    </script>`
    }
  </body>
</html>`;
}

/**
 * Synchronously reserves a print window directly in response to a user click gesture.
 * This prevents browser popup-blockers (Chrome, Safari) from blocking the window
 * when rendering takes more than 0ms.
 * In Electron environments, returns null (Electron routes via native IPC).
 */
export function reservePrintWindow(): Window | null {
  if (typeof window === "undefined" || !window.open) return null;
  // If running in Electron with native print capability, don't open child window
  if ((window as Window & { desktopPrint?: { isElectron?: boolean } }).desktopPrint?.isElectron) return null;

  try {
    const win = window.open("", "_blank", "width=1100,height=800,menubar=no,toolbar=no");
    if (win) {
      try {
        win.document.title = "Preparing stickers for printing...";
        win.document.body.innerHTML =
          '<div style="display:flex;align-items:center;justify-content:center;height:100vh;font-family:system-ui,-apple-system,sans-serif;color:#555;font-size:14px;background:#FAFAFA;">' +
          "<span>Preparing stickers for printing...</span>" +
          "</div>";
      } catch (_) {}
    }
    return win;
  } catch (_) {
    return null;
  }
}

export interface ExecutePrintHtmlOptions {
  landscape?: boolean;
}

export interface PrintResult {
  ok: boolean;
  error?: string;
  cancelled?: boolean;
}

// The desktop print API (window.desktopPrint), present when the app runs in Electron.
type DesktopPrintHost = Window & {
  desktopPrint?: {
    printHtml: (payload: { html: string; title: string; landscape?: boolean }) => Promise<PrintResult | null>;
    isElectron?: boolean;
  };
};

/**
 * Dispatches HTML to print window (or Electron desktopPrint API if available).
 * If a reservedWindow from a prior click gesture is provided, it writes to it directly.
 * options.landscape: the page is a landscape sheet, so the desktop print dialog is set to landscape too.
 * Portrait sends exactly the payload it always did.
 * Returns { ok: boolean, error?: string, cancelled?: boolean }.
 */
export async function executePrintHtml(
  html: string,
  title: string = "Print Stickers",
  reservedWindow: Window | null = null,
  options: ExecutePrintHtmlOptions = {}
): Promise<PrintResult> {
  // If running in Electron with desktopPrint API. The window is read only when there is one: under Node (tests,
  // scripts) the global does not exist, and reading it here would throw before the checks below return a result.
  const host = typeof window !== "undefined" ? (window as DesktopPrintHost) : null;

  if (host?.desktopPrint?.printHtml) {
    if (reservedWindow && !reservedWindow.closed) {
      try {
        reservedWindow.close();
      } catch (_) {}
    }
    try {
      const payload: { html: string; title: string; landscape?: boolean } = { html, title };
      if (options?.landscape === true) payload.landscape = true;
      const res = await host.desktopPrint.printHtml(payload);
      return res || { ok: true };
    } catch (err) {
      console.error("Desktop print invocation failed:", err);
      // Fallback to window.open below
    }
  }

  // Use reserved window if available and still open
  let printWin = reservedWindow && !reservedWindow.closed ? reservedWindow : null;

  if (!printWin) {
    if (typeof window === "undefined" || !window.open) {
      return { ok: false, error: "Window environment not available" };
    }
    printWin = window.open("", "_blank", "width=1100,height=800,menubar=no,toolbar=no");
    if (!printWin) {
      return {
        ok: false,
        error: "Pop-up blocked. Please allow pop-ups for this site to print stickers.",
      };
    }
  }

  try {
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to write print document" };
  }
}

/**
 * A PDF of a print document, made by the desktop app's PDF writer. Nothing is printed. The PDF's
 * pages take the sizes the document's @page rules give, which is what the job bundle checks.
 * Returns { ok: true, bytes: Uint8Array } or { ok: false, error }. Only the desktop app can make one.
 */
export interface RenderPrintPdfResult {
  ok: boolean;
  bytes?: Uint8Array;
  error?: string;
}

export async function renderPrintPdf(html: string, title: string = "Babin job"): Promise<RenderPrintPdfResult> {
  // Check for window first: under Node (tests, scripts) there is no window and this must not throw.
  if (typeof window === "undefined") {
    return {
      ok: false,
      error: "The print-ready PDF is made by the Babin desktop app. Open the app to export a job bundle.",
    };
  }
  const win = window as Window & {
    desktopPrint?: {
      printPdf: (payload: { html: string; title: string }) => Promise<{ ok: boolean; error?: string; bytes?: unknown }>;
    };
  };
  if (typeof win.desktopPrint?.printPdf !== "function") {
    return {
      ok: false,
      error: "The print-ready PDF is made by the Babin desktop app. Open the app to export a job bundle.",
    };
  }
  try {
    const res = await win.desktopPrint.printPdf({ html, title });
    if (!res?.ok) return { ok: false, error: res?.error || "The PDF could not be made." };
    const bytes = res.bytes instanceof Uint8Array ? res.bytes : new Uint8Array((res.bytes as number[]) || []);
    if (!bytes.length) return { ok: false, error: "The PDF came back empty." };
    return { ok: true, bytes };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "The PDF could not be made." };
  }
}

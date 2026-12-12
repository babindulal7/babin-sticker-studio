import React, { useState, useRef, useMemo, useEffect } from "react";
import {
  Trash2,
  Scissors,
  X,
  Printer,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Download,
  FlaskConical,
  Lock,
  Minus,
  Plus,
  Tag,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import { TEMPLATES, resolveTemplateId, blackOnThermal } from "../../config/tokens.js";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  InlineAlert,
  Menu,
  QuantityStepper,
  Select,
  StatusChip,
} from "../common/index.js";
import { StickerRender } from "../sticker/StickerRender.jsx";
import { PlacedSticker } from "./PlacedSticker.jsx";
import { SheetReuseEditor } from "./SheetReuseEditor.jsx";
import { CutterMarks } from "./CutterMarks.jsx";
import { ScanCheck } from "../verify/ScanCheck.jsx";
import { planJob, planBlockReason } from "../../utils/jobPlanner.js";
import { sortQueueEntries } from "../../utils/queueSort.js";
import {
  ARTWORK_PX_PER_MM,
  buildJobBundle,
  bundleGeometryHash,
  downloadBytesFile,
  readArtworkPages,
  sha256Hex,
} from "../../utils/jobBundle.js";
// ST-11: the job history of printed and cut labels, and the records the print page makes
import { labelKeysOfPlan } from "../../utils/jobHistory.js";
import { PRINT_SECTIONS } from "../../utils/navigation.js";
import {
  bundleDrafts,
  exportDrafts,
  printDrafts,
  printEndDrafts,
  printReadiness,
} from "../../utils/jobHistoryActions.js";
import { useJobHistory } from "./useJobHistory.js";
import { AwaitingPrints, JobHistoryPanel, ReprintNotice } from "./JobHistoryPanel.jsx";
import { identityReportCsv } from "../../utils/assetIdentity.js";
import { repairMixedSizeQueue } from "../../utils/multiSizeQueue.js";
import {
  ORIGIN_CORNERS,
  buildSheetHpgl,
  buildSheetCutSvg,
  buildAlignmentTestHpgl,
  downloadTextFile,
  checkCutBounds,
  cutFileName,
  pageIdFor,
} from "../../utils/cutterUtils.js";
// ST-04 / ST-05: saved printer and cutter calibration
import { usePrinterProfile, useCutterProfile } from "../calibration/useCalibrationProfiles.js";
// ST-09: saved stock profiles (the stock loaded for this paper, and its editor)
import { useMediaStore } from "./useMediaProfiles.js";
import { StockProfileEditor } from "./StockProfileEditor.jsx";
import {
  SHEET_DEFAULT_GAP_MM,
  SHEET_DEFAULT_MARGIN_MM,
  activeMediaFor,
  cutterSpacingFor,
  describeMedia,
  profilesForSlot,
  setActiveMedia,
  slotFor,
  upsertMediaProfile,
} from "../../utils/mediaProfiles.js";

// One label of each size, for a test print: check sizes, scanning and cutting before real stock.
const TEST_LABELS = [
  ["t1", "light"],
  ["t1l", "light"],
  ["t2", "light"],
  ["t2x", "light"],
  ["t2l", "light"],
  ["t2m", "light"],
  ["t3", "light"],
  ["t4", "light"],
  ["tc", "light"],
  ["tp", "light"],
  ["tq", "light"],
  ["t2x", "dark"],
  ["t2x", "warning"],
];

const readPref = (key, fallback) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};
const writePref = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* preference only */
  }
};
import {
  buildPrintDocumentHtml,
  executePrintHtml,
  getPaperDimensions,
  renderPrintPdf,
  reservePrintWindow,
  rollPageName,
} from "../../utils/printUtils.js";

// Preview scale: pixels per millimetre at 100% zoom on screen. Printing uses ARTWORK_PX_PER_MM instead.
const SCREEN_PX_PER_MM = 3.78;
// Why an OS asset's count cannot be raised here. Shown as the visible line and as the disabled control's name.
const OS_ASSET_RAISE_REASON = "OS asset: use job history for a deliberate reprint";

/**
 * A stable React key for each queue line, in queue order. A key is the line's SKU and template plus how many
 * earlier lines have the same SKU and template. The quantity is left out on purpose: a count change keeps
 * the row, and its stepper, mounted. Nothing is stored; the keys are derived from the queue each time.
 * @param {Array<object>} queue
 * @returns {string[]} one key per queue entry
 */
export function queueRowKeys(queue) {
  const seen = new Map();
  return queue.map((entry) => {
    const base = JSON.stringify([entry?.item?.sku ?? "", entry?.templateId ?? ""]);
    const occurrence = seen.get(base) ?? 0;
    seen.set(base, occurrence + 1);
    return `${base}#${occurrence}`;
  });
}

export function PrintView({
  queue,
  setQueue,
  showToast,
  isPhone,
  settings,
  items = [],
  focusSection = null,
  onOpenLibrary,
}) {
  // ST-20: the header can ask for the job history or the scan check. Their sections are controlled so the request
  // can open them; a request for a section that is not on screen (no valid print job) says so.
  const [jobHistoryOpen, setJobHistoryOpen] = useState(false);
  const [scanCheckOpen, setScanCheckOpen] = useState(false);
  const [pendingSection, setPendingSection] = useState(null);
  const jobHistoryRef = useRef(null);
  const scanCheckRef = useRef(null);
  useEffect(() => {
    if (!focusSection) return;
    if (focusSection.id === PRINT_SECTIONS.JOB_HISTORY) setJobHistoryOpen(true);
    if (focusSection.id === PRINT_SECTIONS.SCAN_CHECK) setScanCheckOpen(true);
    setPendingSection(focusSection.id);
  }, [focusSection]);
  useEffect(() => {
    if (!pendingSection) return;
    if (pendingSection === PRINT_SECTIONS.SCAN_CHECK) {
      if (!scanCheckRef.current) {
        showToast?.("The scan check appears once a print job with labels is queued.");
        setPendingSection(null);
        return;
      }
      if (!scanCheckOpen) return;
      scanCheckRef.current.scrollIntoView({ block: "nearest" });
      scanCheckRef.current.querySelector("summary")?.focus();
      setPendingSection(null);
      return;
    }
    if (!jobHistoryRef.current || !jobHistoryOpen) return;
    jobHistoryRef.current.scrollIntoView({ block: "nearest" });
    jobHistoryRef.current.querySelector("summary")?.focus();
    setPendingSection(null);
  }, [pendingSection, jobHistoryOpen, scanCheckOpen, showToast]);
  const [paperSize, setPaperSize] = useState(() => settings?.paperSize || "A4"); // "A4" | "Letter" | "Roll"
  const [themeOverride, setThemeOverride] = useState("auto"); // "auto" | "dark" | "light" | "warning"
  // "auto" | "qr" | "barcode" | "none" - a fixed override until a picker is added.
  const codeOverride = "auto";
  const [showCutMarks, setShowCutMarks] = useState(false);
  const [sheetGap, setSheetGap] = useState(1.5); // mm
  const [sheetMargin, setSheetMargin] = useState(5); // mm
  const [previewPage, setPreviewPage] = useState(0);
  const [previewZoom, setPreviewZoom] = useState(0.7);
  // The queue list can be sorted for review without reordering the queue itself, so the printed
  // sheet keeps the order the operator built. { key: "queue" | "name" | "sku" | "template" | "size" | "qty" }
  const [queueSort, setQueueSort] = useState({ key: "queue", dir: "asc" });
  // Drag-to-pan on the sheet preview, and the zoom reset that recentres it.
  const canvasRef = useRef(null);
  const panStart = useRef(null);
  const [isPanning, setIsPanning] = useState(false);
  // Vinyl cutter sheets: registration marks, bleed and cut files
  const [cutterMode, setCutterModeState] = useState(() => readPref("babin_cutter_mode", "off") === "on");
  const [cutterCorner, setCutterCornerState] = useState(() => {
    const saved = readPref("babin_cutter_origin", "bottom-right");
    return ORIGIN_CORNERS[saved] ? saved : "bottom-right";
  });
  const setCutterMode = (on) => {
    setCutterModeState(on);
    writePref("babin_cutter_mode", on ? "on" : "off");
  };
  const setCutterCorner = (corner) => {
    setCutterCornerState(corner);
    writePref("babin_cutter_origin", corner);
  };

  const printRef = useRef(null);
  const dispatchLock = useRef(false);
  const [printing, setPrinting] = useState(false);
  const [dispatchError, setDispatchError] = useState("");
  // Errors stay where the action is (DESIGN_PLAN A8). Success is the only thing a toast says.
  const [cutError, setCutError] = useState("");
  const [bundleError, setBundleError] = useState("");
  const [stockError, setStockError] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  // ST-04 / ST-05: saved calibration (null = none saved, prints and cuts exactly as before)
  const printerProfile = usePrinterProfile(paperSize);
  const cutterProfile = useCutterProfile();
  // ST-11: the job history. A print is recorded before the dialog opens, and counts only once the operator confirms
  // the labels came out (see src/utils/jobHistory.js).
  const history = useJobHistory();
  const isElectron = Boolean(typeof window !== "undefined" && window.desktopPrint?.isElectron);
  // A reprint takes its queue from a saved job, so each label keeps its SKU and copy number. null when not reprinting.
  const [reprint, setReprint] = useState(null);
  const activeQueue = reprint ? reprint.queue : queue;

  // One plan for the preview, printing and cut files: every label, where it goes, and anything
  // that must be fixed first (see src/utils/jobPlanner.js).
  const [batch, setBatch] = useState(0);
  // A partly used first sheet (ST-08): null for fresh sheets.
  const [reuse, setReuse] = useState(null);
  const cutterOn = cutterMode && paperSize !== "Roll";
  // ST-09: the stock loaded for this paper (inkjet sheet, vinyl print-and-cut, or thermal roll).
  // Until the saved stock has loaded, the job plans exactly as it did before stock profiles existed.
  const { store: mediaStore, commit: commitMedia } = useMediaStore();
  const mediaSlotKey = slotFor(paperSize, cutterOn);
  const media = useMemo(
    () => (mediaStore ? activeMediaFor(mediaStore, mediaSlotKey) : null),
    [mediaStore, mediaSlotKey]
  );
  const mediaChoices = useMemo(
    () => (mediaStore ? profilesForSlot(mediaStore, mediaSlotKey) : []),
    [mediaStore, mediaSlotKey]
  );
  // A sheet stock sets the margin and gap a sheet starts with; the Sticker Gap slider can still change them.
  useEffect(() => {
    if (!media || paperSize === "Roll") return;
    setSheetGap(media.gapMm ?? SHEET_DEFAULT_GAP_MM);
    setSheetMargin(media.marginMm ?? SHEET_DEFAULT_MARGIN_MM);
  }, [media, paperSize]);
  const plan = useMemo(
    () =>
      planJob(activeQueue, {
        paperSize,
        sheetMargin,
        sheetGap,
        cutter: cutterOn ? cutterSpacingFor(settings, media) : null,
        media,
        settings,
        items,
        // A reprint is a sheet set of its own: it starts fresh, under the job id it reprints.
        batch: reprint ? 0 : batch,
        reuse: reprint ? null : reuse,
        jobId: reprint?.reprintJobId,
      }),
    [activeQueue, paperSize, sheetMargin, sheetGap, cutterOn, settings, items, batch, reuse, media, reprint]
  );
  const stickerList = plan.labels;
  const previewPages = plan.pages;

  // The queue list, sorted for review. The queue itself is never reordered, so the sheet packs in
  // the order the operator built and the +/- controls keep pointing at the right entry.
  const sortedQueue = useMemo(() => sortQueueEntries(queue, queueSort), [queue, queueSort]);

  // Drag-to-pan the sheet preview. Mouse drags move the canvas scroll position; touch keeps the
  // browser's native scrolling, which already pans this container.
  const beginPan = (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const el = canvasRef.current;
    if (!el) return;
    panStart.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    setIsPanning(true);
    if (el.setPointerCapture) el.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const movePan = (e) => {
    if (!panStart.current) return;
    const el = canvasRef.current;
    if (!el) return;
    el.scrollLeft = panStart.current.left - (e.clientX - panStart.current.x);
    el.scrollTop = panStart.current.top - (e.clientY - panStart.current.y);
  };
  const endPan = (e) => {
    if (!panStart.current) return;
    panStart.current = null;
    setIsPanning(false);
    const el = canvasRef.current;
    if (el?.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId);
  };
  // Back to the default zoom, with the sheet centred in the canvas.
  const resetPreview = () => {
    setPreviewZoom(0.7);
    requestAnimationFrame(() => {
      const el = canvasRef.current;
      if (!el) return;
      el.scrollLeft = Math.max(0, (el.scrollWidth - el.clientWidth) / 2);
      el.scrollTop = Math.max(0, (el.scrollHeight - el.clientHeight) / 2);
    });
  };

  // ST-11: what the history records for this plan: the geometry, the settings and profiles it prints with, and the
  // queue as printed. A change to any of them is a new revision, and never a repeat of a print already confirmed.
  const keysInfo = useMemo(() => labelKeysOfPlan(plan), [plan]);
  const geometryHash = useMemo(
    () => (plan.ok ? bundleGeometryHash(plan, { cutterOn, corner: cutterCorner, profile: cutterProfile }) : null),
    [plan, cutterOn, cutterCorner, cutterProfile]
  );
  const settingsHash = useMemo(() => sha256Hex(JSON.stringify(settings ?? {})), [settings]);
  const profilesUsed = useMemo(
    () => ({
      printer: printerProfile
        ? {
            id: printerProfile.id ?? null,
            name: printerProfile.name ?? null,
            version: printerProfile.version ?? null,
          }
        : null,
      cutter:
        cutterOn && cutterProfile ? { name: cutterProfile.name ?? null, version: cutterProfile.version ?? null } : null,
    }),
    [printerProfile, cutterProfile, cutterOn]
  );
  const planCtx = useMemo(
    () =>
      plan.ok && keysInfo.ok && geometryHash
        ? {
            plan,
            geometryHash,
            settingsHash,
            queue: activeQueue,
            cutter: cutterOn,
            parentJobId: reprint?.parentJobId ?? null,
            profiles: profilesUsed,
            keys: keysInfo.keys,
            allowLocalRepeat: !reprint,
          }
        : null,
    [plan, geometryHash, settingsHash, activeQueue, cutterOn, reprint, profilesUsed, keysInfo]
  );
  const historyReady = history.status === "ready";
  const readiness = useMemo(
    () => (historyReady && planCtx ? printReadiness(history.events, history.view, planCtx) : null),
    [historyReady, history.events, history.view, planCtx]
  );
  const canPrint = Boolean(planCtx) && historyReady && readiness?.ok === true && !printing;
  const repair = useMemo(() => {
    if (reprint) return null;
    try {
      const r = repairMixedSizeQueue(queue);
      return r.changed ? r : null;
    } catch {
      return null;
    }
  }, [queue, reprint]);
  const printBlockedReason = () => {
    if (printing) return "Preparing or sending the print job…";
    if (history.status === "error") return history.error;
    if (history.status !== "ready") return "The job history is still loading. Try again in a moment.";
    if (!plan.ok) return planBlockReason(plan);
    return keysInfo.errors[0] || readiness?.error || "This job cannot be recorded yet.";
  };
  // A reprint ends once the operator has confirmed all of its labels as printed.
  useEffect(() => {
    if (!reprint || !history.view) return;
    const job = history.view.jobs.find((j) => j.jobId === reprint.reprintJobId);
    if (job && job.counts.labels > 0 && job.counts.good === job.counts.labels) {
      setReprint(null);
      showToast(`Reprint ${reprint.reprintJobId} confirmed: ${job.counts.good} labels printed.`);
    }
  }, [reprint, history.view, showToast]);

  // ST-09: choose the stock for this paper, or save an edit to a stock. Errors are shown, never silent.
  const chooseStock = (id) => {
    if (!mediaStore) return;
    setStockError("");
    try {
      commitMedia(setActiveMedia(mediaStore, mediaSlotKey, id)).catch(() =>
        setStockError("Could not save the stock choice.")
      );
    } catch (err) {
      setStockError(err.message);
    }
  };
  const saveStock = (profile) => {
    if (!mediaStore) return;
    setStockError("");
    try {
      commitMedia(upsertMediaProfile(mediaStore, profile, true))
        .then(() => showToast(`Saved stock: ${profile.name}`))
        .catch(() => setStockError("Could not save the stock profile."));
    } catch (err) {
      setStockError(err.message);
    }
  };

  // Paper Dimensions
  // A trimmed piece prints on paper of its own size.
  const paperDims = useMemo(() => {
    const dims = getPaperDimensions(paperSize, stickerList[0]?.templateId);
    return paperSize === "Roll" ? dims : { ...dims, w: plan.pageW, h: plan.pageH };
  }, [paperSize, stickerList, plan.pageW, plan.pageH]);
  const sheetDims = getPaperDimensions(paperSize === "Roll" ? "A4" : paperSize);

  // Marks the queue lines behind a duplicate as deliberate copies.
  const markAsCopies = (entryIndexes) => {
    setQueue(queue.map((q, i) => (entryIndexes.includes(i) ? { ...q, copies: true } : q)));
    showToast("Marked as deliberate copies");
  };

  const totalPages = Math.max(1, previewPages.length);
  const activePageIdx = Math.min(previewPage, totalPages - 1);
  const currentPage = previewPages[activePageIdx];

  // One placed label on a sheet, in px (k = px per mm).
  const renderPlaced = (placed, key, k) => (
    <PlacedSticker
      key={key}
      placed={placed}
      k={k}
      bleed={cutterMode ? cutterSpacingFor(settings, media).bleed : 0}
      entry={placed.entry}
      theme={themeOverride !== "auto" ? themeOverride : placed.entry.options?.theme || "light"}
      codeType={codeOverride !== "auto" ? codeOverride : placed.entry.options?.codeType || "qr"}
      logoPlacement={placed.entry.options?.logoPlacement || settings?.logoPlacement || "left"}
      fontScale={placed.entry.options?.fontScale || settings?.fontScale || "standard"}
      showCutMarks={showCutMarks && !cutterMode}
      outline={!cutterMode}
      settings={settings}
    />
  );

  const cutPages = () =>
    previewPages.map((page) => ({
      items: page.items.map((pl) => ({
        x: pl.x,
        y: pl.y,
        w: pl.w,
        h: pl.h,
        templateId: pl.t.id,
        labelH: pl.t.h,
      })),
    }));
  const downloadCutFiles = (kind) => {
    setCutError("");
    const pages = cutPages();
    if (!pages.length || !pages[0].items.length) {
      setCutError("Add stickers to the queue first.");
      return;
    }
    if (!plan.ok) {
      setCutError(planBlockReason(plan));
      return;
    }
    // ST-05: cut with the saved cutter profile, refuse cuts off the page or on a mark, and give the
    // .plt and .svg for one sheet the same job and page id in their names (the planner's job id).
    const opts = {
      pageW: paperDims.w,
      pageH: paperDims.h,
      corner: cutterCorner,
      profile: cutterProfile,
    };
    try {
      const failed = pages.map((page) => checkCutBounds(page, opts)).findIndex((r) => !r.ok);
      if (failed >= 0) {
        const first = checkCutBounds(pages[failed], opts).errors[0];
        setCutError(`Cut files not saved. Sheet ${failed + 1}: ${first}`);
        return;
      }
    } catch (err) {
      setCutError(`Cut files not saved: ${err.message}`);
      return;
    }
    const jobId = plan.jobId;
    pages.forEach((page, i) => {
      const pageId = pageIdFor(jobId, i + 1);
      const name = cutFileName(jobId, pageId, kind);
      if (kind === "svg") downloadTextFile(name, buildSheetCutSvg(page, { ...opts, jobId, pageId }), "image/svg+xml");
      else downloadTextFile(name, buildSheetHpgl(page, opts), "application/octet-stream");
    });
    showToast(`${pages.length} cut ${pages.length === 1 ? "file" : "files"} saved, one per sheet`);
  };
  const addTestLabels = () => {
    setQueue([
      ...queue,
      ...TEST_LABELS.map(([templateId, theme]) => {
        const t = TEMPLATES[templateId];
        return {
          templateId,
          qty: 1,
          item: { sku: `TEST-${t.w}X${t.h}`, name: `Test label ${t.size}`, category: "Camera" },
          options: { theme, codeType: "qr" },
        };
      }),
    ]);
    showToast("Test labels added: one of each size, plus a black and a yellow 51 x 25");
  };

  // The print document for the labels on the sheet. A PDF is written without the print dialog and without auto-close.
  const printDocument = ({ forPdf = false } = {}) =>
    buildPrintDocumentHtml({
      contentHtml: printRef.current?.innerHTML ?? "",
      paperSize,
      paperDims,
      sheetMargin,
      title: `Print Stickers - ${settings?.brand || "Babin Rentals"} (${stickerList.length} Labels)`,
      brandName: settings?.brand || "Babin Rentals",
      autoClose: !forPdf,
      suppressWindowPrint: forPdf || isElectron,
      rollTemplateIds: stickerList.map((entry) => entry.templateId),
      calibration: printerProfile, // ST-04: active printer profile for this paper, or none
    });

  // Print function. The labels are recorded as sent to the printer before the dialog opens, so a crash cannot lose the
  // print. Nothing counts as printed until the operator confirms it in the job history.
  const handlePrint = async () => {
    if (dispatchLock.current) return;
    if (!canPrint || !printRef.current) {
      setDispatchError(!canPrint ? printBlockedReason() : "Print contents not ready yet. Try again.");
      return;
    }
    dispatchLock.current = true;
    setPrinting(true);
    setDispatchError("");
    let reservedWin = null,
      recorded = null,
      html;
    try {
      // Capture the exact artwork synchronously before awaiting storage; never print a changed selection.
      html = printDocument();
      if (!html || !printRef.current.innerHTML.trim()) throw Error("Print contents are empty.");
      reservedWin = reservePrintWindow();
      recorded = await history.recordAll((view) => printDrafts(view, planCtx));
      if (!recorded.ok) {
        reservedWin?.close?.();
        throw Error(recorded.errors[0]);
      }
      const res = await executePrintHtml(html, `Print Stickers - ${settings?.brand || "Babin Rentals"}`, reservedWin);
      if (res.ok && !res.cancelled) {
        showToast("Sent to the printer. Confirm the labels in Job history once they are out.");
        return;
      }
      reservedWin?.close?.();
      const ended = await history.recordAll(() =>
        printEndDrafts(
          plan.jobId,
          recorded.result.revisionId,
          planCtx.keys,
          res.cancelled ? "print_cancelled" : "print_failed"
        )
      );
      if (!ended.ok)
        throw Error(`Printer did not report success, and history could not record the result: ${ended.errors[0]}`);
      if (res.cancelled) {
        showToast("Print cancelled. Nothing was counted.");
        return;
      }
      throw Error(res.error || "Failed to launch print dialog. Check your printer and try again.");
    } catch (error) {
      reservedWin?.close?.();
      // Shown inline in the action bar (print-block-reason), where the operator is looking.
      setDispatchError(error?.message || "Print could not be started.");
    } finally {
      dispatchLock.current = false;
      setPrinting(false);
    }
  };

  // ST-11: the job bundle for this job, saved as one zip: the print-ready PDF, the cut files, a README and a manifest.
  // Only the desktop app makes the PDF, so the export is offered there. The revision is recorded first, and the zip's
  // checksum once it is saved.
  const exportJobBundle = async () => {
    setBundleError("");
    if (!canPrint) {
      setBundleError(printBlockedReason());
      return;
    }
    if (!printRef.current) {
      setBundleError("Print contents not ready yet, please wait a moment.");
      return;
    }
    const recorded = await history.recordAll((view) => exportDrafts(view, planCtx));
    if (!recorded.ok) {
      setBundleError(recorded.errors[0]);
      return;
    }
    const { revisionId, number } = recorded.result;
    const pdf = await renderPrintPdf(printDocument({ forPdf: true }), `Babin job ${plan.jobId}`);
    if (!pdf.ok) {
      setBundleError(pdf.error);
      return;
    }
    const sheetEls = Array.from(
      printRef.current.querySelectorAll(paperSize === "Roll" ? ".roll-label" : ".page-sheet")
    );
    const artworkPages = readArtworkPages(sheetEls, {
      k: ARTWORK_PX_PER_MM,
      bleedMm: cutterMode ? cutterSpacingFor(settings, media).bleed : 0, // the bleed the labels are drawn with
    });
    const built = buildJobBundle({
      plan,
      revision: number,
      pdfBytes: pdf.bytes,
      artworkPages,
      cutterOn,
      corner: cutterCorner,
      profile: cutterProfile,
      printer: printerProfile,
      createdAt: new Date().toISOString(),
    });
    if (!built.ok) {
      setBundleError(`The job bundle was not made: ${built.errors[0]}`);
      return;
    }
    downloadBytesFile(built.zipName, built.zip, "application/zip");
    const saved = await history.recordAll(() =>
      bundleDrafts(plan.jobId, revisionId, {
        name: built.zipName,
        sha256: sha256Hex(built.zip),
        bytes: built.zip.length,
      })
    );
    if (saved.ok) showToast(`Job bundle saved: ${built.zipName}`);
    else setBundleError(`Job bundle saved, but its record was not kept: ${saved.errors[0]}`);
  };

  // ST-11: a reprint is started from the job history. Its queue is the saved one, so the labels keep their numbers.
  const startReprint = (result) => {
    setReprint(result);
    setPreviewPage(0);
    showToast(
      `Reprint ready: ${result.keys.length} label${result.keys.length === 1 ? "" : "s"}. Check the sheet, then print.`
    );
  };
  const cancelReprint = () => {
    setReprint(null);
    setPreviewPage(0);
    showToast("Reprint cancelled. The labels stay spoiled in the job history.");
  };

  // The sheet and roll preview: one scale for every label and sheet, from the zoom and the band.
  const previewScale = SCREEN_PX_PER_MM * previewZoom * (isPhone ? 0.45 : 1);
  const queueLabelCount = queue.reduce((n, entry) => n + (parseInt(entry.qty, 10) || 1), 0);
  const cutBlockReason =
    stickerList.length === 0 ? "Add stickers to the queue first." : plan.ok ? "" : planBlockReason(plan);
  const hasOutputs = (isElectron && stickerList.length > 0) || (cutterMode && paperSize !== "Roll");
  const queueMenuItems = [
    { id: "test-labels", label: "Test labels", icon: FlaskConical, onSelect: addTestLabels },
    ...(queue.length > 0
      ? [{ id: "clear-queue", label: "Clear queue", icon: Trash2, danger: true, onSelect: () => setConfirmClear(true) }]
      : []),
  ];
  const confirmClearQueue = () => {
    setConfirmClear(false);
    setQueue([]);
    showToast("Print queue cleared");
  };
  // The queue rows are keyed by queueRowKeys. Each change looks its line up in the latest queue, not in the
  // queue this render saw, so a line removed in the meantime is not written back.
  const removeQueueRow = (rowKey) =>
    setQueue((prev) => {
      const i = queueRowKeys(prev).indexOf(rowKey);
      return i < 0 ? prev : prev.filter((_, j) => j !== i);
    });
  // One quantity change from the queue row. Going below one removes the line; raising a count of an
  // un-numbered line asks for copies of the same label (the same rule as before).
  const setQueueQty = (rowKey, next) => {
    setQueue((prev) => {
      const i = queueRowKeys(prev).indexOf(rowKey);
      if (i < 0) return prev;
      if (next < 1) return prev.filter((_, j) => j !== i);
      const entry = prev[i];
      const qty = parseInt(entry.qty, 10) || 1;
      if (next > qty) {
        const copies = entry.copies || !entry.sequenceConfig?.enabled;
        return prev.map((q, j) => (j === i ? { ...q, qty: next, copies } : q));
      }
      return prev.map((q, j) => (j === i ? { ...q, qty: next } : q));
    });
  };
  const queueKeys = queueRowKeys(queue);

  return (
    <div className="studio-workspace" data-testid="print-workspace">
      <aside className="studio-controls" data-testid="print-controls" aria-label="Print controls">
        <div data-testid="print-scroll-area" className="studio-controls-scroll">
          <div className="prt-rail">
            {/* 1. Job status: the verdict and every problem come first, so blockers are seen before scrolling */}
            <section className="ui-card prt-card" aria-labelledby="print-status-title">
              <div className="ui-card-head">
                <h2 className="ui-card-title" id="print-status-title">
                  Job status
                </h2>
              </div>
              <div className="prt-body">
                {stickerList.length === 0 ? (
                  <StatusChip tone="gray">Nothing in the queue yet</StatusChip>
                ) : (
                  <PreflightPanel
                    plan={plan}
                    batch={batch}
                    setBatch={setBatch}
                    onMarkCopies={reprint ? null : markAsCopies}
                    media={media}
                  />
                )}
                <AwaitingPrints history={history} showToast={showToast} />
                {history.status === "error" && (
                  <InlineAlert tone="error">
                    {history.error} Printing is paused until the job history can be read.
                  </InlineAlert>
                )}
                {blackOnThermal(
                  paperSize,
                  themeOverride !== "auto" ? [themeOverride] : queue.map((e) => e.options?.theme || "light")
                ) && (
                  <InlineAlert tone="warn" title="Black stickers: print on the A4 printer.">
                    A thermal roll prints a full black fill patchy and wears the print head.
                  </InlineAlert>
                )}
                {paperSize === "Roll" && !plan.ok && !reprint && (
                  <Button
                    variant="secondary"
                    block
                    onClick={() => {
                      setPaperSize("A4");
                      setPreviewPage(0);
                    }}
                  >
                    Use A4 sheet instead
                  </Button>
                )}
              </div>
            </section>

            {/* 2. Preview bar: pages and zoom for the sheet beside it */}
            <div className="prt-previewbar" role="group" aria-label="Preview pages and zoom">
              <div className="prt-pager">
                <span className="prt-pager-text">
                  {paperSize === "Roll"
                    ? `Label ${activePageIdx + 1} of ${totalPages}`
                    : `Page ${activePageIdx + 1} of ${totalPages}`}
                </span>
                <IconButton
                  variant="secondary"
                  ariaLabel="Previous page"
                  disabled={activePageIdx === 0}
                  onClick={() => setPreviewPage((p) => Math.max(0, p - 1))}
                >
                  <ChevronLeft size={16} aria-hidden="true" focusable="false" />
                </IconButton>
                <IconButton
                  variant="secondary"
                  ariaLabel="Next page"
                  disabled={activePageIdx >= totalPages - 1}
                  onClick={() => setPreviewPage((p) => Math.min(totalPages - 1, p + 1))}
                >
                  <ChevronRight size={16} aria-hidden="true" focusable="false" />
                </IconButton>
              </div>
              <div className="prt-zoom">
                <IconButton
                  variant="secondary"
                  ariaLabel="Zoom out"
                  onClick={() => setPreviewZoom((z) => Math.max(0.6, z - 0.15))}
                >
                  <ZoomOut size={16} aria-hidden="true" focusable="false" />
                </IconButton>
                <span className="prt-zoom-value">{Math.round(previewZoom * 100)}%</span>
                <IconButton
                  variant="secondary"
                  ariaLabel="Zoom in"
                  onClick={() => setPreviewZoom((z) => Math.min(2.0, z + 0.15))}
                >
                  <ZoomIn size={16} aria-hidden="true" focusable="false" />
                </IconButton>
                <IconButton variant="secondary" ariaLabel="Reset zoom and centre the sheet" onClick={resetPreview}>
                  <RotateCcw size={16} aria-hidden="true" focusable="false" />
                </IconButton>
              </div>
            </div>

            {/* 3. Queue */}
            <section className="ui-card prt-card" aria-labelledby="print-queue-title">
              <div className="ui-card-head">
                <div className="prt-headtext">
                  <h2 className="ui-card-title" id="print-queue-title">
                    {reprint ? "Reprint" : "Print Queue"} ({stickerList.length} Labels)
                  </h2>
                  <span className="prt-count">{queue.length} equipment entries queued</span>
                </div>
                <Menu label="Queue actions" variant="secondary" align="right" items={queueMenuItems} />
              </div>
              <div className="prt-queue">
                {/* Sort view: review order only. The sheet still packs in queue order. */}
                {!reprint && queue.length > 1 && (
                  <div className="prt-sort">
                    <Select
                      id="queueSortKey"
                      label="Sort view"
                      value={queueSort.key}
                      onChange={(key) => setQueueSort((s) => ({ ...s, key }))}
                      options={[
                        { value: "queue", label: "Queue order" },
                        { value: "name", label: "Item" },
                        { value: "sku", label: "SKU" },
                        { value: "template", label: "Template" },
                        { value: "size", label: "Size" },
                        { value: "qty", label: "Qty" },
                      ]}
                    />
                    <IconButton
                      variant="secondary"
                      ariaLabel={queueSort.dir === "asc" ? "Sort ascending" : "Sort descending"}
                      title={queueSort.dir === "asc" ? "Ascending" : "Descending"}
                      disabled={queueSort.key === "queue"}
                      onClick={() => setQueueSort((s) => ({ ...s, dir: s.dir === "asc" ? "desc" : "asc" }))}
                    >
                      {queueSort.dir === "asc" ? (
                        <ArrowUp size={16} aria-hidden="true" focusable="false" />
                      ) : (
                        <ArrowDown size={16} aria-hidden="true" focusable="false" />
                      )}
                    </IconButton>
                  </div>
                )}
                {reprint ? (
                  <ReprintNotice reprint={reprint} onCancel={cancelReprint} />
                ) : queue.length === 0 ? (
                  <EmptyState
                    icon={Printer}
                    title="Your print queue is empty."
                    actions={
                      <>
                        {onOpenLibrary && (
                          <Button variant="secondary" onClick={onOpenLibrary}>
                            Go to Library
                          </Button>
                        )}
                        <Button variant="secondary" onClick={addTestLabels}>
                          Add test labels
                        </Button>
                      </>
                    }
                  >
                    Go to <strong>Library</strong> or <strong>Designer</strong> to add stickers here.
                  </EmptyState>
                ) : (
                  sortedQueue.map(({ entry, idx }) => {
                    const rowKey = queueKeys[idx];
                    const t = TEMPLATES[resolveTemplateId(entry.templateId)] || TEMPLATES.t3;
                    const qty = parseInt(entry.qty, 10) || 1;
                    const locked = Boolean(entry.item?.osUnitId);
                    const label = entry.item?.name || entry.item?.sku || "this item";
                    return (
                      <div key={rowKey} className="ui-rowcard prt-row">
                        <div className="prt-rowmain">
                          <p className="prt-name" title={entry.item?.name}>
                            {entry.item?.name}
                          </p>
                          <div className="prt-sub">
                            <span className="prt-sku">{entry.item?.sku}</span>
                            <StatusChip tone="dim" icon={Tag}>
                              {t.name} ({t.size})
                            </StatusChip>
                          </div>
                          {locked && (
                            <span className="prt-lock">
                              <Lock size={14} aria-hidden="true" focusable="false" />
                              {OS_ASSET_RAISE_REASON}
                            </span>
                          )}
                        </div>
                        <div className="prt-rowactions">
                          {locked ? (
                            // An OS asset's count is fixed: it can be lowered, and the raise is named by the reason.
                            <div className="prt-locked-qty">
                              <IconButton
                                variant="secondary"
                                ariaLabel={`Decrease quantity of ${label}`}
                                onClick={() => setQueueQty(rowKey, qty - 1)}
                              >
                                <Minus size={16} aria-hidden="true" focusable="false" />
                              </IconButton>
                              <span className="prt-qty-value">{qty}</span>
                              <IconButton
                                variant="secondary"
                                ariaLabel={OS_ASSET_RAISE_REASON}
                                title={OS_ASSET_RAISE_REASON}
                                disabled
                              >
                                <Plus size={16} aria-hidden="true" focusable="false" />
                              </IconButton>
                            </div>
                          ) : (
                            <QuantityStepper
                              value={qty}
                              min={0}
                              label={label}
                              onChange={(next) => setQueueQty(rowKey, next)}
                            />
                          )}
                          <IconButton
                            variant="ghost"
                            ariaLabel={`Remove ${label} from queue`}
                            title="Remove from queue"
                            onClick={() => removeQueueRow(rowKey)}
                          >
                            <X size={16} aria-hidden="true" focusable="false" />
                          </IconButton>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* 4. Sheet setup: paper and stock, layout, used areas */}
            <section className="ui-card prt-card" aria-labelledby="print-sheet-title">
              <div className="ui-card-head">
                <h2 className="ui-card-title" id="print-sheet-title">
                  Sheet setup
                </h2>
              </div>
              <div className="prt-body">
                <h3 className="prt-subhead">Paper & stock</h3>
                {stockError && (
                  <InlineAlert tone="error" onDismiss={() => setStockError("")}>
                    {stockError}
                  </InlineAlert>
                )}
                <Select
                  id="paperFormatSelect"
                  label="Paper Format"
                  value={paperSize}
                  onChange={setPaperSize}
                  disabled={Boolean(reprint)}
                  options={[
                    { value: "A4", label: "A4 Sheet (Sheet Packing)" },
                    { value: "Letter", label: "US Letter Sheet" },
                    { value: "Roll", label: "Thermal Roll (1 Label/Page)" },
                  ]}
                />
                <StockProfileEditor media={media} profiles={mediaChoices} onChoose={chooseStock} onSave={saveStock} />
                <Select
                  id="themeOverrideSelect"
                  label="Visual Theme Override"
                  value={themeOverride}
                  onChange={setThemeOverride}
                  options={[
                    { value: "auto", label: "Per-item Theme" },
                    { value: "dark", label: "Force Black" },
                    { value: "light", label: "Force White" },
                    { value: "warning", label: "Force Yellow (hazard)" },
                  ]}
                />

                {paperSize !== "Roll" && (
                  <>
                    <h3 className="prt-subhead">Layout</h3>
                    <div className="prt-stack">
                      <div className="prt-range-head">
                        <label htmlFor="stickerGapSlider" className="prt-label">
                          Sticker Gap
                        </label>
                        <output htmlFor="stickerGapSlider" className="prt-count">
                          {sheetGap} mm
                        </output>
                      </div>
                      <input
                        id="stickerGapSlider"
                        className="prt-range"
                        type="range"
                        min="0"
                        max="5"
                        step="0.5"
                        value={sheetGap}
                        aria-valuetext={`${sheetGap} mm`}
                        onChange={(e) => setSheetGap(parseFloat(e.target.value))}
                      />
                    </div>
                    <div className="prt-stack">
                      <span id="cropCutMarksLabel" className="prt-label">
                        Crop Cut Marks
                      </span>
                      <Button
                        variant="secondary"
                        className="prt-toggle"
                        aria-pressed={showCutMarks}
                        aria-labelledby="cropCutMarksLabel"
                        onClick={() => setShowCutMarks(!showCutMarks)}
                        leftIcon={<Scissors size={16} />}
                      >
                        {showCutMarks ? "Cut Guides ON" : "Cut Guides OFF"}
                      </Button>
                    </div>
                  </>
                )}

                {paperSize !== "Roll" && !reprint && (
                  <details className="prt-subdisclosure" open={Boolean(reuse)}>
                    <summary>Used areas</summary>
                    <div className="prt-disclosure-body">
                      <SheetReuseEditor
                        value={reuse}
                        onChange={setReuse}
                        pageW={sheetDims.w}
                        pageH={sheetDims.h}
                        paperSize={paperSize}
                        showToast={showToast}
                      />
                    </div>
                  </details>
                )}
              </div>
            </section>

            {/* 5. Vinyl cutter: open while the cutter sheet is on */}
            {paperSize !== "Roll" && (
              <details className="ui-card prt-disclosure" id="vinyl-cutter" open={cutterMode}>
                <summary>Vinyl cutter</summary>
                <div className="prt-disclosure-body">
                  <Button
                    variant="secondary"
                    className="prt-toggle"
                    aria-pressed={cutterMode}
                    disabled={Boolean(reprint)}
                    onClick={() => setCutterMode(!cutterMode)}
                    leftIcon={<Scissors size={16} />}
                  >
                    {cutterMode ? "Vinyl cutter sheet: marks ON" : "Vinyl cutter sheet: marks OFF"}
                  </Button>
                  {cutterMode ? (
                    <>
                      <Select
                        id="cutter-origin"
                        label="Cutter origin mark"
                        value={cutterCorner}
                        onChange={setCutterCorner}
                        options={Object.entries(ORIGIN_CORNERS).map(([key, label]) => ({ value: key, label }))}
                      />
                      <details className="prt-subdisclosure prt-howto">
                        <summary>How to print and cut</summary>
                        <div className="prt-disclosure-body">
                          <ol>
                            <li>
                              Print the sheet at 100% (Actual size, no scaling). The ruler at the bottom must measure
                              100 mm.
                            </li>
                            <li>Load the sheet straight, with the edge named in the origin setting going in first.</li>
                            <li>
                              On the cutter, press Pause, move the blade with the arrow keys until its tip sits on the
                              centre of the ORIGIN mark, and set the origin.
                            </li>
                            <li>
                              First time only: send the alignment test with low force. Its two short cuts should lie on
                              the X and Y arms of the ORIGIN mark. If not, change the origin setting.
                            </li>
                            <li>
                              Press Test on a spare corner to set the force so the blade cuts the sticker but not the
                              backing, then send the cut file for that sheet.
                            </li>
                          </ol>
                        </div>
                      </details>
                    </>
                  ) : (
                    <p className="prt-mute">
                      Turn this on to set the cutter origin and make cut files. They are listed under Outputs.
                    </p>
                  )}
                </div>
              </details>
            )}

            {/* 6. Outputs: the job bundle, cut files and the alignment test, each with its reason when blocked */}
            <section className="ui-card prt-card" aria-labelledby="print-outputs-title">
              <div className="ui-card-head">
                <h2 className="ui-card-title" id="print-outputs-title">
                  Outputs
                </h2>
              </div>
              <div className="prt-body prt-outputs">
                {isElectron && stickerList.length > 0 && (
                  <>
                    <Button
                      variant="secondary"
                      leftIcon={<Download size={16} />}
                      disabled={!canPrint}
                      title={
                        canPrint ? "Save the print PDF, the cut files and a manifest as one zip" : printBlockedReason()
                      }
                      onClick={exportJobBundle}
                    >
                      Save job bundle (.zip)
                    </Button>
                    {!canPrint && <p className="prt-reason">{printBlockedReason()}</p>}
                  </>
                )}
                {bundleError && (
                  <InlineAlert tone="error" onDismiss={() => setBundleError("")}>
                    {bundleError}
                  </InlineAlert>
                )}
                {cutterMode && paperSize !== "Roll" && (
                  <>
                    <div className="prt-pair">
                      <Button
                        variant="secondary"
                        leftIcon={<Download size={16} />}
                        disabled={Boolean(cutBlockReason)}
                        onClick={() => downloadCutFiles("plt")}
                      >
                        Cut file (.plt)
                      </Button>
                      <Button
                        variant="secondary"
                        leftIcon={<Download size={16} />}
                        disabled={Boolean(cutBlockReason)}
                        onClick={() => downloadCutFiles("svg")}
                      >
                        Cut file (.svg)
                      </Button>
                    </div>
                    {cutBlockReason && <p className="prt-reason">{cutBlockReason}</p>}
                    <Button
                      variant="secondary"
                      leftIcon={<Download size={16} />}
                      onClick={() =>
                        downloadTextFile(
                          "babin-cutter-alignment-test.plt",
                          buildAlignmentTestHpgl(cutterProfile),
                          "application/octet-stream"
                        )
                      }
                    >
                      Alignment test (.plt)
                    </Button>
                    {cutError && (
                      <InlineAlert tone="error" onDismiss={() => setCutError("")}>
                        {cutError}
                      </InlineAlert>
                    )}
                  </>
                )}
                {!hasOutputs && (
                  <p className="prt-mute">Job bundles and cut files appear here once the queue has labels.</p>
                )}
              </div>
            </section>

            {/* 7. Job history (ST-11): totals, the steps on each job, and reprints */}
            <details
              ref={jobHistoryRef}
              id="job-history"
              className="ui-card prt-disclosure"
              open={jobHistoryOpen}
              onToggle={(e) => setJobHistoryOpen(e.currentTarget.open)}
            >
              <summary>Job history</summary>
              <div className="prt-disclosure-body">
                <div className="prt-scroll">
                  <JobHistoryPanel
                    history={history}
                    showToast={showToast}
                    paperSize={paperSize}
                    cutterOn={cutterOn}
                    reprintBlocked={Boolean(reprint)}
                    onStartReprint={startReprint}
                  />
                </div>
              </div>
            </details>

            {/* 8. Scan check (ST-03): a new job gets a new check (key) */}
            {plan.ok && plan.manifest.expected.length > 0 && (
              <details
                ref={scanCheckRef}
                id="scan-check"
                className="ui-card prt-disclosure"
                open={scanCheckOpen}
                onToggle={(e) => setScanCheckOpen(e.currentTarget.open)}
              >
                <summary>Scan check after printing</summary>
                <div className="prt-disclosure-body">
                  <ScanCheck key={plan.jobId} manifest={plan.manifest} />
                </div>
              </details>
            )}
          </div>
        </div>

        {/* Fixed primary action; diagnostics above it scroll independently. */}
        <div data-testid="print-action-bar" className="ui-actionbar prt-actionbar">
          {(!canPrint || dispatchError) &&
            (dispatchError ? (
              <InlineAlert
                id="print-block-reason"
                data-testid="print-block-reason"
                tone="error"
                onDismiss={() => setDispatchError("")}
              >
                {dispatchError}
              </InlineAlert>
            ) : (
              <p id="print-block-reason" role="status" data-testid="print-block-reason" className="prt-reason">
                {!stickerList.length ? "Add stickers to the queue first." : printBlockedReason()}
              </p>
            ))}
          {repair && (
            <Button
              variant="secondary"
              block
              data-testid="repair-mixed-sizes"
              onClick={() => {
                setQueue(repair.queue);
                setDispatchError("");
                showToast("Mixed sizes prepared with separate physical label identities.");
              }}
            >
              Prepare existing mixed sizes ({repair.changed} lines)
            </Button>
          )}
          {canPrint && readiness?.warnings?.length > 0 && (
            <InlineAlert tone="warn" role="status" data-testid="already-printed-warning">
              {readiness.warnings.length} selected sticker(s) were already printed. You can print them again; the
              earlier history is kept.
            </InlineAlert>
          )}
          <Button
            tall
            block
            className="prt-primary"
            data-testid="primary-print-button"
            onClick={handlePrint}
            disabled={!canPrint}
            loading={printing}
            leftIcon={<Printer size={18} />}
            aria-describedby="print-block-reason"
            title={canPrint ? undefined : printBlockedReason()}
          >
            {printing
              ? "Preparing print…"
              : `Print ${stickerList.length} Stickers (${totalPages} ${paperSize === "Roll" ? "Labels" : "Pages"})`}
          </Button>
        </div>
      </aside>

      {/* Left: Print Sheet & Roll Visual Preview */}
      <section className="studio-preview" data-testid="print-preview" aria-label="Print preview">
        <div className="studio-preview-head">
          <span>Print preview</span>
          <span>
            {paperSize === "Roll" ? "Thermal roll" : `${paperSize} sheet`} · {stickerList.length} labels
          </span>
        </div>
        {/* Visual Sheet Canvas */}
        {/* Native scrolling covers touch and keyboard; mouse drag is an extra convenience. */}
        {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
        <div
          ref={canvasRef}
          className="studio-preview-scroll prt-canvas"
          data-panning={isPanning ? "true" : "false"}
          onPointerDown={beginPan}
          onPointerMove={movePan}
          onPointerUp={endPan}
          onPointerCancel={endPan}
          onDragStart={(e) => e.preventDefault()}
          title="Drag to pan the sheet"
        >
          {stickerList.length === 0 ? (
            <p className="prt-stage-empty">No stickers to display</p>
          ) : paperSize === "Roll" ? (
            // Continuous Roll Single Label Preview: sized by the screen scale, not by a transform
            <div className="prt-roll">
              {currentPage?.items?.[0] && (
                <StickerRender
                  templateId={currentPage.items[0].entry.templateId}
                  item={currentPage.items[0].entry.item}
                  scale={previewScale * 1.5}
                  theme={
                    themeOverride !== "auto" ? themeOverride : currentPage.items[0].entry.options?.theme || "light"
                  }
                  codeType={
                    codeOverride !== "auto" ? codeOverride : currentPage.items[0].entry.options?.codeType || "qr"
                  }
                  logoPlacement={currentPage.items[0].entry.options?.logoPlacement || settings?.logoPlacement || "left"}
                  fontScale={currentPage.items[0].entry.options?.fontScale || settings?.fontScale || "standard"}
                  showCutMarks={showCutMarks}
                  settings={settings}
                />
              )}
            </div>
          ) : (
            // A4 / Letter Sheet Preview
            <div
              className="prt-sheet"
              style={{ width: paperDims.w * previewScale, height: paperDims.h * previewScale }}
            >
              {activePageIdx === 0 &&
                plan.usedAreas.map((r, i) => (
                  <div
                    key={`used${i}`}
                    className="prt-used"
                    title="Already used"
                    style={{
                      left: r.x * previewScale,
                      top: r.y * previewScale,
                      width: r.w * previewScale,
                      height: r.h * previewScale,
                    }}
                  />
                ))}
              {currentPage?.items?.map((placed, pIdx) => renderPlaced(placed, pIdx, previewScale))}
              {cutterMode && (
                <CutterMarks
                  pageW={paperDims.w}
                  pageH={paperDims.h}
                  corner={cutterCorner}
                  width={paperDims.w * previewScale}
                  height={paperDims.h * previewScale}
                  sheetNo={activePageIdx + 1}
                  sheetCount={totalPages}
                  cutLines={(currentPage?.items || []).map((pl) => ({
                    x: pl.x,
                    y: pl.y,
                    w: pl.w,
                    h: pl.h,
                    templateId: pl.t.id,
                    labelH: pl.t.h,
                  }))}
                />
              )}
            </div>
          )}
        </div>
      </section>

      {/* Offscreen Staging Container Rendered for Printing Extraction */}
      <div
        style={{
          position: "fixed",
          left: -99999,
          top: -99999,
          pointerEvents: "none",
          opacity: 0,
        }}
      >
        <div ref={printRef}>
          {previewPages.map((page, pIdx) => {
            if (paperSize === "Roll") {
              const item = page.items[0];
              if (!item) return null;
              return (
                <div
                  key={pIdx}
                  className="roll-label"
                  data-sku={item.entry.sku}
                  data-template-id={item.t.id}
                  style={{ page: rollPageName(item.entry.templateId) }}
                >
                  <StickerRender
                    templateId={item.entry.templateId}
                    item={item.entry.item}
                    scale={ARTWORK_PX_PER_MM} // 96 DPI exact conversion
                    theme={themeOverride !== "auto" ? themeOverride : item.entry.options?.theme || "light"}
                    codeType={codeOverride !== "auto" ? codeOverride : item.entry.options?.codeType || "qr"}
                    logoPlacement={item.entry.options?.logoPlacement || settings?.logoPlacement || "left"}
                    fontScale={item.entry.options?.fontScale || settings?.fontScale || "standard"}
                    showCutMarks={showCutMarks}
                    settings={settings}
                  />
                </div>
              );
            }

            return (
              <div key={pIdx} className="page-sheet" style={{ padding: 0 }}>
                {page.items.map((placed, itemIdx) => renderPlaced(placed, itemIdx, ARTWORK_PX_PER_MM))}
                {cutterMode && (
                  <CutterMarks
                    pageW={paperDims.w}
                    pageH={paperDims.h}
                    corner={cutterCorner}
                    width={`${paperDims.w}mm`}
                    height={`${paperDims.h}mm`}
                    sheetNo={pIdx + 1}
                    sheetCount={previewPages.length}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={confirmClearQueue}
        title="Clear the print queue?"
        message={`Remove ${queue.length} queue entr${queue.length === 1 ? "y" : "ies"} (${queueLabelCount} label${queueLabelCount === 1 ? "" : "s"})?`}
        confirmText="Clear queue"
        cancelText="Keep queue"
      />
    </div>
  );
}

// What the planner found, shown above the Print button: ready, or what to fix first.
function PreflightPanel({ plan, batch, setBatch, onMarkCopies, media = null }) {
  const problems = [...plan.unplaced.map((u) => `${u.sku} (${u.size}) ${u.reason}. ${u.fix}`), ...plan.errors];
  const visible = problems.slice(0, 6);
  const hasIdentityIssues =
    plan.identity.duplicates.length ||
    plan.identity.collisions.length ||
    plan.identity.clashes.length ||
    plan.identity.newCodes.length;
  const hasWarnings = plan.warnings.length > 0;
  return (
    <div role="status" aria-live="polite" className="prt-stack">
      <div className="prt-verdict">
        {plan.ok ? (
          <StatusChip tone="green" icon={CheckCircle2}>
            {`Ready: ${plan.counts.placed} label${plan.counts.placed === 1 ? "" : "s"} on ${plan.pages.length} ${plan.paperSize === "Roll" ? "roll label" : "sheet"}${plan.pages.length === 1 ? "" : "s"}`}
          </StatusChip>
        ) : (
          <StatusChip tone="red" icon={XCircle}>
            {`Fix ${problems.length} problem${problems.length === 1 ? "" : "s"} before printing`}
          </StatusChip>
        )}
        <p className="prt-meta">
          Job {plan.jobId}
          {plan.paperSize !== "Roll" && plan.pages.length > 0 && (
            <>
              {" · "}paper use {Math.round(plan.stats.utilization * 100)}% · waste{" "}
              {Math.round(plan.stats.wasteArea / 100)} cm²
              {plan.stats.rotated ? ` · ${plan.stats.rotated} turned` : ""}
            </>
          )}
        </p>
        {media && (
          <p className="prt-meta">
            Stock: {media.name}, version {media.version}. {describeMedia(media)}
          </p>
        )}
      </div>

      {(visible.length > 0 || hasWarnings) && (
        <ul className="prt-problems">
          {visible.map((p, i) => (
            <li key={`p${i}`} data-tone="error">
              <XCircle size={14} aria-hidden="true" focusable="false" />
              <span>{p}</span>
            </li>
          ))}
          {plan.warnings.map((w, i) => (
            <li key={`w${i}`} data-tone="warn">
              <AlertTriangle size={14} aria-hidden="true" focusable="false" />
              <span>{w}</span>
            </li>
          ))}
        </ul>
      )}
      {problems.length > visible.length && (
        <details className="prt-more">
          <summary>Show all {problems.length}</summary>
          <ul>
            {problems.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </details>
      )}

      {onMarkCopies &&
        plan.identity.duplicates.map((d) => (
          <Button
            key={`${d.sku}|${d.templateId}`}
            variant="secondary"
            block
            onClick={() => onMarkCopies(d.entryIndexes)}
            title="Use this when you want several labels with the same code, such as a reprint or two labels for one unit"
          >
            {d.sku} x {d.count} are deliberate copies
          </Button>
        ))}

      {plan.identity.sequences.length > 0 && (
        <details className="prt-subdisclosure">
          <summary>Numbered codes</summary>
          <div className="prt-disclosure-body">
            {plan.identity.sequences.map((q) => (
              <p key={q.entryIndex} className="prt-mute">
                {q.name}: {q.first} to {q.last} ({q.count})
              </p>
            ))}
          </div>
        </details>
      )}

      {hasIdentityIssues ? (
        <Button
          variant="secondary"
          block
          leftIcon={<Download size={16} />}
          onClick={() =>
            downloadTextFile(`${plan.jobId}-code-report.csv`, identityReportCsv(plan.identity), "text/csv")
          }
        >
          Code report (.csv)
        </Button>
      ) : null}

      {plan.batches > 1 && (
        <Select
          id="print-batch"
          label="Batch"
          value={String(batch)}
          onChange={(value) => setBatch(parseInt(value, 10) || 0)}
          options={Array.from({ length: plan.batches }, (_, i) => ({
            value: String(i),
            label: `${i + 1} of ${plan.batches}`,
          }))}
        />
      )}
    </div>
  );
}

export default PrintView;

import React, { useState, useRef, useMemo, useEffect } from "react";
import { usePreviewNavigation } from "../../hooks/usePreviewNavigation.js";
import { sortQueueEntries } from "../../utils/queueSort.js";
import {
  Scissors,
  Minus,
  Plus,
  Printer,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Download,
  FlaskConical,
} from "lucide-react";
import { Icon, CONCEPT_ICONS } from "../common/Icon.jsx";
import { C, TEMPLATES, resolveTemplateId, parseSkuSeed, blackOnThermal } from "../../config/tokens.js";
import { StickerRender } from "../sticker/StickerRender.jsx";
import { PlacedSticker } from "./PlacedSticker.jsx";
import { SheetReuseEditor } from "./SheetReuseEditor.jsx";
import { CutterMarks } from "./CutterMarks.jsx";
import { ScanCheck } from "../verify/ScanCheck.jsx";
import { planJob, planBlockReason, rollLengthText } from "../../utils/jobPlanner.js";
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
  editableNumbering,
  editQueueNumbering,
  keyOfLabel,
  maxQueueQuantity,
  queueQuantity,
  queueForSelectedKeys,
  sequenceRange,
  validateQueueIdentity,
} from "../../utils/queueEditing.js";
import { isOsUnit } from "../../utils/osUnitImport.js";
import {
  bundleDrafts,
  exportDrafts,
  noteDrafts,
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
  SHEET_ORIENTATIONS,
  buildPrintDocumentHtml,
  executePrintHtml,
  getPaperDimensions,
  saveSheetOrientation,
  savedSheetOrientation,
  sheetDimensions,
  renderPrintPdf,
  reservePrintWindow,
  rollPageName,
} from "../../utils/printUtils.js";

const cutterButton = {
  padding: "6px 8px",
  background: "var(--control)",
  border: `1px solid ${C.border}`,
  borderRadius: 5,
  color: C.white,
  fontSize: 11,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 5,
};

// Icon-only controls keep a 32px hit area (36px on phones); the icon itself stays at the standard size.
const hitArea = (isPhone) => ({
  minWidth: isPhone ? 36 : 32,
  minHeight: isPhone ? 36 : 32,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
});

export function PrintView({
  queue,
  setQueue,
  showToast,
  isPhone,
  settings,
  items = [],
  focusSection = null,
  dialogOpen = false,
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
  const [paperSize, setPaperSize] = useState(() => settings?.paperSize || "A4"); // "A4" | "Letter" | "Roll"
  const [themeOverride, setThemeOverride] = useState("auto"); // "auto" | "dark" | "light" | "warning"
  // "auto" | "qr" | "barcode" | "none" - a fixed override until a picker is added.
  const codeOverride = "auto";
  const [showCutMarks, setShowCutMarks] = useState(false);
  const [sheetGap, setSheetGap] = useState(1.5); // mm
  const [sheetMargin, setSheetMargin] = useState(5); // mm
  const [previewPage, setPreviewPage] = useState(0);
  const [previewZoom, setPreviewZoom] = useState(0.7);
  const previewViewport = useRef(null);
  const [exporting, setExporting] = useState(false);
  const [queueSort, setQueueSort] = useState("original");
  const sortedQueue = useMemo(() => {
    const [key, dir] = queueSort === "original" ? ["queue", "asc"] : queueSort.split(":");
    return sortQueueEntries(queue, { key, dir });
  }, [queue, queueSort]);
  // Vinyl cutter sheets: registration marks, bleed and cut files
  const [cutterMode, setCutterModeState] = useState(() => readPref("babin_cutter_mode", "off") === "on");
  const [cutterCorner, setCutterCornerState] = useState(() => {
    const saved = readPref("babin_cutter_origin", "bottom-right");
    return ORIGIN_CORNERS[saved] ? saved : "bottom-right";
  });
  const setCutterMode = (on) => {
    if (on) setScope(null);
    setCutterModeState(on);
    writePref("babin_cutter_mode", on ? "on" : "off");
  };
  const setCutterCorner = (corner) => {
    setCutterCornerState(corner);
    writePref("babin_cutter_origin", corner);
  };
  // Sheet orientation: a landscape sheet is turned round on the page (sheetDimensions). Remembered like the cutter.
  const [orientation, setOrientationState] = useState(() => savedSheetOrientation());
  const setOrientation = (next) => {
    const value = SHEET_ORIENTATIONS.includes(next) ? next : "portrait";
    setOrientationState(value);
    saveSheetOrientation(value);
  };

  const printRef = useRef(null);
  const dispatchLock = useRef(false);
  const [printing, setPrinting] = useState(false);
  const [dispatchError, setDispatchError] = useState("");
  // ST-04 / ST-05: saved calibration (null = none saved, prints and cuts exactly as before)
  const printerProfile = usePrinterProfile(paperSize);
  const cutterProfile = useCutterProfile();
  // ST-11: the job history. A print is recorded before the dialog opens, and counts only once the operator confirms
  // the labels came out (see src/utils/jobHistory.js).
  const history = useJobHistory();
  const isElectron = Boolean(typeof window !== "undefined" && window.desktopPrint?.isElectron);
  // A reprint takes its queue from a saved job, so each label keeps its SKU and copy number. null when not reprinting.
  const [reprint, setReprint] = useState(null);
  const [scope, setScope] = useState(null);
  const [rowSelection, setRowSelection] = useState([]);
  const [labelSelection, setLabelSelection] = useState([]);
  const [editLine, setEditLine] = useState(null);
  const [showThumbnails, setShowThumbnails] = useState(true);
  const selection = scope?.source === queue && !reprint ? scope : null;
  const activeQueue = reprint ? reprint.queue : selection ? selection.entries : queue;
  useEffect(() => {
    setScope(null);
    setRowSelection([]);
    setLabelSelection([]);
    setEditLine(null);
  }, [queue]);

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
        orientation,
        sheetMargin,
        sheetGap,
        cutter: cutterOn ? cutterSpacingFor(settings, media) : null,
        media,
        settings,
        items,
        // A reprint is a sheet set of its own: it starts fresh, under the job id it reprints.
        batch: reprint || selection ? 0 : batch,
        reuse: reprint || selection ? null : reuse,
        jobId: reprint?.reprintJobId,
      }),
    [
      activeQueue,
      paperSize,
      orientation,
      sheetMargin,
      sheetGap,
      cutterOn,
      settings,
      items,
      batch,
      reuse,
      media,
      reprint,
      selection,
    ]
  );
  // Acts on the header's request once what sits above and inside the sections has loaded, so the scroll lands
  // where the section ends up and the scan box is not replaced after it takes focus. It also waits for an app
  // dialog to close: taking focus from under one would send typing and Enter to the page behind it.
  const historyLoading = history.status === "loading";
  const stockLoading = !mediaStore;
  useEffect(() => {
    if (!pendingSection || dialogOpen || historyLoading || stockLoading) return;
    if (pendingSection === PRINT_SECTIONS.SCAN_CHECK) {
      if (!scanCheckRef.current) {
        // A blocked job is a problem to fix. An empty queue is not: the hint is neutral and hides by itself.
        if (activeQueue.length > 0 && !plan.ok) {
          showToast?.(
            "The scan check is not available while the print job is blocked. The reason is shown by the Print button.",
            "error"
          );
        } else {
          showToast?.("The scan check appears once a print job with labels is queued.", "info");
        }
        setPendingSection(null);
        return;
      }
      if (!scanCheckOpen) return;
      scanCheckRef.current.scrollIntoView({ block: "nearest" });
      // The scan box, not the heading: a scanner ends each read with Enter, which would close the section.
      scanCheckRef.current.querySelector("#scan-input")?.focus({ preventScroll: true });
      setPendingSection(null);
      return;
    }
    if (!jobHistoryRef.current || !jobHistoryOpen) return;
    jobHistoryRef.current.scrollIntoView({ block: "nearest" });
    jobHistoryRef.current.querySelector("summary")?.focus({ preventScroll: true });
    setPendingSection(null);
  }, [
    pendingSection,
    dialogOpen,
    historyLoading,
    stockLoading,
    jobHistoryOpen,
    scanCheckOpen,
    activeQueue,
    plan,
    showToast,
  ]);

  const stickerList = plan.labels;
  // The orientation the job prints in is the planned page: a trimmed piece is turned by its own shape (see planJob).
  // A landscape sheet is turned round, so the calibration measured for portrait does not apply to it (its scale and
  // shift are along the page's own axes). The job prints without one, and says so.
  const landscapeSheet = plan.orientation === "landscape";
  const jobPrinterProfile = landscapeSheet ? null : printerProfile;
  const previewPages = plan.pages;

  // A failed print attempt describes the inputs it was made with. Once those change, the message is stale.
  useEffect(() => {
    setDispatchError("");
  }, [queue, paperSize, media, reuse, batch, reprint]);

  // Removing a queue line can be undone for a few seconds. Undo only restores the queue if it has not changed since.
  const [undoRemoval, setUndoRemoval] = useState(null); // { before, after, label } | null
  useEffect(() => {
    if (!undoRemoval) return undefined;
    const timer = setTimeout(() => setUndoRemoval(null), 6000);
    return () => clearTimeout(timer);
  }, [undoRemoval]);
  const removeQueueLine = (idx) => {
    const entry = queue[idx];
    const after = queue.filter((_, i) => i !== idx);
    setQueue(after);
    setUndoRemoval({
      before: queue,
      after,
      label: entry?.item?.name || entry?.item?.sku || "item",
    });
  };
  const undoQueueRemoval = () => {
    if (undoRemoval && queue === undoRemoval.after) setQueue(undoRemoval.before);
    setUndoRemoval(null);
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
      printer: jobPrinterProfile
        ? {
            id: jobPrinterProfile.id ?? null,
            name: jobPrinterProfile.name ?? null,
            version: jobPrinterProfile.version ?? null,
          }
        : null,
      cutter:
        cutterOn && cutterProfile ? { name: cutterProfile.name ?? null, version: cutterProfile.version ?? null } : null,
    }),
    [jobPrinterProfile, cutterProfile, cutterOn]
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
  const canPrint = Boolean(planCtx) && historyReady && readiness?.ok === true && !printing && !exporting;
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
    if (exporting) return "Preparing the export…";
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
    try {
      commitMedia(setActiveMedia(mediaStore, mediaSlotKey, id)).catch(() =>
        showToast("Could not save the stock choice.", "error")
      );
    } catch (err) {
      showToast(err.message, "error");
    }
  };
  const saveStock = (profile) => {
    if (!mediaStore) return;
    try {
      commitMedia(upsertMediaProfile(mediaStore, profile, true))
        .then(() => showToast(`Saved stock: ${profile.name}`))
        .catch(() => showToast("Could not save the stock profile.", "error"));
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  // Paper Dimensions
  // A trimmed piece prints on paper of its own size.
  const paperDims = useMemo(() => {
    const dims = getPaperDimensions(paperSize, stickerList[0]?.templateId);
    return paperSize === "Roll" ? dims : { ...dims, w: plan.pageW, h: plan.pageH };
  }, [paperSize, stickerList, plan.pageW, plan.pageH]);
  const sheetDims = sheetDimensions(paperSize === "Roll" ? "A4" : paperSize, orientation);

  // Marks the queue lines behind a duplicate as deliberate copies.
  const markAsCopies = (entryIndexes) => {
    setQueue(queue.map((q, i) => (entryIndexes.includes(i) ? { ...q, copies: true } : q)));
    showToast("Marked as deliberate copies");
  };

  const totalPages = Math.max(1, previewPages.length);
  const activePageIdx = Math.min(previewPage, totalPages - 1);
  const currentPage = previewPages[activePageIdx];
  const pageLabels = currentPage?.items?.map((p) => p.entry) || [];
  const pageKeys = pageLabels.map(keyOfLabel);
  useEffect(() => setLabelSelection([]), [plan, activePageIdx]);
  const toggleRow = (idx) =>
    setRowSelection((prev) => (prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]));
  const toggleLabel = (key) =>
    setLabelSelection((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  const selectJob = (kind) => {
    try {
      if (reprint || selection || reuse || cutterOn)
        throw Error("Selection jobs require fresh sheets without cutter marks. Finish the existing layout first.");
      const all = validateQueueIdentity(queue, items);
      const keys =
        kind === "rows"
          ? all.filter((l) => rowSelection.includes(l.entryIndex)).map(keyOfLabel)
          : kind === "page"
            ? pageKeys
            : labelSelection;
      const entries = queueForSelectedKeys(queue, keys, items);
      setScope({ source: queue, entries, kind });
      setPreviewPage(0);
      setBatch(0);
      setDispatchError("");
      showToast(`Selected ${keys.length} labels for a new layout. Review preview before printing.`);
    } catch (error) {
      showToast(error.message, "error");
    }
  };
  const clearScope = () => {
    setScope(null);
    setLabelSelection([]);
    setRowSelection([]);
    setPreviewPage(0);
    setBatch(0);
    setDispatchError("");
  };
  const changeQty = (idx, raw) => {
    try {
      if (reprint || selection || printing || exporting) return;
      const entry = queue[idx],
        qty = Number(raw);
      const updated = queueQuantity(entry, qty);
      setQueue((prev) => (prev === queue ? prev.map((q, i) => (i === idx ? updated : q)) : prev));
    } catch (error) {
      showToast(error.message, "error");
    }
  };
  const openNumbering = (entry, idx) => {
    const seed = parseSkuSeed(entry.item?.sku);
    setEditLine({
      idx,
      entry,
      enabled: Boolean(entry.sequenceConfig?.enabled),
      start: entry.sequenceConfig?.start ?? seed?.start ?? 1,
      pad: entry.sequenceConfig?.pad ?? seed?.pad ?? 2,
    });
  };
  const saveNumbering = () => {
    try {
      if (editLine.entry !== queue[editLine.idx]) throw Error("Queue changed. Reopen the editor.");
      const updated = editQueueNumbering(queue, editLine.idx, editLine, items, history.view);
      setQueue(updated);
      setEditLine(null);
      showToast("Numbering updated. Review the generated codes before printing.");
    } catch (error) {
      showToast(error.message, "error");
    }
  };
  const viewDims =
    paperSize === "Roll" ? getPaperDimensions("Roll", currentPage?.items?.[0]?.entry?.templateId) : paperDims;
  const viewFactor = 3.78 * (isPhone ? 0.45 : 1) * (paperSize === "Roll" ? 1.5 : 1);
  // Actual size: a millimetre is ARTWORK_PX_PER_MM (96 dpi) on screen. The preview draws at 3.78 px per mm when the zoom
  // is 1, a roll is drawn 1.5 times larger, and a phone shows the page at 45%, so the zoom for true size is their ratio.
  const actualSizeZoom = ARTWORK_PX_PER_MM / 3.78 / ((paperSize === "Roll" ? 1.5 : 1) * (isPhone ? 0.45 : 1));
  const goPage = (delta) => setPreviewPage(Math.min(totalPages - 1, Math.max(0, activePageIdx + delta)));
  const navigation = usePreviewNavigation({
    viewport: previewViewport,
    zoom: previewZoom,
    setZoom: setPreviewZoom,
    // A phone may need more than 2 to draw the page at its printed size, so the cap is raised to reach it.
    maxZoom: Math.max(2, actualSizeZoom),
    resetZoom: 0.7,
    step: 0.15,
    baseWidth: viewDims.w * viewFactor,
    baseHeight: viewDims.h * viewFactor,
    onPage: goPage,
  });
  useEffect(() => {
    previewViewport.current?.scrollTo(0, 0);
  }, [activePageIdx, paperSize]);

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
      items: page.items.map((pl) => ({ x: pl.x, y: pl.y, w: pl.w, h: pl.h, templateId: pl.t.id, labelH: pl.t.h })),
    }));
  const downloadCutFiles = (kind) => {
    const pages = cutPages();
    if (!pages.length || !pages[0].items.length) {
      showToast("Add stickers to the queue first.", "error");
      return;
    }
    if (!plan.ok) {
      showToast(planBlockReason(plan), "error");
      return;
    }
    // ST-05: cut with the saved cutter profile, refuse cuts off the page or on a mark, and give the
    // .plt and .svg for one sheet the same job and page id in their names (the planner's job id).
    const opts = { pageW: paperDims.w, pageH: paperDims.h, corner: cutterCorner, profile: cutterProfile };
    try {
      const failed = pages.map((page) => checkCutBounds(page, opts)).findIndex((r) => !r.ok);
      if (failed >= 0) {
        const first = checkCutBounds(pages[failed], opts).errors[0];
        showToast(`Cut files not saved. Sheet ${failed + 1}: ${first}`, "error");
        return;
      }
    } catch (err) {
      showToast(`Cut files not saved: ${err.message}`, "error");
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
      calibration: jobPrinterProfile, // ST-04: active printer profile for this paper, or none (none for a landscape sheet)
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
      const res = await executePrintHtml(html, `Print Stickers - ${settings?.brand || "Babin Rentals"}`, reservedWin, {
        landscape: landscapeSheet,
      });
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
        throw Error("Printer did not report success, and history could not record the result: " + ended.errors[0]);
      if (res.cancelled) {
        showToast("Print cancelled. Nothing was counted.");
        return;
      }
      throw Error(res.error || "Failed to launch print dialog. Check your printer and try again.");
    } catch (error) {
      reservedWin?.close?.();
      const message = error?.message || "Print could not be started.";
      setDispatchError(message);
      showToast(message, "error");
    } finally {
      dispatchLock.current = false;
      setPrinting(false);
    }
  };

  // ST-11: the job bundle for this job, saved as one zip: the print-ready PDF, the cut files, a README and a manifest.
  // Only the desktop app makes the PDF, so the export is offered there. The revision is recorded first, and the zip's
  // checksum once it is saved.
  const exportJobBundle = async (format = "bundle") => {
    if (!canPrint) {
      showToast(printBlockedReason(), "error");
      return;
    }
    if (!printRef.current) {
      showToast("Print contents not ready yet, please wait a moment.", "error");
      return;
    }
    if (dispatchLock.current) return;
    dispatchLock.current = true;
    setExporting(true);
    try {
      const html = printDocument({ forPdf: true });
      const sheetEls = Array.from(
        printRef.current.querySelectorAll(paperSize === "Roll" ? ".roll-label" : ".page-sheet")
      );
      const artworkPages = readArtworkPages(sheetEls, {
        k: ARTWORK_PX_PER_MM,
        bleedMm: cutterMode ? cutterSpacingFor(settings, media).bleed : 0,
      });
      const recorded = await history.recordAll((view) => exportDrafts(view, planCtx));
      if (!recorded.ok) {
        showToast(recorded.errors[0], "error");
        return;
      }
      const { revisionId, number } = recorded.result;
      const pdf = await renderPrintPdf(html, `Babin job ${plan.jobId}`);
      if (!pdf.ok) {
        showToast(pdf.error, "error");
        return;
      }
      const built = buildJobBundle({
        plan,
        revision: number,
        pdfBytes: pdf.bytes,
        artworkPages,
        cutterOn,
        corner: cutterCorner,
        profile: cutterProfile,
        printer: jobPrinterProfile,
        createdAt: new Date().toISOString(),
      });
      if (!built.ok) {
        showToast(`The job bundle was not made: ${built.errors[0]}`, "error");
        return;
      }
      if (format === "pdf") {
        const filename = `babin-artwork-${plan.jobId}-r${number}.pdf`;
        downloadBytesFile(filename, pdf.bytes, "application/pdf");
        const saved = await history.recordAll((view) =>
          noteDrafts(view, plan.jobId, `Validated PDF exported: ${filename}; SHA-256 ${sha256Hex(pdf.bytes)}`)
        );
        showToast(
          saved.ok ? `PDF saved: ${filename}` : `PDF saved, but export note failed: ${saved.errors[0]}`,
          saved.ok ? undefined : "error"
        );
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
      else showToast(`Job bundle saved, but its record was not kept: ${saved.errors[0]}`, "error");
    } catch (error) {
      showToast(error.message || "Export failed.", "error");
    } finally {
      dispatchLock.current = false;
      setExporting(false);
    }
  };

  // ST-11: a reprint is started from the job history. Its queue is the saved one, so the labels keep their numbers.
  const startReprint = (result) => {
    clearScope();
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

  return (
    <div className="studio-workspace" data-testid="print-workspace">
      <aside className="studio-controls" data-testid="print-controls" aria-label="Print controls">
        <div data-testid="print-scroll-area" className="studio-controls-scroll">
          {/* Queue Header */}
          <div
            style={{
              padding: "14px 16px",
              borderBottom: `1px solid ${C.border}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: C.white }}>
                {reprint ? "Reprint" : "Print Queue"} ({stickerList.length}{" "}
                {stickerList.length === 1 ? "Label" : "Labels"})
              </div>
              <div style={{ fontSize: 11, color: C.muted }}>
                {queue.length} equipment {queue.length === 1 ? "entry" : "entries"} queued
              </div>
              {selection && (
                <div data-testid="selection-job" style={{ fontSize: 11, color: C.blue }}>
                  Selected-label job · remaining queue unchanged
                </div>
              )}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              <button
                onClick={addTestLabels}
                title="Add one label of each size to check printing, scanning and cutting"
                style={{
                  background: "none",
                  border: `1px solid ${C.border}`,
                  color: C.muted,
                  padding: "4px 8px",
                  borderRadius: 4,
                  fontSize: 11,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  whiteSpace: "nowrap",
                }}
              >
                <Icon as={FlaskConical} size="xs" />
                Test labels
              </button>
              {queue.length > 0 && (
                <button
                  onClick={() => {
                    if (window.confirm("Clear all items from the print queue?")) {
                      setQueue([]);
                      showToast("Print queue cleared");
                    }
                  }}
                  style={{
                    background: "none",
                    border: `1px solid ${C.border}`,
                    color: C.muted,
                    padding: "4px 8px",
                    borderRadius: 4,
                    fontSize: 11,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    whiteSpace: "nowrap",
                  }}
                >
                  <Icon as={CONCEPT_ICONS.remove} size="xs" />
                  Clear All
                </button>
              )}
            </div>
          </div>

          {/* Preview controls are kept with print settings. */}
          <div
            style={{
              padding: "10px 16px",
              borderBottom: `1px solid ${C.border}`,
              background: "var(--surface)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span role="status" style={{ fontSize: 12, color: C.muted }}>
                {paperSize === "Roll"
                  ? `Label ${activePageIdx + 1} of ${totalPages}`
                  : `Page ${activePageIdx + 1} of ${totalPages}`}
              </span>
              <div style={{ display: "flex", gap: 4 }}>
                <button
                  onClick={() => goPage(-1)}
                  disabled={activePageIdx === 0}
                  style={{
                    ...hitArea(isPhone),
                    padding: "4px 8px",
                    background: "var(--control)",
                    border: `1px solid ${C.border}`,
                    color: activePageIdx === 0 ? "var(--disabled)" : C.white,
                    borderRadius: 4,
                    fontSize: 11,
                    cursor: activePageIdx === 0 ? "not-allowed" : "pointer",
                  }}
                  title="Previous page"
                  aria-label="Previous page"
                >
                  <Icon as={ChevronLeft} />
                </button>
                <button
                  onClick={() => goPage(1)}
                  disabled={activePageIdx >= totalPages - 1}
                  style={{
                    ...hitArea(isPhone),
                    padding: "4px 8px",
                    background: "var(--control)",
                    border: `1px solid ${C.border}`,
                    color: activePageIdx >= totalPages - 1 ? "var(--disabled)" : C.white,
                    borderRadius: 4,
                    fontSize: 11,
                    cursor: activePageIdx >= totalPages - 1 ? "not-allowed" : "pointer",
                  }}
                  title="Next page"
                  aria-label="Next page"
                >
                  <Icon as={ChevronRight} />
                </button>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                onClick={() => navigation.manualZoom((z) => z - 0.15)}
                style={{
                  ...hitArea(isPhone),
                  padding: "4px 8px",
                  background: "var(--control)",
                  border: `1px solid ${C.border}`,
                  color: C.white,
                  borderRadius: 4,
                  cursor: "pointer",
                }}
                title="Zoom out"
                aria-label="Zoom out"
              >
                <Icon as={ZoomOut} />
              </button>
              <span data-testid="print-zoom" style={{ fontSize: 11, color: C.muted }}>
                {Math.round(previewZoom * 100)}%
              </span>
              <button
                onClick={() => navigation.manualZoom((z) => z + 0.15)}
                style={{
                  ...hitArea(isPhone),
                  padding: "4px 8px",
                  background: "var(--control)",
                  border: `1px solid ${C.border}`,
                  color: C.white,
                  borderRadius: 4,
                  cursor: "pointer",
                }}
                title="Zoom in"
                aria-label="Zoom in"
              >
                <Icon as={ZoomIn} />
              </button>
              <button type="button" onClick={navigation.fitNow} style={cutterButton}>
                Fit page
              </button>
              <button
                type="button"
                onClick={() => navigation.manualZoom(actualSizeZoom)}
                style={cutterButton}
                title="Draw the page at its printed size"
              >
                Actual size
              </button>
              <button type="button" onClick={navigation.reset} style={cutterButton}>
                Reset zoom
              </button>
            </div>
            <label style={{ fontSize: 12 }}>
              <input
                type="checkbox"
                checked={navigation.autoFit}
                onChange={(e) => navigation.setAutoFit(e.target.checked)}
              />{" "}
              Auto-fit preview
            </label>
            {totalPages > 1 && (
              <label style={{ fontSize: 12 }}>
                Go to {paperSize === "Roll" ? "label" : "page"}{" "}
                <select
                  aria-label="Go to preview page"
                  value={activePageIdx}
                  onChange={(e) => setPreviewPage(Number(e.target.value))}
                  style={{ ...cutterButton, padding: 4 }}
                >
                  {Array.from({ length: totalPages }, (_, i) => (
                    <option key={i} value={i}>
                      {i + 1}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <p className="studio-preview-hint">Drag to pan. Focus canvas: + / −, F, 0, Page Up / Down.</p>
          </div>

          {!reprint && (
            <section
              style={{ padding: 10, borderBottom: `1px solid ${C.border}`, display: "grid", gap: 6 }}
              aria-label="Selective printing"
            >
              {selection ? (
                <>
                  <span style={{ fontSize: 12 }}>
                    Selected labels are repacked into a new job; check this preview before printing.
                  </span>
                  <button type="button" style={cutterButton} onClick={clearScope}>
                    Back to full queue
                  </button>
                </>
              ) : (
                <>
                  <span style={{ fontSize: 12, fontWeight: 700 }}>Print a selection</span>
                  <span style={{ fontSize: 11, color: C.muted }}>
                    Choose queue rows, all labels on this preview page, or individual labels. Selected labels are
                    repacked on fresh stock.
                  </span>
                  <button
                    type="button"
                    style={cutterButton}
                    disabled={!rowSelection.length || Boolean(reuse) || cutterOn || printing || exporting}
                    onClick={() => selectJob("rows")}
                  >
                    Prepare selected rows ({rowSelection.length})
                  </button>
                  <button
                    type="button"
                    style={cutterButton}
                    disabled={!plan.ok || !pageKeys.length || Boolean(reuse) || cutterOn || printing || exporting}
                    onClick={() => selectJob("page")}
                  >
                    Prepare labels on this page ({pageKeys.length})
                  </button>
                  <details>
                    <summary style={{ fontSize: 12, cursor: "pointer" }}>Choose individual labels on this page</summary>
                    <div style={{ maxHeight: 150, overflow: "auto", display: "grid", gap: 4 }}>
                      {pageLabels.map((label) => (
                        <label key={keyOfLabel(label)} style={{ fontSize: 11 }}>
                          <input
                            type="checkbox"
                            checked={labelSelection.includes(keyOfLabel(label))}
                            onChange={() => toggleLabel(keyOfLabel(label))}
                          />{" "}
                          {label.sku} · {TEMPLATES[resolveTemplateId(label.templateId)]?.size} · copy{" "}
                          {label.copyIndex + 1}
                        </label>
                      ))}
                    </div>
                    <button
                      type="button"
                      style={cutterButton}
                      disabled={
                        !plan.ok || !labelSelection.length || Boolean(reuse) || cutterOn || printing || exporting
                      }
                      onClick={() => selectJob("labels")}
                    >
                      Prepare selected labels ({labelSelection.length})
                    </button>
                  </details>
                  {(reuse || cutterOn) && (
                    <span style={{ fontSize: 11, color: C.muted }}>
                      Selective repacking is unavailable with cutter marks or used-sheet layouts.
                    </span>
                  )}
                </>
              )}
            </section>
          )}
          {/* Paper & Layout Options */}
          <div
            style={{
              padding: 12,
              background: "var(--surface2)",
              borderBottom: `1px solid ${C.border}`,
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 8,
            }}
          >
            <div>
              <label
                htmlFor="paperFormatSelect"
                style={{
                  display: "block",
                  fontSize: 10,
                  fontWeight: 700,
                  color: C.muted,
                  textTransform: "uppercase",
                  marginBottom: 3,
                }}
              >
                Paper Format
              </label>
              <select
                id="paperFormatSelect"
                aria-label="Paper Format"
                value={paperSize}
                onChange={(e) => {
                  clearScope();
                  setReuse(null);
                  setPaperSize(e.target.value);
                }}
                disabled={Boolean(reprint)}
                style={{
                  width: "100%",
                  padding: "6px 8px",
                  background: "var(--control)",
                  border: `1px solid ${C.border}`,
                  borderRadius: 5,
                  color: C.white,
                  fontSize: 11,
                  outline: "none",
                }}
              >
                <option value="A4">A4 Sheet (Sheet Packing)</option>
                <option value="A3">A3 Sheet (297 × 420 mm)</option>
                <option value="Letter">US Letter Sheet</option>
                <option value="Roll">Thermal Roll (1 Label/Page)</option>
              </select>
            </div>

            {paperSize !== "Roll" && (
              <div>
                <label
                  htmlFor="sheetOrientationSelect"
                  style={{
                    display: "block",
                    fontSize: 10,
                    fontWeight: 700,
                    color: C.muted,
                    textTransform: "uppercase",
                    marginBottom: 3,
                  }}
                >
                  Sheet Orientation
                </label>
                <select
                  id="sheetOrientationSelect"
                  aria-label="Sheet Orientation"
                  value={reuse?.mode === "trimmed" ? plan.orientation : orientation}
                  title={reuse?.mode === "trimmed" ? "A trimmed piece is turned by its own shape." : undefined}
                  onChange={(e) => {
                    clearScope();
                    setReuse(null);
                    setOrientation(e.target.value);
                  }}
                  disabled={Boolean(reprint) || reuse?.mode === "trimmed"}
                  style={{
                    width: "100%",
                    padding: "6px 8px",
                    background: "var(--control)",
                    border: `1px solid ${C.border}`,
                    borderRadius: 5,
                    color: C.white,
                    fontSize: 11,
                    outline: "none",
                  }}
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </div>
            )}

            <div style={{ gridColumn: "1 / -1" }}>
              {paperSize === "A3" && (
                <p data-testid="a3-stock-notice" style={{ fontSize: 12, color: C.muted }}>
                  A3 · {sheetDims.w} × {sheetDims.h} mm. Use an A3-capable printer at 100% actual size and a matching
                  stock profile. {cutterOn ? "Check cutter registration on scrap vinyl first." : ""}
                </p>
              )}
              <StockProfileEditor media={media} profiles={mediaChoices} onChoose={chooseStock} onSave={saveStock} />
              {landscapeSheet && (
                <p data-testid="landscape-calibration-notice" role="status" style={{ fontSize: 12, color: C.muted }}>
                  Landscape sheet: the print dialog is set to landscape (in a browser, choose Landscape there).{" "}
                  {printerProfile
                    ? "The printer calibration is measured for portrait sheets, so this job prints without it. "
                    : ""}
                  Print at 100% (Actual size, no scaling) and measure a label.
                </p>
              )}
              {paperSize === "Roll" && (
                <p data-testid="roll-fallback-notice" style={{ fontSize: 12, color: C.muted }}>
                  Labels go to the printer through its own driver (Print). In the desktop app they can also be saved as
                  a print-ready PDF. The app sends no printer language of its own, so test one roll before a batch.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="themeOverrideSelect"
                style={{
                  display: "block",
                  fontSize: 10,
                  fontWeight: 700,
                  color: C.muted,
                  textTransform: "uppercase",
                  marginBottom: 3,
                }}
              >
                Visual Theme Override
              </label>
              <select
                id="themeOverrideSelect"
                value={themeOverride}
                onChange={(e) => setThemeOverride(e.target.value)}
                style={{
                  width: "100%",
                  padding: "6px 8px",
                  background: "var(--control)",
                  border: `1px solid ${C.border}`,
                  borderRadius: 5,
                  color: C.white,
                  fontSize: 11,
                  outline: "none",
                }}
              >
                <option value="auto">Per-item Theme</option>
                <option value="dark">Force Black</option>
                <option value="light">Force White</option>
                <option value="warning">Force Yellow (hazard)</option>
              </select>
            </div>

            {blackOnThermal(
              paperSize,
              themeOverride !== "auto" ? [themeOverride] : queue.map((e) => e.options?.theme || "light")
            ) && (
              <div
                role="alert"
                style={{
                  fontSize: 11,
                  lineHeight: 1.4,
                  padding: "6px 8px",
                  borderRadius: 5,
                  border: `1px solid ${C.border}`,
                  color: C.white,
                }}
              >
                <strong>Black stickers: print on the A4 printer.</strong> A thermal roll prints a full black fill patchy
                and wears the print head.
              </div>
            )}

            {paperSize !== "Roll" && (
              <>
                <div>
                  <label
                    htmlFor="sheetGapSlider"
                    style={{
                      display: "block",
                      fontSize: 10,
                      fontWeight: 700,
                      color: C.muted,
                      textTransform: "uppercase",
                      marginBottom: 3,
                    }}
                  >
                    Sticker Gap: {sheetGap} mm
                  </label>
                  <input
                    id="sheetGapSlider"
                    type="range"
                    min="0"
                    max="10"
                    aria-label="Sticker gap in mm"
                    step="0.1"
                    value={sheetGap}
                    aria-valuetext={`${sheetGap} mm`}
                    onChange={(e) => setSheetGap(parseFloat(e.target.value))}
                    style={{ width: "100%" }}
                  />
                </div>

                {!cutterOn && (
                  <div>
                    <label style={{ display: "block", fontSize: 10, fontWeight: 700, color: C.muted, marginBottom: 3 }}>
                      Sheet margin: {sheetMargin} mm
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="20"
                      step=".5"
                      aria-label="Sheet margin in mm"
                      value={sheetMargin}
                      onChange={(e) => setSheetMargin(Number(e.target.value))}
                      style={{ width: "100%" }}
                    />
                  </div>
                )}
                <div>
                  <span
                    id="cropCutMarksLabel"
                    style={{
                      display: "block",
                      fontSize: 10,
                      fontWeight: 700,
                      color: C.muted,
                      textTransform: "uppercase",
                      marginBottom: 3,
                    }}
                  >
                    Crop Cut Marks
                  </span>
                  <button
                    type="button"
                    aria-pressed={showCutMarks}
                    aria-labelledby="cropCutMarksLabel"
                    onClick={() => setShowCutMarks(!showCutMarks)}
                    style={{
                      width: "100%",
                      padding: "6px 8px",
                      background: showCutMarks ? "var(--tint-blue)" : "var(--control)",
                      border: `1px solid ${showCutMarks ? C.cyan : C.border}`,
                      borderRadius: 5,
                      color: showCutMarks ? C.cyan : C.muted,
                      fontSize: 11,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 5,
                    }}
                  >
                    <Scissors size={12} />
                    {showCutMarks ? "Cut Guides ON" : "Cut Guides OFF"}
                  </button>
                </div>

                <div
                  style={{
                    gridColumn: "1 / -1",
                    display: "grid",
                    gap: 6,
                    paddingTop: 4,
                    borderTop: `1px solid ${C.border}`,
                  }}
                >
                  <button
                    onClick={() => setCutterMode(!cutterMode)}
                    disabled={Boolean(reprint)}
                    aria-pressed={cutterMode}
                    style={{
                      width: "100%",
                      padding: "7px 8px",
                      background: cutterMode ? "var(--tint-blue)" : "var(--control)",
                      border: `1px solid ${cutterMode ? C.cyan : C.border}`,
                      borderRadius: 5,
                      color: cutterMode ? C.cyan : C.white,
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                    }}
                  >
                    <Scissors size={12} />
                    {cutterMode ? "Vinyl cutter sheet: marks ON" : "Vinyl cutter sheet: marks OFF"}
                  </button>

                  {cutterMode && (
                    <>
                      <label
                        style={{ fontSize: 10, fontWeight: 700, color: C.muted, textTransform: "uppercase" }}
                        htmlFor="cutter-origin"
                      >
                        Cutter origin mark
                      </label>
                      <select
                        id="cutter-origin"
                        value={cutterCorner}
                        onChange={(e) => setCutterCorner(e.target.value)}
                        style={{
                          width: "100%",
                          padding: "6px 8px",
                          background: "var(--control)",
                          border: `1px solid ${C.border}`,
                          borderRadius: 5,
                          color: C.white,
                          fontSize: 11,
                          outline: "none",
                        }}
                      >
                        {Object.entries(ORIGIN_CORNERS).map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                        <button onClick={() => downloadCutFiles("plt")} style={cutterButton}>
                          <Download size={12} /> Cut file (.plt)
                        </button>
                        <button onClick={() => downloadCutFiles("svg")} style={cutterButton}>
                          <Download size={12} /> Cut file (.svg)
                        </button>
                        <button
                          onClick={() =>
                            downloadTextFile(
                              "babin-cutter-alignment-test.plt",
                              buildAlignmentTestHpgl(cutterProfile),
                              "application/octet-stream"
                            )
                          }
                          style={{ ...cutterButton, gridColumn: "1 / -1" }}
                        >
                          <Download size={12} /> Alignment test (.plt)
                        </button>
                      </div>
                      <details style={{ fontSize: 11, lineHeight: 1.45, color: C.muted }}>
                        <summary style={{ cursor: "pointer", color: C.white, fontWeight: 700 }}>
                          How to print and cut
                        </summary>
                        <ol style={{ margin: "6px 0 0 16px", padding: 0 }}>
                          <li>
                            Print the sheet at 100% (Actual size, no scaling). The ruler at the bottom must measure 100
                            mm.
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
                      </details>
                    </>
                  )}
                </div>

                {!reprint && (
                  <SheetReuseEditor
                    value={reuse}
                    onChange={setReuse}
                    pageW={sheetDims.w}
                    pageH={sheetDims.h}
                    paperSize={paperSize}
                    orientation={orientation}
                    showToast={showToast}
                    isPhone={isPhone}
                  />
                )}
              </>
            )}
          </div>

          {/* Queued Items List */}
          <div style={{ padding: 8 }}>
            {!reprint && queue.length > 0 && (
              <label style={{ fontSize: 12, display: "block", marginBottom: 6 }}>
                <input type="checkbox" checked={showThumbnails} onChange={(e) => setShowThumbnails(e.target.checked)} />{" "}
                Show label thumbnails
              </label>
            )}
            {!reprint && queue.length > 0 && (
              <label style={{ display: "block", fontSize: 12, marginBottom: 8 }}>
                Sort queue{" "}
                <select
                  aria-label="Sort queue"
                  value={queueSort}
                  onChange={(e) => setQueueSort(e.target.value)}
                  style={{
                    width: "100%",
                    marginTop: 4,
                    padding: 6,
                    background: "var(--control)",
                    color: C.white,
                    border: `1px solid ${C.border}`,
                    borderRadius: 6,
                  }}
                >
                  <option value="original">Original order</option>
                  {[
                    ["name", "Equipment name"],
                    ["sku", "SKU"],
                    ["template", "Template name"],
                    ["size", "Sticker size"],
                    ["qty", "Quantity"],
                  ].flatMap(([key, label]) => [
                    <option key={key + ":asc"} value={key + ":asc"}>
                      {label} ↑
                    </option>,
                    <option key={key + ":desc"} value={key + ":desc"}>
                      {label} ↓
                    </option>,
                  ])}
                </select>
              </label>
            )}
            {undoRemoval && !reprint && queue === undoRemoval.after && (
              <div
                role="status"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 8,
                  padding: "6px 8px",
                  marginBottom: 6,
                  border: `1px solid ${C.border}`,
                  borderRadius: 6,
                  background: "var(--surface2)",
                  fontSize: 11,
                  color: C.white,
                }}
              >
                <span>Removed {undoRemoval.label} from the queue.</span>
                <button
                  type="button"
                  onClick={undoQueueRemoval}
                  style={{ ...cutterButton, minHeight: 32, padding: "4px 10px", whiteSpace: "nowrap" }}
                >
                  Undo
                </button>
              </div>
            )}
            {reprint ? (
              <ReprintNotice reprint={reprint} onCancel={cancelReprint} />
            ) : queue.length === 0 ? (
              <div style={{ padding: 40, textAlign: "center", color: C.muted, fontSize: 12 }}>
                Your print queue is empty.
                <br />
                <br />
                Go to <strong>Library</strong> or <strong>Designer</strong> to add stickers here.
              </div>
            ) : (
              (selection ? selection.entries.map((entry, idx) => ({ entry, idx })) : sortedQueue).map(
                ({ entry, idx }) => {
                  const t = TEMPLATES[resolveTemplateId(entry.templateId)] || TEMPLATES.t3;
                  // Named in each control's label, so a screen reader says which line it changes.
                  const itemName = entry.item?.name ?? entry.item?.sku ?? "item";
                  const osReason = "OS asset: use job history for a deliberate reprint";
                  return (
                    <div
                      key={idx}
                      data-testid="print-queue-row"
                      style={{
                        padding: "10px 12px",
                        background: "var(--surface2)",
                        border: `1px solid ${C.border}`,
                        borderRadius: 8,
                        marginBottom: 6,
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      {!selection && (
                        <input
                          type="checkbox"
                          aria-label={"Select queue row " + (entry.item?.sku || "") + " " + t.name}
                          checked={rowSelection.includes(idx)}
                          onChange={() => toggleRow(idx)}
                        />
                      )}
                      {showThumbnails && idx < 100 && (
                        <div
                          data-testid="queue-thumbnail"
                          aria-hidden="true"
                          style={{
                            flexShrink: 0,
                            pointerEvents: "none",
                            background: "#fff",
                            overflow: "hidden",
                            width: Math.min(100, t.w * 1.3),
                          }}
                        >
                          <StickerRender
                            templateId={entry.templateId}
                            item={{ ...entry.item, sku: sequenceRange(entry).first }}
                            scale={Math.min(1.3, 100 / t.w)}
                            theme={themeOverride !== "auto" ? themeOverride : entry.options?.theme || "light"}
                            codeType={codeOverride !== "auto" ? codeOverride : entry.options?.codeType || "qr"}
                            logoPlacement={entry.options?.logoPlacement || settings?.logoPlacement || "left"}
                            fontScale={entry.options?.fontScale || settings?.fontScale || "standard"}
                            settings={settings}
                          />
                        </div>
                      )}
                      <div style={{ minWidth: 0, flex: "1 1 120px" }}>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 700,
                            color: C.white,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {entry.item?.name}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3 }}>
                          <span
                            data-testid="queue-asset-sku"
                            style={{ fontSize: 11, fontFamily: "'BR Inter', sans-serif", color: C.yellow }}
                          >
                            {entry.item?.sku}
                          </span>
                          <span style={{ fontSize: 10, color: C.muted }}>
                            • {t.name} ({t.size})
                          </span>
                        </div>
                        {entry.item?.osUnitId && (
                          <div style={{ fontSize: 10, lineHeight: 1.35, color: C.muted, marginTop: 3 }}>
                            Asset: {parseInt(entry.qty, 10) || 1}{" "}
                            {(parseInt(entry.qty, 10) || 1) === 1 ? "unit" : "units"}, reprint from job history
                          </div>
                        )}
                        {entry.sequenceConfig?.enabled && (
                          <div style={{ fontSize: 10, color: C.muted }}>
                            {sequenceRange(entry).first} → {sequenceRange(entry).last}
                          </div>
                        )}
                        {!selection && editableNumbering(entry) && (
                          <button
                            type="button"
                            style={{ ...cutterButton, marginTop: 4 }}
                            disabled={!historyReady || printing || exporting}
                            onClick={() => openNumbering(entry, idx)}
                          >
                            Numbering
                          </button>
                        )}
                      </div>

                      {!selection && (
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                          {/* Quantity controls */}
                          <div style={{ display: "flex", alignItems: "center" }}>
                            <button
                              onClick={() => {
                                const qty = parseInt(entry.qty, 10) || 1;
                                if (qty > 1) {
                                  changeQty(idx, qty - 1);
                                } else {
                                  removeQueueLine(idx);
                                }
                              }}
                              style={{
                                ...hitArea(isPhone),
                                padding: "3px 6px",
                                background: "var(--control2)",
                                border: `1px solid ${C.border}`,
                                color: C.white,
                                borderRadius: "4px 0 0 4px",
                                cursor: "pointer",
                              }}
                              disabled={printing || exporting || isOsUnit(entry.item)}
                              title="Decrease quantity"
                              aria-label={`Decrease quantity of ${itemName}`}
                            >
                              <Icon as={Minus} />
                            </button>
                            <input
                              key={`${idx}:${entry.qty}`}
                              aria-label={"Quantity for " + entry.item?.sku + " " + t.name}
                              type="number"
                              min="1"
                              max={maxQueueQuantity(entry)}
                              defaultValue={parseInt(entry.qty, 10) || 1}
                              disabled={isOsUnit(entry.item) || printing || exporting}
                              onBlur={(e) => {
                                if (Number(e.target.value) !== Number(entry.qty)) {
                                  changeQty(idx, e.target.value);
                                  e.target.value = String(Number(entry.qty) || 1);
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") e.currentTarget.blur();
                              }}
                              style={{
                                width: 44,
                                padding: "4px 2px",
                                background: "var(--control)",
                                border: `1px solid ${C.border}`,
                                color: C.white,
                                fontSize: 12,
                                textAlign: "center",
                              }}
                            />
                            <button
                              onClick={() => {
                                const qty = parseInt(entry.qty, 10) || 1;
                                changeQty(idx, qty + 1);
                              }}
                              style={{
                                ...hitArea(isPhone),
                                padding: "3px 6px",
                                background: "var(--control2)",
                                border: `1px solid ${C.border}`,
                                color: C.white,
                                borderRadius: "0 4px 4px 0",
                                cursor: "pointer",
                              }}
                              disabled={
                                printing ||
                                exporting ||
                                isOsUnit(entry.item) ||
                                Number(entry.qty) >= maxQueueQuantity(entry)
                              }
                              title={entry.item?.osUnitId ? osReason : "Increase quantity"}
                              aria-label={entry.item?.osUnitId ? osReason : `Increase quantity of ${itemName}`}
                            >
                              <Icon as={Plus} />
                            </button>
                          </div>

                          <button
                            onClick={() => removeQueueLine(idx)}
                            style={{
                              ...hitArea(isPhone),
                              background: "none",
                              border: "none",
                              color: C.muted,
                              cursor: "pointer",
                              padding: 3,
                            }}
                            disabled={printing || exporting}
                            title="Remove from queue"
                            aria-label={`Remove ${itemName} from queue`}
                          >
                            <Icon as={CONCEPT_ICONS.remove} />
                          </button>
                        </div>
                      )}
                      {!selection && editLine?.idx === idx && (
                        <div
                          style={{
                            width: "100%",
                            padding: 8,
                            border: `1px solid ${C.border}`,
                            borderRadius: 5,
                            display: "grid",
                            gap: 6,
                          }}
                        >
                          <label style={{ fontSize: 12 }}>
                            <input
                              type="checkbox"
                              checked={editLine.enabled}
                              onChange={(e) => setEditLine((prev) => ({ ...prev, enabled: e.target.checked }))}
                            />{" "}
                            Number each unit
                          </label>
                          {editLine.enabled && (
                            <>
                              <label style={{ fontSize: 12 }}>
                                Start number{" "}
                                <input
                                  aria-label="Start number"
                                  type="number"
                                  min="1"
                                  max="999999"
                                  value={editLine.start}
                                  onChange={(e) => setEditLine((prev) => ({ ...prev, start: e.target.value }))}
                                  style={{ width: 70 }}
                                />
                              </label>
                              <label style={{ fontSize: 12 }}>
                                Number padding{" "}
                                <input
                                  aria-label="Number padding"
                                  type="number"
                                  min="1"
                                  max="8"
                                  value={editLine.pad}
                                  onChange={(e) => setEditLine((prev) => ({ ...prev, pad: e.target.value }))}
                                  style={{ width: 55 }}
                                />
                              </label>
                              <span style={{ fontSize: 11, color: C.muted }}>
                                Uses the existing SKU prefix. Previously recorded labels cannot be renumbered.
                              </span>
                            </>
                          )}
                          <button type="button" style={cutterButton} onClick={saveNumbering}>
                            Save numbering
                          </button>
                          <button type="button" style={cutterButton} onClick={() => setEditLine(null)}>
                            Cancel numbering
                          </button>
                        </div>
                      )}
                    </div>
                  );
                }
              )
            )}
            {/* ST-11: the job history of this page: totals, the steps taken on each job, and its reprints */}
            <details
              ref={jobHistoryRef}
              id="job-history"
              open={jobHistoryOpen}
              onToggle={(e) => setJobHistoryOpen(e.currentTarget.open)}
              style={{
                marginTop: 10,
                border: `1px solid ${C.border}`,
                borderRadius: 8,
                padding: "8px 10px",
                background: "var(--surface2)",
              }}
            >
              <summary style={{ fontSize: 12, fontWeight: 800, color: C.white, cursor: "pointer" }}>
                Job history
              </summary>
              <div style={{ marginTop: 8, maxHeight: 420, overflowY: "auto" }}>
                <JobHistoryPanel
                  history={history}
                  showToast={showToast}
                  paperSize={paperSize}
                  cutterOn={cutterOn}
                  orientation={orientation}
                  reprintBlocked={Boolean(reprint)}
                  onStartReprint={startReprint}
                  isPhone={isPhone}
                />
              </div>
            </details>
          </div>

          {/* All long diagnostics remain scrollable, never push the main action offscreen. */}
          <div style={{ padding: 12 }}>
            {paperSize === "Roll" && !plan.ok && !reprint && (
              <button
                style={{ ...cutterButton, width: "100%", minHeight: 44, marginBottom: 8 }}
                onClick={() => {
                  setPaperSize("A4");
                  setPreviewPage(0);
                }}
              >
                Use A4 sheet instead
              </button>
            )}
            {stickerList.length > 0 && (
              <PreflightPanel
                plan={plan}
                batch={batch}
                setBatch={setBatch}
                onMarkCopies={reprint || selection ? null : markAsCopies}
                media={media}
              />
            )}
            <AwaitingPrints history={history} showToast={showToast} isPhone={isPhone} />
            {history.status === "error" && (
              <div role="alert" style={{ fontSize: 11, lineHeight: 1.4, color: C.red, marginBottom: 8 }}>
                {history.error} Printing is paused until the job history can be read.
              </div>
            )}
            {isElectron && stickerList.length > 0 && (
              <button
                onClick={() => exportJobBundle("bundle")}
                disabled={!canPrint}
                title={canPrint ? "Save the print PDF, the cut files and a manifest as one zip" : printBlockedReason()}
                style={{
                  width: "100%",
                  marginTop: 8,
                  padding: "9px",
                  background: "var(--control)",
                  border: `1px solid ${C.border}`,
                  borderRadius: 8,
                  color: canPrint ? C.white : C.muted,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: canPrint ? "pointer" : "not-allowed",
                }}
              >
                Save job bundle (.zip)
              </button>
            )}
            {plan.ok && plan.manifest.expected.length > 0 && (
              // ST-03: check the printed labels against this job. A new job gets a new check (key).
              <details
                ref={scanCheckRef}
                id="scan-check"
                open={scanCheckOpen}
                onToggle={(e) => setScanCheckOpen(e.currentTarget.open)}
                style={{ marginTop: 12 }}
              >
                <summary style={{ fontSize: 12, fontWeight: 800, color: C.white, cursor: "pointer" }}>
                  Scan check after printing
                </summary>
                <div style={{ marginTop: 8 }}>
                  <ScanCheck key={plan.jobId} manifest={plan.manifest} />
                </div>
              </details>
            )}
          </div>
        </div>
        {/* Fixed primary action; diagnostics above it scroll independently. */}
        <div
          data-testid="print-action-bar"
          style={{
            flexShrink: 0,
            padding: "8px 12px",
            borderTop: `1px solid ${C.border}`,
            background: "var(--surface)",
            paddingBottom: "max(8px, env(safe-area-inset-bottom))",
          }}
        >
          {(!canPrint || dispatchError) && (
            <div
              role="status"
              data-testid="print-block-reason"
              style={{
                fontSize: 11,
                color: C.yellow,
                lineHeight: 1.35,
                marginBottom: 6,
                maxHeight: 64,
                overflowY: "auto",
                overflowWrap: "anywhere",
              }}
            >
              {dispatchError || (!stickerList.length ? "Add stickers to the queue first." : printBlockedReason())}
            </div>
          )}
          {repair && (
            <button
              data-testid="repair-mixed-sizes"
              style={{ ...cutterButton, width: "100%", minHeight: 36, marginBottom: 6 }}
              onClick={() => {
                setQueue(repair.queue);
                setDispatchError("");
                showToast("Mixed sizes prepared with separate physical label identities.");
              }}
            >
              Prepare existing mixed sizes ({repair.changed} lines)
            </button>
          )}
          {isElectron && stickerList.length > 0 && (
            <button
              type="button"
              style={{ ...cutterButton, width: "100%", minHeight: 34, marginBottom: 6 }}
              disabled={!canPrint}
              onClick={() => exportJobBundle("pdf")}
            >
              {exporting ? "Exporting…" : "Save print-ready PDF"}
            </button>
          )}
          {selection && (
            <div style={{ fontSize: 11, color: C.muted, marginBottom: 4 }}>
              Printing selected labels only · original queue retained.
            </div>
          )}
          {canPrint && keysInfo.warnings?.length > 0 && (
            <div
              role="status"
              data-testid="repeat-copies-warning"
              style={{ fontSize: 11, color: C.yellow, marginBottom: 6 }}
            >
              Extra copies of the same local asset will print. Each copy has its own history entry; the scanned SKU is
              unchanged.
            </div>
          )}
          {canPrint && readiness?.warnings?.length > 0 && (
            <div
              role="status"
              data-testid="already-printed-warning"
              style={{ fontSize: 11, lineHeight: 1.35, color: C.yellow, marginBottom: 6 }}
            >
              ⚠ {readiness.warnings.length} selected sticker(s) were already printed. You can print them again; the
              earlier history is kept.
            </div>
          )}
          <button
            data-testid="primary-print-button"
            onClick={handlePrint}
            disabled={!canPrint}
            title={canPrint ? undefined : printBlockedReason()}
            style={{
              minHeight: 44,
              width: "100%",
              padding: "12px",
              background: canPrint ? C.red : "var(--control2)",
              border: "none",
              borderRadius: 8,
              color: "#FFFFFF",
              fontSize: 14,
              fontWeight: 800,
              cursor: canPrint ? "pointer" : "not-allowed",
              boxShadow: stickerList.length > 0 ? "0 4px 14px rgba(215,25,32,0.4)" : "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            }}
          >
            <Icon as={Printer} size="md" />{" "}
            {printing
              ? "Preparing print…"
              : `Print ${stickerList.length} Stickers (${totalPages} ${paperSize === "Roll" ? "Label" : "Page"}${totalPages === 1 ? "" : "s"})`}
          </button>
        </div>
      </aside>

      {/* Left: Print Sheet & Roll Visual Preview */}
      <section className="studio-preview" data-testid="print-preview" aria-label="Print preview">
        <div className="studio-preview-head">
          <span>Print preview</span>
          <span>
            {paperSize === "Roll" ? "Thermal roll" : paperSize + " sheet"} · {stickerList.length} labels
          </span>
        </div>
        {/* Visual Sheet Canvas */}
        <div
          ref={previewViewport}
          className="studio-preview-scroll studio-pan-canvas"
          data-testid="print-preview-canvas"
          {...navigation.panProps}
          style={{ justifyContent: "flex-start", alignItems: "flex-start" }}
        >
          {stickerList.length === 0 ? (
            <div style={{ color: C.muted, fontSize: 13, margin: "auto" }}>No stickers to display</div>
          ) : paperSize === "Roll" ? (
            // Continuous Roll Single Label Preview
            <div
              style={{
                flexShrink: 0,
                margin: "auto",
                boxShadow: "0 15px 40px rgba(0,0,0,0.25)",
                borderRadius: 6,
              }}
            >
              {currentPage?.items?.[0] && (
                <StickerRender
                  templateId={currentPage.items[0].entry.templateId}
                  item={{ ...currentPage.items[0].entry.item, sku: currentPage.items[0].entry.sku }}
                  scale={3.78 * previewZoom * (isPhone ? 0.45 : 1) * 1.5}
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
              style={{
                width: paperDims.w * 3.78 * (previewZoom * (isPhone ? 0.45 : 1)),
                height: paperDims.h * 3.78 * (previewZoom * (isPhone ? 0.45 : 1)),
                backgroundColor: "#FFFFFF",
                margin: "auto",
                flexShrink: 0,
                boxShadow: "0 20px 50px rgba(0,0,0,0.25)",
                position: "relative",
                boxSizing: "border-box",
              }}
            >
              {activePageIdx === 0 &&
                plan.usedAreas.map((r, i) => (
                  <div
                    key={`used${i}`}
                    title="Already used"
                    style={{
                      position: "absolute",
                      left: r.x * 3.78 * (previewZoom * (isPhone ? 0.45 : 1)),
                      top: r.y * 3.78 * (previewZoom * (isPhone ? 0.45 : 1)),
                      width: r.w * 3.78 * (previewZoom * (isPhone ? 0.45 : 1)),
                      height: r.h * 3.78 * (previewZoom * (isPhone ? 0.45 : 1)),
                      background: "repeating-linear-gradient(45deg, rgba(0,0,0,0.18) 0 4px, rgba(0,0,0,0.05) 4px 8px)",
                    }}
                  />
                ))}
              {currentPage?.items?.map((placed, pIdx) =>
                renderPlaced(placed, pIdx, 3.78 * (previewZoom * (isPhone ? 0.45 : 1)))
              )}
              {cutterMode && (
                <CutterMarks
                  pageW={paperDims.w}
                  pageH={paperDims.h}
                  corner={cutterCorner}
                  width={paperDims.w * 3.78 * (previewZoom * (isPhone ? 0.45 : 1))}
                  height={paperDims.h * 3.78 * (previewZoom * (isPhone ? 0.45 : 1))}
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
    </div>
  );
}

// What the planner found, shown above the Print button: ready, or what to fix first.
function PreflightPanel({ plan, batch, setBatch, onMarkCopies, media = null }) {
  const problems = [...plan.unplaced.map((u) => `${u.sku} (${u.size}) ${u.reason}. ${u.fix}`), ...plan.errors];
  const shown = problems.slice(0, 6);
  const line = { fontSize: 11, lineHeight: 1.4, color: C.white, margin: "2px 0" };
  const hasIdentityIssues =
    plan.identity.duplicates.length ||
    plan.identity.collisions.length ||
    plan.identity.clashes.length ||
    plan.identity.newCodes.length;
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        marginBottom: 10,
        padding: "8px 10px",
        border: `1px solid ${plan.ok ? C.border : C.red}`,
        borderRadius: 6,
        background: "var(--surface2)",
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 800, color: plan.ok ? C.green : C.red }}>
        {plan.ok
          ? `Ready: ${plan.counts.placed} label${plan.counts.placed === 1 ? "" : "s"} on ${plan.pages.length} ${plan.paperSize === "Roll" ? "roll label" : "sheet"}${plan.pages.length === 1 ? "" : "s"}`
          : `Fix ${problems.length} problem${problems.length === 1 ? "" : "s"} before printing`}
      </div>
      <div style={{ fontSize: 10, color: C.muted, marginBottom: 4 }}>
        Job {plan.jobId}
        {plan.paperSize !== "Roll" && plan.pages.length > 0 && (
          <>
            {" · "}paper use {Math.round(plan.stats.utilization * 100)}% · waste{" "}
            {Math.round(plan.stats.wasteArea / 100)} cm²
            {plan.stats.rotated ? ` · ${plan.stats.rotated} turned` : ""}
          </>
        )}
        {plan.ok && plan.paperSize === "Roll" && plan.rollLengthMm > 0 && (
          <>
            {" · "}about {rollLengthText(plan.rollLengthMm)} of roll{plan.batches > 1 ? " for this batch" : ""}{" "}
            (estimate)
          </>
        )}
      </div>
      {media && (
        <div style={{ fontSize: 10, color: C.muted, marginBottom: 4 }}>
          Stock: {media.name}, version {media.version}. {describeMedia(media)}
        </div>
      )}
      {shown.map((p, i) => (
        <div key={i} style={line}>
          • {p}
        </div>
      ))}
      {problems.length > shown.length && (
        <div style={{ ...line, color: C.muted }}>and {problems.length - shown.length} more</div>
      )}
      {onMarkCopies &&
        plan.identity.duplicates.map((d) => (
          <button
            key={`${d.sku}|${d.templateId}`}
            onClick={() => onMarkCopies(d.entryIndexes)}
            style={{ ...cutterButton, marginTop: 4, width: "100%" }}
            title="Use this when you want several labels with the same code, such as a reprint or two labels for one unit"
          >
            {d.sku} x {d.count} are deliberate copies
          </button>
        ))}
      {plan.warnings.map((w, i) => (
        <div key={`w${i}`} style={{ ...line, color: C.yellow }}>
          ! {w}
        </div>
      ))}
      {plan.identity.sequences.length > 0 && (
        <details style={{ marginTop: 4 }}>
          <summary style={{ fontSize: 11, color: C.white, cursor: "pointer" }}>Numbered codes</summary>
          {plan.identity.sequences.map((q) => (
            <div key={q.entryIndex} style={line}>
              {q.name}: {q.first} to {q.last} ({q.count})
            </div>
          ))}
        </details>
      )}
      {hasIdentityIssues ? (
        <button
          onClick={() =>
            downloadTextFile(`${plan.jobId}-code-report.csv`, identityReportCsv(plan.identity), "text/csv")
          }
          style={{ ...cutterButton, marginTop: 6, width: "100%" }}
        >
          <Download size={12} /> Code report (.csv)
        </button>
      ) : null}
      {plan.batches > 1 && (
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
          <label htmlFor="print-batch" style={{ fontSize: 11, color: C.white }}>
            Batch
          </label>
          <select
            id="print-batch"
            value={batch}
            onChange={(e) => setBatch(parseInt(e.target.value, 10) || 0)}
            style={{
              flex: 1,
              padding: "4px 6px",
              background: "var(--control)",
              border: `1px solid ${C.border}`,
              borderRadius: 5,
              color: C.white,
              fontSize: 11,
            }}
          >
            {Array.from({ length: plan.batches }, (_, i) => (
              <option key={i} value={i}>
                {i + 1} of {plan.batches}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

export default PrintView;

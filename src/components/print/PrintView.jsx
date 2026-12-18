import React, { useState, useRef, useMemo, useEffect, useLayoutEffect } from "react";
import { RowDensityControl, useRowDensity } from "../common/RowDensityControl.jsx";
import {
  Trash2,
  Scissors,
  X,
  Printer,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Download,
  FlaskConical,
  Lock,
  Minus,
  Plus,
  Tag,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import { TEMPLATES, layoutTemplate, parseSkuSeed, blackOnThermal } from "../../config/tokens.js";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  InlineAlert,
  Menu,
  Select,
  StatusChip,
} from "../common/index.js";
import { StickerRender } from "../sticker/StickerRender.jsx";
import { PlacedSticker } from "./PlacedSticker.jsx";
import { SheetReuseEditor } from "./SheetReuseEditor.jsx";
import { SheetThumbnails } from "./SheetThumbnails.jsx";
import { CutterMarks } from "./CutterMarks.jsx";
import { ScanCheck } from "../verify/ScanCheck.jsx";
import { LabelLookup } from "../verify/LabelLookup.jsx";
import { planJob, planBlockReason, rollLengthText } from "../../utils/jobPlanner.js";
import { sortQueueEntries } from "../../utils/queueSort.js";
import { usePreviewNavigation } from "../../hooks/usePreviewNavigation.js";
import {
  editableNumbering,
  editQueueNumbering,
  hasRecordedHistory,
  keyOfLabel,
  maxQueueQuantity,
  queueForSelectedKeys,
  queueQuantity,
  sequenceRange,
  validateQueueIdentity,
} from "../../utils/queueEditing.js";
import { isOsUnit } from "../../utils/osUnitImport.js";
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
import { PRINT_SECTIONS, PRINT_TABS, printTabForSection } from "../../utils/navigation.js";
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
  editedLineCount,
  isEditedLine,
  resetAllLineStyles,
  resetLineStyle,
  setLineStyle,
  styledEntry,
  styledQueue,
} from "../../utils/labelStyle.js";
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
import { usePrintCalibration } from "../calibration/useCalibrationProfiles.js";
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
  renderPrintPdf,
  reservePrintWindow,
  rollPageName,
  rollRowPageName,
  saveSheetOrientation,
  savedSheetOrientation,
  sheetDimensions,
  outputsEmptyHint,
  printButtonLabel,
} from "../../utils/printUtils.js";

// Preview scale: pixels per millimetre at 100% zoom on screen. Printing uses ARTWORK_PX_PER_MM instead.
const SCREEN_PX_PER_MM = 3.78;
// Why an OS asset's count cannot be raised here. Shown as the visible line and as the disabled control's name.
const OS_ASSET_RAISE_REASON = "OS asset: use job history for a deliberate reprint";
// Shown while a selection job is prepared: queue edits wait until "Back to full queue".
const QUEUE_LOCKED_REASON =
  "Quantity and numbering are paused while a selection is prepared. Back to full queue to change them.";
// A selection's copies are repacked, so the disabled Numbering control also says numbering is not offered on them.
const SELECTED_NUMBERING_REASON = `${QUEUE_LOCKED_REASON} Numbering is not offered on selected copies, which are repacked copies.`;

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

const SORT_FIELDS = [
  ["name", "Equipment name"],
  ["sku", "SKU"],
  ["template", "Template name"],
  ["size", "Sticker size"],
  ["qty", "Quantity"],
];
const SORT_OPTIONS = [
  { value: "original", label: "Original order" },
  ...SORT_FIELDS.flatMap(([key, label]) => [
    { value: `${key}:asc`, label: `${label} ↑` },
    { value: `${key}:desc`, label: `${label} ↓` },
  ]),
];

export function PrintView({
  queue,
  setQueue,
  showToast,
  isPhone,
  settings,
  items = [],
  focusSection = null,
  onOpenLibrary,
  dialogOpen = false,
  onBusyChange, // told true while a print or PDF export runs, so the update guard can wait for it
}) {
  const [queueDensity, setQueueDensity] = useRowDensity("print-queue");
  const [controlsOpen, setControlsOpen] = useState(true);
  // ST-20: the page has three tabs: the queue, the job history and the scan check (Verify). A deep link opens the tab
  // of its section. The section then takes focus once it has loaded (see the pending section below), and a tab press
  // does the same, so the scan box takes the cursor when Verify is chosen.
  const [tab, setTab] = useState(() => printTabForSection(focusSection?.id));
  const [pendingSection, setPendingSection] = useState(null);
  // The job history is a disclosure that stays closed when its tab is pressed. Only a deep link opens it (see below).
  const [historyOpen, setHistoryOpen] = useState(() => focusSection?.id === PRINT_SECTIONS.JOB_HISTORY);
  const jobHistoryRef = useRef(null);
  const scanCheckRef = useRef(null);
  const tabRefs = useRef([]);
  useEffect(() => {
    if (!focusSection) return;
    setTab(printTabForSection(focusSection.id));
    setPendingSection(focusSection.id);
    // Only a deep link opens the job history. A tab press also sets the pending section, so that cannot tell the two
    // apart; focusSection is set by openPrintSection alone.
    if (focusSection.id === PRINT_SECTIONS.JOB_HISTORY) setHistoryOpen(true);
  }, [focusSection]);
  // The tabs share one scroll area, so a tab opens at its top and not where the last one was left.
  const scrollAreaRef = useRef(null);
  useLayoutEffect(() => {
    if (scrollAreaRef.current) scrollAreaRef.current.scrollTop = 0;
  }, [tab]);
  // A press chooses the tab and focuses its section (the scan box for Verify). Arrow keys only move between the tabs,
  // so they keep the focus on the tab they reach.
  const selectTab = (id, { focusSection = true } = {}) => {
    setTab(id);
    const section = PRINT_TABS.find((item) => item.id === id)?.section;
    if (focusSection && section) setPendingSection(section);
  };
  // Arrow keys, Home and End move between the tabs and choose the tab they reach (WAI-ARIA tabs).
  const onTabKeyDown = (event, index) => {
    const count = PRINT_TABS.length;
    const moves = { ArrowRight: (index + 1) % count, ArrowLeft: (index + count - 1) % count, Home: 0, End: count - 1 };
    if (!Object.hasOwn(moves, event.key)) return;
    event.preventDefault();
    const next = moves[event.key];
    tabRefs.current[next]?.focus();
    selectTab(PRINT_TABS[next].id, { focusSection: false });
  };
  const [paperSize, setPaperSize] = useState(() => settings?.paperSize || "A4"); // "A4" | "A3" | "Letter" | "Roll"
  // ST-C04 Edit All: the colour for all labels. "auto" keeps each line's own colour; lines edited one by one keep theirs.
  const [themeOverride, setThemeOverride] = useState("auto"); // "auto" | "dark" | "light" | "warning"
  // ST-C04 Edit One: the queue line whose style editor is open, or null.
  const [styleLine, setStyleLine] = useState(null);
  const [showCutMarks, setShowCutMarks] = useState(false);
  const [sheetGap, setSheetGap] = useState(1.5); // mm
  const [sheetMargin, setSheetMargin] = useState(5); // mm
  const [previewPage, setPreviewPage] = useState(0);
  const [previewZoom, setPreviewZoom] = useState(0.7);
  const previewViewport = useRef(null);
  const [exporting, setExporting] = useState(false);
  // The queue list can be sorted for review without reordering the queue itself, so the printed sheet keeps the
  // order the operator built. "original", or "key:asc" / "key:desc" for a queue-independent key (name, sku, template,
  // size or qty).
  const [queueSort, setQueueSort] = useState("original");
  const sortedQueue = useMemo(() => {
    const [key, dir] = queueSort === "original" ? ["queue", "asc"] : queueSort.split(":");
    return sortQueueEntries(queue, { key, dir });
  }, [queue, queueSort]);
  const [showThumbnails, setShowThumbnails] = useState(true);
  // Queue rows and labels on the current preview page picked for a selective print.
  const [rowSelection, setRowSelection] = useState([]);
  const [labelSelection, setLabelSelection] = useState([]);
  // A selective print: the picked labels, repacked on their own sheets. null for the whole queue.
  const [scope, setScope] = useState(null);
  const [editLine, setEditLine] = useState(null);
  // Errors about a queue line or a selection stay in the queue card, where the operator is looking.
  const [queueError, setQueueError] = useState("");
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
  // Errors stay where the action is (DESIGN_PLAN A8). Success is the only thing a toast says.
  const [cutError, setCutError] = useState("");
  const [bundleError, setBundleError] = useState("");
  const [stockError, setStockError] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  // Removing a queue line can be undone for a few seconds. Undo only restores the queue if it has not changed since.
  const [undoRemoval, setUndoRemoval] = useState(null); // { before, after, label } | null
  // ST-04 / ST-05: saved calibration (null = none saved, prints and cuts exactly as before)
  const { printerProfile, cutterProfile, calibrationError, failed: calibrationFailed } = usePrintCalibration(paperSize);
  // ST-11: the job history. A print is recorded before the dialog opens, and counts only once the operator confirms
  // the labels came out (see src/utils/jobHistory.js).
  const history = useJobHistory();
  const isElectron = Boolean(typeof window !== "undefined" && window.desktopPrint?.isElectron);
  // A reprint takes its queue from a saved job, so each label keeps its SKU and copy number. null when not reprinting.
  const [reprint, setReprint] = useState(null);
  const selection = scope?.source === queue && !reprint ? scope : null;
  const rawActiveQueue = reprint ? reprint.queue : selection ? selection.entries : queue;
  // Every line as it prints, with the colour for all labels and its own edit applied (src/utils/labelStyle.js). The plan,
  // the preview, the print and the job history all use this, so they agree. A reprint prints exactly as it was recorded.
  const activeQueue = useMemo(
    () => styledQueue(rawActiveQueue, reprint ? "auto" : themeOverride),
    [rawActiveQueue, reprint, themeOverride]
  );
  // A new queue (any edit to it) ends a selection and clears the picks, so they never point at stale lines.
  useEffect(() => {
    setScope(null);
    setRowSelection([]);
    setLabelSelection([]);
    setEditLine(null);
    setStyleLine(null);
    setQueueError("");
  }, [queue]);
  useEffect(() => {
    if (!undoRemoval) return undefined;
    const timer = setTimeout(() => setUndoRemoval(null), 6000);
    return () => clearTimeout(timer);
  }, [undoRemoval]);

  // One plan for the preview, printing and cut files: every label, where it goes, and anything
  // that must be fixed first (see src/utils/jobPlanner.js).
  const [batch, setBatch] = useState(0);
  // A partly used first sheet (ST-08): null for fresh sheets.
  const [reuse, setReuse] = useState(null);
  const cutterOn = cutterMode && paperSize !== "Roll";
  // Which correction this job lacks. A cutter read that failed matters only to a job that cuts.
  const printerUncorrected = calibrationFailed.includes("printer");
  const cutterUncorrected = calibrationFailed.includes("cutter") && cutterOn;
  const calibrationNote = printerUncorrected
    ? cutterUncorrected
      ? "This job prints without a correction."
      : "This job prints without a printer correction."
    : cutterUncorrected
      ? "Cutting uses no cutter correction."
      : null;
  // ST-09: the stock loaded for this paper (inkjet sheet, vinyl print-and-cut, or thermal roll).
  // Until the saved stock has loaded, the job plans exactly as it did before stock profiles existed.
  const { store: mediaStore, commit: commitMedia, loadError: mediaLoadError } = useMediaStore();
  const mediaSlotKey = slotFor(paperSize, cutterOn);
  const media = useMemo(
    () => (mediaStore ? activeMediaFor(mediaStore, mediaSlotKey) : null),
    [mediaStore, mediaSlotKey]
  );
  const mediaChoices = useMemo(
    () => (mediaStore ? profilesForSlot(mediaStore, mediaSlotKey) : []),
    [mediaStore, mediaSlotKey]
  );
  // A sheet stock sets the margin and gap a sheet starts with; the sliders can still change them.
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
  // Whether the scan check can be shown, and why it cannot (the Verify tab says so in its place).
  const scanCheckAvailable = plan.ok && plan.manifest.expected.length > 0;
  const verifyNote =
    activeQueue.length > 0 && !plan.ok
      ? "The scan check is not available while the print job is blocked. The reason is shown by the Print button."
      : "The scan check appears once a print job with labels is queued.";
  // Acts on a section request once the sections have loaded, so the scan box is not replaced after it takes focus. It
  // also waits for an app dialog to close: taking focus from under one would send typing and Enter to the page behind it.
  const historyLoading = history.status === "loading";
  // The job count joins the summary's title once the history has loaded; it is the count the panel's totals give.
  const jobCount = history.status === "ready" ? history.view.totals.jobs : null;
  const jobHistoryTitle =
    jobCount === null ? "Job history" : `Job history, ${jobCount} ${jobCount === 1 ? "job" : "jobs"}`;
  const stockLoading = !mediaStore;
  useEffect(() => {
    if (!pendingSection || dialogOpen || historyLoading || stockLoading) return;
    if (pendingSection === PRINT_SECTIONS.SCAN_CHECK) {
      setPendingSection(null);
      // The scan box, not the heading: a scanner ends each read with Enter. With no check on screen there is no box.
      const scanBox = scanCheckRef.current?.querySelector("#scan-input");
      if (!scanBox) return;
      // The row with the box and its Record button comes fully into view, clear of the print action bar below it.
      (scanBox.closest(".imp-entry") ?? scanBox).scrollIntoView({ block: "nearest" });
      scanBox.focus({ preventScroll: true });
      return;
    }
    const panel = jobHistoryRef.current;
    if (!panel) {
      setPendingSection(null);
      return;
    }
    // The tab has just opened at its top, so the summary is in view and only takes the focus. The summary is shown
    // whether the section is open or closed, so it takes the focus either way.
    panel.querySelector(":scope > details > summary")?.focus({ preventScroll: true });
    setPendingSection(null);
  }, [pendingSection, dialogOpen, historyLoading, stockLoading, tab, activeQueue, plan]);

  const stickerList = plan.labels;
  // The orientation the job prints in is the planned page: a trimmed piece is turned by its own shape (see planJob).
  // A landscape sheet is turned round, so the calibration measured for portrait does not apply to it (its scale and
  // shift are along the page's own axes). The job prints without one, and says so.
  const landscapeSheet = plan.orientation === "landscape";
  const jobPrinterProfile = landscapeSheet ? null : printerProfile;
  const previewPages = plan.pages;
  // ST-R03: with labels side by side on the roll, each preview page is one row across it.
  const rollRows = paperSize === "Roll" && Boolean(plan.lanes);
  const rollUnit = rollRows ? "row" : "label";

  // A failed print attempt describes the inputs it was made with. Once those change, the message is stale.
  useEffect(() => {
    setDispatchError("");
  }, [queue, paperSize, media, reuse, batch, reprint]);

  // Removing a queue line can be undone (see undoQueueRemoval) for a few seconds.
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
      setQueueError("");
      showToast(`Selected ${keys.length} labels for a new layout. Review preview before printing.`);
    } catch (error) {
      setQueueError(error.message);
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
  // ST-C04 Edit One: a line's own style. Only that line changes; its designed options and identity stay as they are.
  const changeLineStyle = (idx, patch) => {
    if (reprint || selection || printing || exporting) return;
    try {
      setQueue(setLineStyle(queue, idx, patch));
    } catch (e) {
      setQueueError(e.message);
    }
  };
  const resetOneLineStyle = (idx) => {
    if (reprint || selection || printing || exporting) return;
    try {
      setQueue(resetLineStyle(queue, idx));
    } catch (e) {
      setQueueError(e.message);
    }
  };
  const editedLines = editedLineCount(queue);

  const changeQty = (idx, raw) => {
    try {
      if (reprint || selection || printing || exporting) return;
      const entry = queue[idx],
        qty = Number(raw);
      const updated = queueQuantity(entry, qty);
      setQueue((prev) => (prev === queue ? prev.map((q, i) => (i === idx ? updated : q)) : prev));
      setQueueError("");
    } catch (error) {
      setQueueError(error.message);
    }
  };
  const openNumbering = (entry, idx) => {
    const seed = parseSkuSeed(entry.item?.sku);
    setQueueError("");
    setEditLine({
      idx,
      entry,
      enabled: Boolean(entry.sequenceConfig?.enabled),
      start: entry.sequenceConfig?.start ?? seed?.start ?? 1,
      pad: entry.sequenceConfig?.pad ?? seed?.pad ?? 2,
      error: "",
    });
  };
  const saveNumbering = () => {
    if (!editLine) return;
    try {
      if (editLine.entry !== queue[editLine.idx]) throw Error("Queue changed. Reopen the editor.");
      const updated = editQueueNumbering(queue, editLine.idx, editLine, items);
      const repeated = hasRecordedHistory(updated[editLine.idx], history.view);
      setQueue(updated);
      setEditLine(null);
      setQueueError("");
      showToast(
        repeated
          ? "Numbering saved. Some codes were printed before — review before printing."
          : "Numbering updated. Review the generated codes before printing."
      );
    } catch (error) {
      const msg = error?.message || "Could not save numbering.";
      setEditLine((prev) => (prev ? { ...prev, error: msg } : prev));
      setQueueError(msg);
    }
  };
  const viewDims =
    paperSize === "Roll"
      ? rollRows
        ? { ...getPaperDimensions("Roll", currentPage?.items?.[0]?.entry?.templateId), w: plan.lanes.rowWidthMm }
        : getPaperDimensions("Roll", currentPage?.items?.[0]?.entry?.templateId)
      : paperDims;
  const viewFactor = SCREEN_PX_PER_MM * (isPhone ? 0.45 : 1) * (paperSize === "Roll" ? 1.5 : 1);
  // Actual size: a millimetre is ARTWORK_PX_PER_MM (96 dpi) on screen. The preview draws at 3.78 px per mm when the zoom
  // is 1, a roll is drawn 1.5 times larger, and a phone shows the page at 45%, so the zoom for true size is their ratio.
  const actualSizeZoom =
    ARTWORK_PX_PER_MM / SCREEN_PX_PER_MM / ((paperSize === "Roll" ? 1.5 : 1) * (isPhone ? 0.45 : 1));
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
      theme={placed.entry.options?.theme || "light"}
      codeType={placed.entry.options?.codeType || "qr"}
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
    const opts = { pageW: paperDims.w, pageH: paperDims.h, corner: cutterCorner, profile: cutterProfile };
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
      rollRowWidthMm: rollRows ? plan.lanes.rowWidthMm : null,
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
    onBusyChange?.(true);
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
          recorded.result.keys,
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
      onBusyChange?.(false);
    }
  };

  // ST-11: the job bundle for this job, saved as one zip: the print-ready PDF, the cut files, a README and a manifest.
  // Only the desktop app makes the PDF, so the export is offered there. The revision is recorded first, and the zip's
  // checksum once it is saved. format "pdf" saves only the print-ready PDF and notes it in the history.
  const exportJobBundle = async (format = "bundle") => {
    setBundleError("");
    if (!canPrint) {
      setBundleError(printBlockedReason());
      return;
    }
    if (!printRef.current) {
      setBundleError("Print contents not ready yet, please wait a moment.");
      return;
    }
    if (plan?.previewOnly) {
      setBundleError("Preview-only plans cannot be exported as production PDFs or bundles.");
      return;
    }
    if (dispatchLock.current) return;
    dispatchLock.current = true;
    setExporting(true);
    onBusyChange?.(true);
    try {
      const html = printDocument({ forPdf: true });
      const sheetEls = Array.from(
        printRef.current.querySelectorAll(paperSize === "Roll" ? ".roll-label" : ".page-sheet")
      );
      const artworkPages = readArtworkPages(sheetEls, {
        k: ARTWORK_PX_PER_MM,
        bleedMm: cutterMode ? cutterSpacingFor(settings, media).bleed : 0, // the bleed the labels are drawn with
      });
      const recorded = await history.recordAll((view) => exportDrafts(view, planCtx));
      if (!recorded.ok) {
        setBundleError(recorded.errors[0]);
        return;
      }
      const { revisionId, number } = recorded.result;
      const pdf = await renderPrintPdf(html, `Babin job ${plan.jobId}`);
      if (!pdf.ok) {
        setBundleError(pdf.error);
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
        setBundleError(`The job bundle was not made: ${built.errors[0]}`);
        return;
      }
      if (format === "pdf") {
        const filename = `babin-artwork-${plan.jobId}-r${number}.pdf`;
        downloadBytesFile(filename, pdf.bytes, "application/pdf");
        const saved = await history.recordAll((view) =>
          noteDrafts(view, plan.jobId, `Validated PDF exported: ${filename}; SHA-256 ${sha256Hex(pdf.bytes)}`)
        );
        if (saved.ok) showToast(`PDF saved: ${filename}`);
        else setBundleError(`PDF saved, but export note failed: ${saved.errors[0]}`);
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
    } catch (error) {
      setBundleError(error.message || "Export failed.");
    } finally {
      dispatchLock.current = false;
      setExporting(false);
      onBusyChange?.(false);
    }
  };

  // ST-11: a reprint is started from the job history. Its queue is the saved one, so the labels keep their numbers.
  const startReprint = (result) => {
    clearScope();
    // A reprint is started from the job history tab, but its sheet and print button are on the queue tab.
    setTab("queue");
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
  const queueKeys = queueRowKeys(queue);

  const scanCheckSection = (
    <section
      key="scan"
      ref={scanCheckRef}
      id="scan-check"
      className="ui-card prt-card"
      aria-labelledby="scan-check-title"
    >
      <div className="ui-card-head">
        <h2 className="ui-card-title" id="scan-check-title" tabIndex={-1}>
          Scan check after printing
        </h2>
      </div>
      <div className="prt-body">
        {scanCheckAvailable ? (
          <ScanCheck key={plan.jobId} manifest={plan.manifest} />
        ) : (
          <p id="scan-check-note" role="status" className="prt-mute">
            {verifyNote}
          </p>
        )}
      </div>
    </section>
  );
  const lookupSection = (
    <section key="lookup" className="ui-card prt-card" aria-labelledby="label-lookup-title">
      <div className="ui-card-head">
        <h2 className="ui-card-title" id="label-lookup-title">
          Find a printed label
        </h2>
      </div>
      <div className="prt-body">
        <LabelLookup items={items} history={history} settings={settings} />
      </div>
    </section>
  );
  const verifySections = scanCheckAvailable ? [scanCheckSection, lookupSection] : [lookupSection, scanCheckSection];

  return (
    <div className="studio-workspace" data-testid="print-workspace" data-controls={controlsOpen ? "open" : "collapsed"}>
      <aside className="studio-controls" data-testid="print-controls" aria-label="Print controls">
        <div className="studio-drawer-head" style={{ paddingRight: 12 }}>
          <div
            className="ui-tabs prt-tabs"
            role="tablist"
            aria-label="Print Queue sections"
            style={{ flex: "1 1 auto", minWidth: 0 }}
          >
            {PRINT_TABS.map((item, index) => (
              <button
                key={item.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                type="button"
                role="tab"
                id={`print-tab-${item.id}`}
                className="ui-tab"
                aria-selected={tab === item.id}
                aria-controls="print-tabpanel"
                tabIndex={tab === item.id ? 0 : -1}
                onClick={() => selectTab(item.id)}
                onKeyDown={(e) => onTabKeyDown(e, index)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="studio-drawer-toggle"
            data-testid="print-controls-collapse"
            aria-label="Hide print controls"
            title="Hide controls"
            onClick={() => setControlsOpen(false)}
          >
            <PanelRightClose size={16} aria-hidden="true" focusable="false" />
            <span>Hide</span>
          </button>
        </div>
        <div
          ref={scrollAreaRef}
          id="print-tabpanel"
          role="tabpanel"
          aria-labelledby={`print-tab-${tab}`}
          data-testid="print-scroll-area"
          className="studio-controls-scroll"
        >
          {/* The prints to confirm show on the Queue and the Job history tab: a print can be started from either. */}
          <div className="prt-awaiting" hidden={tab === "verify"}>
            <AwaitingPrints history={history} showToast={showToast} />
          </div>
          <div className="prt-rail" hidden={tab !== "queue"}>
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
                    onMarkCopies={reprint || selection ? null : markAsCopies}
                    media={media}
                  />
                )}
                {history.status === "error" && (
                  <InlineAlert tone="error">
                    {history.error} Printing is paused until the job history can be read.
                  </InlineAlert>
                )}
                {calibrationError && calibrationNote && (
                  <InlineAlert tone="warn" title="Calibration not applied.">
                    {calibrationError} {calibrationNote} Check the saved profiles in Settings before a batch.
                  </InlineAlert>
                )}
                {blackOnThermal(
                  paperSize,
                  activeQueue.map((e) => e.options?.theme || "light")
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

            {/* 2. Preview bar: pages, zoom and fit for the sheet beside it */}
            {stickerList.length > 0 && (
              <div className="prt-previewbar" role="group" aria-label="Preview pages and zoom">
                <div className="prt-pager">
                  <span className="prt-pager-text" role="status">
                    {paperSize === "Roll"
                      ? `${rollRows ? "Row" : "Label"} ${activePageIdx + 1} of ${totalPages}`
                      : `Page ${activePageIdx + 1} of ${totalPages}`}
                  </span>
                  <IconButton
                    variant="secondary"
                    ariaLabel="Previous page"
                    disabled={activePageIdx === 0}
                    onClick={() => goPage(-1)}
                  >
                    <ChevronLeft size={16} aria-hidden="true" focusable="false" />
                  </IconButton>
                  <IconButton
                    variant="secondary"
                    ariaLabel="Next page"
                    disabled={activePageIdx >= totalPages - 1}
                    onClick={() => goPage(1)}
                  >
                    <ChevronRight size={16} aria-hidden="true" focusable="false" />
                  </IconButton>
                </div>
                <div className="prt-zoom">
                  <IconButton
                    variant="secondary"
                    ariaLabel="Zoom out"
                    onClick={() => navigation.manualZoom((z) => z - 0.15)}
                  >
                    <ZoomOut size={16} aria-hidden="true" focusable="false" />
                  </IconButton>
                  <span className="prt-zoom-value" data-testid="print-zoom">
                    {Math.round(previewZoom * 100)}%
                  </span>
                  <IconButton
                    variant="secondary"
                    ariaLabel="Zoom in"
                    onClick={() => navigation.manualZoom((z) => z + 0.15)}
                  >
                    <ZoomIn size={16} aria-hidden="true" focusable="false" />
                  </IconButton>
                </div>
                <div className="prt-zoom">
                  <Button variant="secondary" size="sm" onClick={navigation.fitNow}>
                    Fit page
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => navigation.manualZoom(actualSizeZoom)}
                    title="Draw the page at its printed size"
                  >
                    Actual size
                  </Button>
                  <Button variant="secondary" size="sm" onClick={navigation.reset}>
                    Reset zoom
                  </Button>
                </div>
                <label className="prt-check-line">
                  <input
                    type="checkbox"
                    checked={navigation.autoFit}
                    onChange={(e) => navigation.setAutoFit(e.target.checked)}
                  />{" "}
                  Auto-fit preview
                </label>
                {totalPages > 1 && (
                  <label className="prt-check-line">
                    Go to {paperSize === "Roll" ? rollUnit : "page"}{" "}
                    <select
                      className="ui-select prt-goto"
                      aria-label="Go to preview page"
                      value={activePageIdx}
                      onChange={(e) => setPreviewPage(Number(e.target.value))}
                    >
                      {Array.from({ length: totalPages }, (_, i) => (
                        <option key={i} value={i}>
                          {i + 1}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {paperSize !== "Roll" && (
                  <SheetThumbnails
                    pages={previewPages}
                    pageW={paperDims.w}
                    pageH={paperDims.h}
                    usedAreas={plan.usedAreas}
                    activeIndex={activePageIdx}
                    onPick={setPreviewPage}
                  />
                )}
                <p className="prt-mute">Drag to pan. Focus canvas: + / −, F, 0, Page Up / Down.</p>
              </div>
            )}

            {/* 3. Queue */}
            <section className="ui-card prt-card" aria-labelledby="print-queue-title">
              <div className="ui-card-head">
                <div className="prt-headtext">
                  <h2 className="ui-card-title" id="print-queue-title">
                    {reprint ? "Reprint" : "Print Queue"} ({stickerList.length}{" "}
                    {stickerList.length === 1 ? "Label" : "Labels"})
                  </h2>
                  <span className="prt-count">{queue.length} equipment entries queued</span>
                  {selection && (
                    <span className="prt-count" data-testid="selection-job">
                      Selected-label job · remaining queue unchanged
                    </span>
                  )}
                </div>
                <Menu label="Queue actions" variant="secondary" align="right" items={queueMenuItems} />
              </div>
              <div className="prt-queue" data-row-density={queueDensity}>
                {queue.length > 0 && (
                  <RowDensityControl workspace="Print Queue" density={queueDensity} onChange={setQueueDensity} />
                )}
                {queueError && (
                  <InlineAlert tone="error" onDismiss={() => setQueueError("")}>
                    {queueError}
                  </InlineAlert>
                )}
                {!reprint && queue.length > 0 && (
                  <label className="prt-check-line">
                    <input
                      type="checkbox"
                      checked={showThumbnails}
                      onChange={(e) => setShowThumbnails(e.target.checked)}
                    />{" "}
                    Show label thumbnails
                  </label>
                )}
                {!reprint && queue.length > 0 && (
                  <div className="prt-sort">
                    <Select
                      id="queueSortKey"
                      label="Sort queue"
                      value={queueSort}
                      onChange={setQueueSort}
                      options={SORT_OPTIONS}
                    />
                  </div>
                )}
                {undoRemoval && !reprint && queue === undoRemoval.after && (
                  <div className="prt-undo" role="status">
                    <span>Removed {undoRemoval.label} from the queue.</span>
                    <Button variant="secondary" size="sm" onClick={undoQueueRemoval}>
                      Undo
                    </Button>
                  </div>
                )}
                {!reprint && editedLines > 0 && (
                  <div className="prt-undo" role="status" data-testid="edited-lines-summary">
                    <span>
                      {editedLines === 1 ? "1 line has its own style." : `${editedLines} lines have their own style.`}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={Boolean(selection) || printing || exporting}
                      onClick={() => setQueue(resetAllLineStyles(queue))}
                    >
                      Reset all edits
                    </Button>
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
                  (selection ? selection.entries.map((entry, idx) => ({ entry, idx })) : sortedQueue).map(
                    ({ entry, idx }) => {
                      const rowKey = selection ? `selection-${idx}` : queueKeys[idx];
                      const t = layoutTemplate(entry.templateId); // custom and Free Design sizes show as themselves
                      const qty = parseInt(entry.qty, 10) || 1;
                      const osUnit = isOsUnit(entry.item);
                      const itemName = entry.item?.name ?? entry.item?.sku ?? "item";
                      const seq = entry.sequenceConfig?.enabled ? sequenceRange(entry) : null;
                      return (
                        <div key={rowKey} className="ui-rowcard prt-row" data-testid="print-queue-row">
                          {/* The label is the 44 px hit area; the box inside keeps its size. */}
                          {!selection && (
                            <label className="prt-check-hit">
                              <input
                                type="checkbox"
                                className="prt-check"
                                aria-label={"Select queue row " + (entry.item?.sku || "") + " " + t.name}
                                checked={rowSelection.includes(idx)}
                                onChange={() => toggleRow(idx)}
                              />
                            </label>
                          )}
                          {showThumbnails && idx < 100 && (
                            <div
                              className="prt-thumb"
                              data-testid="queue-thumbnail"
                              aria-hidden="true"
                              style={{ width: Math.min(100, t.w * 1.3) }}
                            >
                              <StickerRender
                                templateId={entry.templateId}
                                item={{ ...entry.item, sku: sequenceRange(entry).first }}
                                scale={Math.min(1.3, 100 / t.w)}
                                theme={styledEntry(entry, themeOverride).options?.theme || "light"}
                                codeType={entry.options?.codeType || "qr"}
                                logoPlacement={entry.options?.logoPlacement || settings?.logoPlacement || "left"}
                                fontScale={
                                  styledEntry(entry, themeOverride).options?.fontScale ||
                                  settings?.fontScale ||
                                  "standard"
                                }
                                settings={settings}
                                qrConfig={entry.options?.qrConfig || null}
                                editableArtwork={entry.options?.editableArtwork || null}
                              />
                            </div>
                          )}
                          <div className="prt-rowmain">
                            <p className="prt-name" title={entry.item?.name}>
                              {entry.item?.name}
                            </p>
                            <div className="prt-sub">
                              <span className="prt-sku" data-testid="queue-asset-sku">
                                {entry.item?.sku}
                              </span>
                              <StatusChip tone="dim" icon={Tag}>
                                {t.name} ({t.size})
                              </StatusChip>
                              {isEditedLine(entry) && (
                                <StatusChip tone="blue" data-testid="queue-line-edited">
                                  Edited
                                </StatusChip>
                              )}
                            </div>
                            {osUnit && (
                              <span className="prt-lock">
                                <Lock size={14} aria-hidden="true" focusable="false" />
                                {`Asset: ${qty} ${qty === 1 ? "unit" : "units"}, reprint from job history`}
                              </span>
                            )}
                            {seq && (
                              <span className="prt-mute">
                                {seq.first} → {seq.last}
                              </span>
                            )}
                            {/* During a selection the control stays on screen, disabled: its copies are repacked. */}
                            {(selection || editableNumbering(entry)) && (
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={Boolean(selection) || printing || exporting}
                                title={selection ? SELECTED_NUMBERING_REASON : undefined}
                                onClick={() => openNumbering(entry, idx)}
                              >
                                Numbering
                              </Button>
                            )}
                            {!selection && (
                              <Button
                                variant="secondary"
                                size="sm"
                                aria-expanded={styleLine === idx}
                                ariaLabel={`Edit this label: ${itemName} ${t.name}`}
                                disabled={printing || exporting}
                                onClick={() => setStyleLine((open) => (open === idx ? null : idx))}
                              >
                                Edit this label
                              </Button>
                            )}
                          </div>
                          <div className="prt-rowactions">
                            <div className="prt-qty">
                              <IconButton
                                variant="secondary"
                                ariaLabel={`Decrease quantity of ${itemName}`}
                                title={selection ? QUEUE_LOCKED_REASON : undefined}
                                disabled={printing || exporting || osUnit || Boolean(selection)}
                                onClick={() => (qty > 1 ? changeQty(idx, qty - 1) : removeQueueLine(idx))}
                              >
                                <Minus size={16} aria-hidden="true" focusable="false" />
                              </IconButton>
                              <input
                                key={`${idx}:${entry.qty}`}
                                className="ui-input prt-qty-input"
                                aria-label={"Quantity for " + entry.item?.sku + " " + t.name}
                                type="number"
                                min="1"
                                max={maxQueueQuantity(entry)}
                                defaultValue={qty}
                                disabled={osUnit || printing || exporting || Boolean(selection)}
                                title={selection ? QUEUE_LOCKED_REASON : undefined}
                                onBlur={(e) => {
                                  if (Number(e.target.value) !== Number(entry.qty)) {
                                    changeQty(idx, e.target.value);
                                    e.target.value = String(Number(entry.qty) || 1);
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") e.currentTarget.blur();
                                }}
                              />
                              <IconButton
                                variant="secondary"
                                ariaLabel={osUnit ? OS_ASSET_RAISE_REASON : `Increase quantity of ${itemName}`}
                                title={osUnit ? OS_ASSET_RAISE_REASON : selection ? QUEUE_LOCKED_REASON : undefined}
                                disabled={
                                  printing ||
                                  exporting ||
                                  osUnit ||
                                  Boolean(selection) ||
                                  qty >= maxQueueQuantity(entry)
                                }
                                onClick={() => changeQty(idx, qty + 1)}
                              >
                                <Plus size={16} aria-hidden="true" focusable="false" />
                              </IconButton>
                            </div>
                            <IconButton
                              variant="ghost"
                              ariaLabel={`Remove ${itemName} from queue`}
                              title={selection ? QUEUE_LOCKED_REASON : "Remove from queue"}
                              disabled={printing || exporting || Boolean(selection)}
                              onClick={() => removeQueueLine(idx)}
                            >
                              <X size={16} aria-hidden="true" focusable="false" />
                            </IconButton>
                          </div>
                          {!selection && styleLine === idx && (
                            <div className="prt-numbering" data-testid="line-style-editor">
                              <Select
                                id={`lineTheme-${idx}`}
                                label="Colour of this label"
                                value={entry.style?.theme || "auto"}
                                onChange={(value) => changeLineStyle(idx, { theme: value })}
                                options={[
                                  { value: "auto", label: "Same as all labels" },
                                  { value: "dark", label: "Black" },
                                  { value: "light", label: "White" },
                                  { value: "warning", label: "Yellow (hazard)" },
                                ]}
                              />
                              <Select
                                id={`lineFont-${idx}`}
                                label="Text size of this label"
                                value={entry.style?.fontScale || "auto"}
                                onChange={(value) => changeLineStyle(idx, { fontScale: value })}
                                options={[
                                  { value: "auto", label: "As designed" },
                                  { value: "compact", label: "Compact" },
                                  { value: "standard", label: "Standard" },
                                  { value: "large", label: "Large" },
                                ]}
                              />
                              <p className="prt-mute">
                                Changes only this line. Its SKU, code and numbering stay the same.
                              </p>
                              <div className="prt-pair">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  disabled={!isEditedLine(entry)}
                                  onClick={() => resetOneLineStyle(idx)}
                                >
                                  Reset this label
                                </Button>
                                <Button variant="secondary" size="sm" onClick={() => setStyleLine(null)}>
                                  Done
                                </Button>
                              </div>
                            </div>
                          )}
                          {!selection && editLine?.idx === idx && (
                            <div className="prt-numbering" data-testid="numbering-editor">
                              <label className="prt-check-line">
                                <input
                                  type="checkbox"
                                  checked={editLine.enabled}
                                  onChange={(e) =>
                                    setEditLine((prev) => ({ ...prev, enabled: e.target.checked, error: "" }))
                                  }
                                />{" "}
                                Number each unit
                              </label>
                              {editLine.enabled && (
                                <>
                                  <label className="prt-label">
                                    Start number{" "}
                                    <input
                                      className="ui-input prt-numinput"
                                      aria-label="Start number"
                                      type="number"
                                      min="1"
                                      max="999999"
                                      value={editLine.start}
                                      onChange={(e) =>
                                        setEditLine((prev) => ({ ...prev, start: e.target.value, error: "" }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") saveNumbering();
                                      }}
                                    />
                                  </label>
                                  <label className="prt-label">
                                    Number padding{" "}
                                    <input
                                      className="ui-input prt-numinput"
                                      aria-label="Number padding"
                                      type="number"
                                      min="1"
                                      max="8"
                                      value={editLine.pad}
                                      onChange={(e) =>
                                        setEditLine((prev) => ({ ...prev, pad: e.target.value, error: "" }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") saveNumbering();
                                      }}
                                    />
                                  </label>
                                  {Number.isSafeInteger(Number(editLine.start)) &&
                                    Number(editLine.start) >= 1 &&
                                    Number(editLine.start) <= 999999 &&
                                    Number.isInteger(Number(editLine.pad)) &&
                                    Number(editLine.pad) >= 1 &&
                                    Number(editLine.pad) <= 8 && (
                                      <p className="prt-mute">
                                        Preview:{" "}
                                        {(() => {
                                          const preview = sequenceRange({
                                            ...entry,
                                            sequenceConfig: {
                                              enabled: true,
                                              start: Number(editLine.start),
                                              pad: Number(editLine.pad),
                                            },
                                          });
                                          return preview.first === preview.last
                                            ? preview.first
                                            : `${preview.first} → ${preview.last}`;
                                        })()}
                                      </p>
                                    )}
                                  <p className="prt-mute">
                                    Uses the existing SKU prefix. Past print history stays unchanged; duplicate codes
                                    warn before printing.
                                  </p>
                                </>
                              )}
                              {editLine.error && (
                                <InlineAlert
                                  tone="error"
                                  onDismiss={() => setEditLine((prev) => (prev ? { ...prev, error: "" } : prev))}
                                >
                                  {editLine.error}
                                </InlineAlert>
                              )}
                              <div className="prt-pair">
                                <Button variant="secondary" size="sm" onClick={saveNumbering}>
                                  Save numbering
                                </Button>
                                <Button variant="secondary" size="sm" onClick={() => setEditLine(null)}>
                                  Cancel numbering
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    }
                  )
                )}
              </div>
            </section>

            {/* 4. Selective printing: picked queue rows or labels go on fresh sheets; the queue itself is unchanged */}
            {!reprint && (
              <section className="ui-card prt-card" aria-label="Selective printing">
                <div className="prt-body">
                  {selection ? (
                    <>
                      <p className="prt-mute">
                        Selected labels are repacked into a new job; check this preview before printing.
                      </p>
                      <p className="prt-mute">{QUEUE_LOCKED_REASON}</p>
                      <Button variant="secondary" block onClick={clearScope}>
                        Back to full queue
                      </Button>
                    </>
                  ) : (
                    <>
                      <h3 className="prt-subhead">Print a selection</h3>
                      <p className="prt-mute">
                        Choose queue rows, all labels on this preview page, or individual labels. Selected labels are
                        repacked on fresh stock.
                      </p>
                      <Button
                        variant="secondary"
                        block
                        disabled={!rowSelection.length || Boolean(reuse) || cutterOn || printing || exporting}
                        onClick={() => selectJob("rows")}
                      >
                        Prepare selected rows ({rowSelection.length})
                      </Button>
                      <Button
                        variant="secondary"
                        block
                        disabled={!plan.ok || !pageKeys.length || Boolean(reuse) || cutterOn || printing || exporting}
                        onClick={() => selectJob("page")}
                      >
                        Prepare labels on this page ({pageKeys.length})
                      </Button>
                      <details className="prt-subdisclosure">
                        <summary>Choose individual labels on this page</summary>
                        <div className="prt-disclosure-body">
                          <div className="prt-scroll">
                            {pageLabels.map((label) => (
                              <label key={keyOfLabel(label)} className="prt-check-line">
                                <input
                                  type="checkbox"
                                  checked={labelSelection.includes(keyOfLabel(label))}
                                  onChange={() => toggleLabel(keyOfLabel(label))}
                                />{" "}
                                {label.sku} · {layoutTemplate(label.templateId)?.size} · copy {label.copyIndex + 1}
                              </label>
                            ))}
                          </div>
                          <Button
                            variant="secondary"
                            block
                            disabled={
                              !plan.ok || !labelSelection.length || Boolean(reuse) || cutterOn || printing || exporting
                            }
                            onClick={() => selectJob("labels")}
                          >
                            Prepare selected labels ({labelSelection.length})
                          </Button>
                        </div>
                      </details>
                      {(reuse || cutterOn) && (
                        <p className="prt-mute">
                          Selective repacking is unavailable with cutter marks or used-sheet layouts.
                        </p>
                      )}
                    </>
                  )}
                </div>
              </section>
            )}

            {/* 5. Sheet setup: paper and stock, layout, used areas */}
            <section className="ui-card prt-card" aria-labelledby="print-sheet-title">
              <div className="ui-card-head">
                <h2 className="ui-card-title" id="print-sheet-title">
                  Sheet setup
                </h2>
              </div>
              <div className="prt-body">
                <h3 className="prt-subhead">Paper & stock</h3>
                {mediaLoadError && (
                  <InlineAlert tone="error">
                    Saved stock profiles could not be loaded ({String(mediaLoadError)}). This job uses default stock
                    settings.
                  </InlineAlert>
                )}
                {stockError && (
                  <InlineAlert tone="error" onDismiss={() => setStockError("")}>
                    {stockError}
                  </InlineAlert>
                )}
                <Select
                  id="paperFormatSelect"
                  label="Paper Format"
                  value={paperSize}
                  onChange={(value) => {
                    clearScope();
                    setReuse(null);
                    setPaperSize(value);
                  }}
                  disabled={Boolean(reprint)}
                  options={[
                    { value: "A4", label: "A4 Sheet (Sheet Packing)" },
                    { value: "A3", label: "A3 Sheet (297 × 420 mm)" },
                    { value: "Letter", label: "US Letter Sheet" },
                    { value: "Roll", label: "Thermal Roll (1 Label/Page)" },
                  ]}
                />
                {paperSize !== "Roll" && (
                  <Select
                    id="sheetOrientationSelect"
                    label="Sheet Orientation"
                    value={reuse?.mode === "trimmed" ? plan.orientation : orientation}
                    title={reuse?.mode === "trimmed" ? "A trimmed piece is turned by its own shape." : undefined}
                    onChange={(value) => {
                      clearScope();
                      setReuse(null);
                      setOrientation(value);
                    }}
                    disabled={Boolean(reprint) || reuse?.mode === "trimmed"}
                    options={[
                      { value: "portrait", label: "Portrait" },
                      { value: "landscape", label: "Landscape" },
                    ]}
                  />
                )}
                <StockProfileEditor media={media} profiles={mediaChoices} onChoose={chooseStock} onSave={saveStock} />
                {paperSize === "A3" && (
                  <p className="prt-mute" data-testid="a3-stock-notice">
                    A3 · {sheetDims.w} × {sheetDims.h} mm. Use an A3-capable printer at 100% actual size and a matching
                    stock profile. {cutterOn ? "Check cutter registration on scrap vinyl first." : ""}
                  </p>
                )}
                {landscapeSheet && (
                  <p className="prt-mute" data-testid="landscape-calibration-notice" role="status">
                    Landscape sheet: the print dialog is set to landscape (in a browser, choose Landscape there).{" "}
                    {printerProfile
                      ? "The printer calibration is measured for portrait sheets, so this job prints without it. "
                      : ""}
                    Print at 100% (Actual size, no scaling) and measure a label.
                  </p>
                )}
                {paperSize === "Roll" && (
                  <p className="prt-mute" data-testid="roll-fallback-notice">
                    Labels go to the printer through its own driver (Print). In the desktop app they can also be saved
                    as a print-ready PDF. The app sends no printer language of its own, so test one roll before a batch.
                  </p>
                )}
                <Select
                  id="themeOverrideSelect"
                  label="Colour for all labels"
                  value={themeOverride}
                  onChange={setThemeOverride}
                  disabled={Boolean(reprint) || printing || exporting}
                  helper={
                    reprint
                      ? "A reprint keeps the colours it was printed with."
                      : "Labels you changed one by one keep their own colour."
                  }
                  options={[
                    { value: "auto", label: "As designed" },
                    { value: "dark", label: "Black" },
                    { value: "light", label: "White" },
                    { value: "warning", label: "Yellow (hazard)" },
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
                        max="10"
                        step="0.1"
                        aria-label="Sticker gap in mm"
                        value={sheetGap}
                        aria-valuetext={`${sheetGap} mm`}
                        onChange={(e) => setSheetGap(parseFloat(e.target.value))}
                      />
                    </div>
                    {!cutterOn && (
                      <div className="prt-stack">
                        <div className="prt-range-head">
                          <label htmlFor="sheetMarginSlider" className="prt-label">
                            Sheet margin
                          </label>
                          <output htmlFor="sheetMarginSlider" className="prt-count">
                            {sheetMargin} mm
                          </output>
                        </div>
                        <input
                          id="sheetMarginSlider"
                          className="prt-range"
                          type="range"
                          min="0"
                          max="20"
                          step=".5"
                          aria-label="Sheet margin in mm"
                          value={sheetMargin}
                          aria-valuetext={`${sheetMargin} mm`}
                          onChange={(e) => setSheetMargin(Number(e.target.value))}
                        />
                      </div>
                    )}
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

                {/* The "First sheet is partly used" box stays in view, as on main. Its grid sits in a "Used areas"
                    disclosure inside the editor, which opens when the box is ticked. */}
                {paperSize !== "Roll" && !reprint && (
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
              </div>
            </section>

            {/* 6. Vinyl cutter. Open by default so the marks toggle is in view, as on main; the origin and how-to
                content appear with the marks on. */}
            {paperSize !== "Roll" && (
              <details className="ui-card prt-disclosure" id="vinyl-cutter" open>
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

            {/* 7. Outputs: the job bundle, cut files and the alignment test, each with its reason when blocked */}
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
                      onClick={() => exportJobBundle("bundle")}
                    >
                      Save job bundle (.zip)
                    </Button>
                    <Button
                      variant="secondary"
                      leftIcon={<Download size={16} />}
                      disabled={!canPrint}
                      onClick={() => exportJobBundle("pdf")}
                    >
                      {exporting ? "Exporting…" : "Save print-ready PDF"}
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
                {!hasOutputs && <p className="prt-mute">{outputsEmptyHint(stickerList.length)}</p>}
              </div>
            </section>
          </div>

          <div className="prt-rail" hidden={tab !== "history"}>
            {/* 8. Job history tab (ST-11): totals, the steps on each job, and reprints. A closed disclosure: a deep link
                opens it, and the operator opens it by its summary. */}
            <section ref={jobHistoryRef} id="job-history" aria-labelledby="job-history-title">
              <details
                className="ui-card prt-disclosure"
                open={historyOpen}
                onToggle={(event) => setHistoryOpen(event.currentTarget.open)}
              >
                <summary id="job-history-title">{jobHistoryTitle}</summary>
                <div className="prt-body">
                  <JobHistoryPanel
                    history={history}
                    showToast={showToast}
                    paperSize={paperSize}
                    cutterOn={cutterOn}
                    orientation={orientation}
                    reprintBlocked={Boolean(reprint)}
                    onStartReprint={startReprint}
                  />
                </div>
              </details>
            </section>
          </div>

          {/* 9. Verify tab (ST-03): the scan check after printing and the lookup of any printed label. With no job to
              check, the lookup comes first. Kept mounted while another tab shows, so a check in progress keeps its
              reads; a new job gets a new check (key). */}
          <div className="prt-rail" hidden={tab !== "verify"}>
            {verifySections}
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
          {selection && <p className="prt-mute">Printing selected labels only · original queue retained.</p>}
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
          {canPrint && keysInfo.warnings?.length > 0 && (
            <InlineAlert tone="warn" role="status" data-testid="repeat-copies-warning">
              Extra copies of the same local asset will print. Each copy has its own history entry; the scanned SKU is
              unchanged.
            </InlineAlert>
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
              : printButtonLabel({ count: stickerList.length, totalPages, paperSize, rollRows })}
          </Button>
        </div>
      </aside>

      {/* Left: Print Sheet & Roll Visual Preview */}
      <section className="studio-preview" data-testid="print-preview" aria-label="Print preview">
        <div className="studio-preview-head">
          <span>Print preview</span>
          <span className="prt-zoom">
            <span>
              {paperSize === "Roll" ? "Thermal roll" : paperSize + " sheet"} · {stickerList.length}{" "}
              {stickerList.length === 1 ? "label" : "labels"}
            </span>
            {!controlsOpen && (
              <button
                type="button"
                className="studio-drawer-reopen"
                data-testid="print-controls-reopen"
                aria-label="Show print controls"
                onClick={() => setControlsOpen(true)}
              >
                <PanelRightOpen size={15} aria-hidden="true" focusable="false" />
                <span>Controls</span>
              </button>
            )}
          </span>
        </div>
        {/* Visual Sheet Canvas: the navigation hook pans it with a mouse drag and keyboard keys. */}
        <div
          ref={previewViewport}
          className="studio-preview-scroll studio-pan-canvas prt-canvas"
          data-testid="print-preview-canvas"
          {...navigation.panProps}
        >
          {stickerList.length === 0 ? (
            <p className="prt-stage-empty">No stickers to display</p>
          ) : rollRows ? (
            // ST-R03: one row of labels side by side across the roll, drawn like a narrow sheet.
            <div
              className="prt-roll"
              data-testid="roll-row-preview"
              style={{
                position: "relative",
                width: plan.lanes.rowWidthMm * previewScale * 1.5,
                height: (currentPage?.items?.[0]?.h ?? 0) * previewScale * 1.5,
              }}
            >
              {currentPage?.items?.map((placed, i) => (
                <PlacedSticker
                  key={i}
                  placed={placed}
                  k={previewScale * 1.5}
                  entry={{ ...placed.entry, item: { ...placed.entry.item, sku: placed.entry.sku } }}
                  theme={placed.entry.options?.theme || "light"}
                  codeType={placed.entry.options?.codeType || "qr"}
                  logoPlacement={placed.entry.options?.logoPlacement || settings?.logoPlacement || "left"}
                  fontScale={placed.entry.options?.fontScale || settings?.fontScale || "standard"}
                  showCutMarks={showCutMarks && paperSize !== "Roll"}
                  outline={false}
                  settings={settings}
                  paperSize={paperSize}
                  rollDpi={media?.dpi ?? 203}
                />
              ))}
            </div>
          ) : paperSize === "Roll" ? (
            // Continuous Roll Single Label Preview: sized by the screen scale, not by a transform
            <div className="prt-roll">
              {currentPage?.items?.[0] && (
                <StickerRender
                  templateId={currentPage.items[0].entry.templateId}
                  item={{ ...currentPage.items[0].entry.item, sku: currentPage.items[0].entry.sku }}
                  scale={previewScale * 1.5}
                  theme={currentPage.items[0].entry.options?.theme || "light"}
                  codeType={currentPage.items[0].entry.options?.codeType || "qr"}
                  logoPlacement={currentPage.items[0].entry.options?.logoPlacement || settings?.logoPlacement || "left"}
                  fontScale={currentPage.items[0].entry.options?.fontScale || settings?.fontScale || "standard"}
                  showCutMarks={showCutMarks && paperSize !== "Roll"}
                  settings={settings}
                  qrConfig={currentPage.items[0].entry.options?.qrConfig || null}
                  editableArtwork={currentPage.items[0].entry.options?.editableArtwork || null}
                  paperSize={paperSize}
                  rollDpi={media?.dpi ?? 203}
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
            if (rollRows) {
              const first = page.items[0];
              if (!first) return null;
              // One row across the roll. It carries no SKU itself, so the artwork check reads each label in it.
              return (
                <div
                  key={pIdx}
                  className="roll-label"
                  data-lanes={plan.lanes.count}
                  style={{
                    page: rollRowPageName(first.entry.templateId, plan.lanes.rowWidthMm),
                    position: "relative",
                    display: "block",
                    width: plan.lanes.rowWidthMm * ARTWORK_PX_PER_MM,
                    height: first.h * ARTWORK_PX_PER_MM,
                  }}
                >
                  {page.items.map((placed, i) => (
                    <PlacedSticker
                      key={i}
                      placed={placed}
                      k={ARTWORK_PX_PER_MM}
                      entry={placed.entry}
                      theme={placed.entry.options?.theme || "light"}
                      codeType={placed.entry.options?.codeType || "qr"}
                      logoPlacement={placed.entry.options?.logoPlacement || settings?.logoPlacement || "left"}
                      fontScale={placed.entry.options?.fontScale || settings?.fontScale || "standard"}
                      showCutMarks={showCutMarks && paperSize !== "Roll"}
                      outline={false}
                      settings={settings}
                      paperSize={paperSize}
                      rollDpi={media?.dpi ?? 203}
                    />
                  ))}
                </div>
              );
            }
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
                    theme={item.entry.options?.theme || "light"}
                    codeType={item.entry.options?.codeType || "qr"}
                    logoPlacement={item.entry.options?.logoPlacement || settings?.logoPlacement || "left"}
                    fontScale={item.entry.options?.fontScale || settings?.fontScale || "standard"}
                    showCutMarks={showCutMarks && paperSize !== "Roll"}
                    settings={settings}
                    qrConfig={item.entry.options?.qrConfig || null}
                    editableArtwork={item.entry.options?.editableArtwork || null}
                    paperSize={paperSize}
                    rollDpi={media?.dpi ?? 203}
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
            {`Ready: ${plan.counts.placed} label${plan.counts.placed === 1 ? "" : "s"} on ${plan.pages.length} ${plan.paperSize === "Roll" ? (plan.lanes ? "roll row" : "roll label") : "sheet"}${plan.pages.length === 1 ? "" : "s"}`}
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
          {plan.ok && plan.lanes && (
            <>
              {" · "}
              {plan.lanes.count} labels across, {plan.pages.length} row{plan.pages.length === 1 ? "" : "s"}
            </>
          )}
          {plan.ok && plan.paperSize === "Roll" && plan.rollLengthMm > 0 && (
            <>
              {" · "}about {rollLengthText(plan.rollLengthMm)} of roll{plan.batches > 1 ? " for this batch" : ""}{" "}
              (estimate)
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

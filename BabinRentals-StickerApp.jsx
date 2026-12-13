import React, { useState, useEffect, useRef, useCallback, useReducer } from "react";
import { EMPTY_TOASTS, INFO_TOAST_MS, SUCCESS_TOAST_MS, makeToast, toastReducer } from "./src/utils/toastSlots.js";
import { C, PAGES, STORE_KEYS, DEFAULT_SETTINGS, resolveTemplateId } from "./src/config/tokens.js";
import {
  PRINT_SECTIONS,
  isDialogOpen,
  isEditableTarget,
  isSettingsShortcut,
  pageForShortcut,
  shortcutHint,
} from "./src/utils/navigation.js";

// The header tooltip: the entry's own description, plus its keyboard shortcut when it has one.
function tabTitle(tab) {
  const hint = shortcutHint(tab.id);
  const base = tab.title || tab.label;
  return hint ? `${base} (${hint})` : base;
}
import { storeLoadChecked, storeSave, STORAGE_ERROR_EVENT } from "./src/utils/storage.js";
import { appendMultiSizeQueue } from "./src/utils/multiSizeQueue.js";
import { appendLibraryBatch } from "./src/utils/libraryBatch.js";
import { appendReviewedSmartQueue } from "./src/utils/smartSizes.js";
import { addToQueue, defaultQueueOptions } from "./src/utils/queueAdd.js";
import { STICKER_LOGO } from "./src/config/stickerLogo.js";
import { APP_CSS, initialAppTheme } from "./src/config/theme.js";
import { CONCEPT_ICONS, Icon } from "./src/components/common/Icon.jsx";

import { ImportView } from "./src/components/import/ImportView.jsx";
import { ProductionWorkspace } from "./src/components/production/ProductionWorkspace.jsx";
import { LibraryView } from "./src/components/library/LibraryView.jsx";
import { DesignerView } from "./src/components/designer/DesignerView.jsx";
import { PrintView } from "./src/components/print/PrintView.jsx";
import { SettingsModal } from "./src/components/common/SettingsModal.jsx";
import { QuickSearchModal } from "./src/components/common/QuickSearchModal.jsx";
import { ErrorBoundary } from "./src/components/common/ErrorBoundary.jsx";
import { StickerRender } from "./src/components/sticker/StickerRender.jsx";
import {
  buildPrintDocumentHtml,
  executePrintHtml,
  rollPageName,
  savedSheetOrientation,
  sheetDimensions,
} from "./src/utils/printUtils.js";
import { planJob, planBlockReason } from "./src/utils/jobPlanner.js";
import { PlacedSticker } from "./src/components/print/PlacedSticker.jsx";
import { mergeBackupData } from "./src/utils/backupUtils.js";
import { activePrinterProfile, loadPrinterProfiles } from "./src/utils/calibration.js";
import { applyProfileBackup } from "./src/utils/profileBackup.js";
import { announceMediaChange, useMediaStore } from "./src/components/print/useMediaProfiles.js";
import { activeMediaFor, loadedRollDpi, slotFor } from "./src/utils/mediaProfiles.js";
import { announceCalibrationChange } from "./src/components/calibration/useCalibrationProfiles.js";
import { announceJobHistoryChange, useJobHistory } from "./src/components/print/useJobHistory.js";
import { printDrafts, printEndDrafts } from "./src/utils/jobHistoryActions.js";
import { directPrintContext } from "./src/utils/directPrintHistory.js";
import { PLACEMENT_CHANGED } from "./src/utils/placementRecords.js";

// Sheet layout for "Print Now" on A4 or Letter: the Print page's default margin and gap.
const DIRECT_SHEET_MARGIN_MM = 5;
const DIRECT_SHEET_GAP_MM = 1.5;

function useViewportWidth() {
  const [width, setWidth] = useState(() => (typeof window !== "undefined" ? window.innerWidth : 1280));
  useEffect(() => {
    const handleResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);
  return width;
}

// How each kind of toast looks. An unknown kind is shown as a success, the default.
const TOAST_STYLES = {
  success: { className: "app-toast-success", icon: CONCEPT_ICONS.success },
  info: { className: "app-toast-info", icon: CONCEPT_ICONS.info },
  error: { className: "app-toast-error", icon: CONCEPT_ICONS.error },
};

export default function App() {
  const viewportWidth = useViewportWidth();
  const isMobile = viewportWidth <= 900;
  const isPhone = viewportWidth <= 640;

  // App State
  const [page, setPage] = useState("library");
  const [items, setItems] = useState([]);
  const [queue, setQueue] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [toasts, dispatchToast] = useReducer(toastReducer, EMPTY_TOASTS);
  const [theme, setTheme] = useState(() => initialAppTheme());
  const toastTimerRef = useRef(null);

  // Designer State
  const [designerItem, setDesignerItem] = useState(null);
  // The Library items opened together in the Designer; empty when a single item was opened.
  const [designerBatch, setDesignerBatch] = useState([]);
  const [designerTemplate, setDesignerTemplate] = useState("t3");

  // Modals
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  // Direct Print Staging Job
  const [directPrintJob, setDirectPrintJob] = useState(null);
  const directPrintRef = useRef(null);
  const isPrintingRef = useRef(false);

  // Toast Helper
  // Errors stay until dismissed and have their own slot, so a confirmation can neither wipe one out nor be
  // hidden behind it. Each message gets its own id so it animates in again.
  // The slot rules live in src/utils/toastSlots.js; this only adds the auto-hide timer for successes.
  const showToast = useCallback((message, type = "success") => {
    const next = makeToast(message, type);
    if (next.type !== "error") {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(
        () => dispatchToast({ type: "dismiss", kind: "success" }),
        next.type === "info" ? INFO_TOAST_MS : SUCCESS_TOAST_MS
      );
    }
    dispatchToast({ type: "show", toast: next });
  }, []);

  const dismissToast = useCallback((type) => {
    if (type !== "error" && toastTimerRef.current) clearTimeout(toastTimerRef.current);
    dispatchToast({ type: "dismiss", kind: type });
  }, []);

  // Load Persisted Data on Mount
  useEffect(() => {
    let alive = true;
    (async () => {
      const results = await Promise.all([
        storeLoadChecked(STORE_KEYS.items),
        storeLoadChecked(STORE_KEYS.queue),
        storeLoadChecked(STORE_KEYS.page),
        storeLoadChecked(STORE_KEYS.settings),
        storeLoadChecked(STORE_KEYS.designerTemplate),
        storeLoadChecked(STORE_KEYS.designerItemRef),
        storeLoadChecked(STORE_KEYS.theme),
      ]);

      if (!alive) return;

      // A value that cannot be read is not an empty one. Carrying on would save defaults over it, so nothing
      // is loaded and, with `loaded` still false, nothing is saved.
      const unreadable = results.find((result) => !result.ok);
      if (unreadable) {
        setLoadError(unreadable.error);
        return;
      }
      const [
        savedItems,
        savedQueue,
        savedPage,
        savedSettings,
        savedDesignerTemplate,
        savedDesignerItemRef,
        savedTheme,
      ] = results.map((result) => result.value);

      const restoredItems = Array.isArray(savedItems) ? savedItems : [];
      const restoredQueue = Array.isArray(savedQueue) ? savedQueue : [];

      // A saved empty library stays empty: the samples are only for a first run.
      if (Array.isArray(savedItems)) setItems(restoredItems);
      else {
        // Sample default equipment on first run
        setItems([
          {
            id: "demo-1",
            sku: "CAM-FX3-01",
            name: "Sony FX3 Cinema Line Camera Kit",
            category: "Camera",
            qr_url: "https://babinrentals.com/items/CAM-FX3-01",
            isPrinted: true,
          },
          {
            id: "demo-2",
            sku: "LNS-SIG-2470",
            name: "Sigma 24-70mm f/2.8 DG DN Art Lens (Sony E)",
            category: "Lens",
            qr_url: "https://babinrentals.com/items/LNS-SIG-2470",
            isPrinted: false,
          },
          {
            id: "demo-3",
            sku: "LGT-APU-MC8",
            name: "Aputure MC Pro RGB LED 8-Light Kit",
            category: "Lighting",
            qr_url: "https://babinrentals.com/items/LGT-APU-MC8",
            isPrinted: false,
          },
        ]);
      }

      if (restoredQueue.length > 0) setQueue(restoredQueue);
      if (typeof savedPage === "string" && PAGES.includes(savedPage)) setPage(savedPage);
      if (savedSettings && typeof savedSettings === "object") {
        setSettings({ ...DEFAULT_SETTINGS, ...savedSettings });
      }
      if (typeof savedDesignerTemplate === "string") {
        setDesignerTemplate(resolveTemplateId(savedDesignerTemplate));
      }

      if (savedDesignerItemRef && typeof savedDesignerItemRef === "object") {
        const item = restoredItems.find((i) => i.id === savedDesignerItemRef.id || i.sku === savedDesignerItemRef.sku);
        if (item) setDesignerItem(item);
      }

      setTheme(initialAppTheme(savedTheme));
      setLoaded(true);
    })();

    return () => {
      alive = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Save changes to storage
  useEffect(() => {
    if (!loaded) return;
    storeSave(STORE_KEYS.items, items);
  }, [items, loaded]);

  useEffect(() => {
    if (!loaded) return;
    storeSave(STORE_KEYS.queue, queue);
  }, [queue, loaded]);

  useEffect(() => {
    if (!loaded) return;
    storeSave(STORE_KEYS.settings, settings);
  }, [settings, loaded]);

  useEffect(() => {
    if (!loaded) return;
    storeSave(STORE_KEYS.page, page);
  }, [page, loaded]);

  useEffect(() => {
    if (!loaded) return;
    storeSave(STORE_KEYS.designerTemplate, designerTemplate);
  }, [designerTemplate, loaded]);

  useEffect(() => {
    if (!loaded) return;
    if (designerItem) {
      storeSave(STORE_KEYS.designerItemRef, { id: designerItem.id, sku: designerItem.sku });
    }
  }, [designerItem, loaded]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (loaded) storeSave(STORE_KEYS.theme, theme);
  }, [theme, loaded]);

  // Global Keyboard Shortcuts (Ctrl+/ opens Quick Search & Barcode Scanner)
  useEffect(() => {
    const handleKeyDown = (e) => {
      // A bare character never triggers it, and it stays off while any dialog is open, so it never stacks on one and can't discard what is typed there.
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key !== "/") return;
      if (isDialogOpen(document)) return;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
      e.preventDefault();
      setIsSearchOpen(true);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // ST-20: Alt+1 to Alt+5 switch pages, Ctrl+, opens App Settings. Ignored while any dialog is open, including
  // ones a page owns (the item editor), so a shortcut never discards what is being typed there.
  useEffect(() => {
    const handleNavShortcut = (e) => {
      if (isDialogOpen(document)) return;
      // Page shortcuts never steal keys from a text field (Option+digit types a character on a Mac).
      const target = isEditableTarget(e.target) ? null : pageForShortcut(e);
      if (target) {
        e.preventDefault();
        setPage(target);
        return;
      }
      if (isSettingsShortcut(e)) {
        e.preventDefault();
        setIsSettingsOpen(true);
      }
    };
    window.addEventListener("keydown", handleNavShortcut);
    return () => window.removeEventListener("keydown", handleNavShortcut);
  }, []);

  // ST-20: the header's Job history and Verify entries open the print page with that section expanded. The
  // sequence number makes a repeat click open it again. The request is cleared when another page is shown, so a
  // later visit to the print page does not reopen it.
  const [printSection, setPrintSection] = useState(null);
  const sectionSeqRef = useRef(0);
  const openPrintSection = useCallback((id) => {
    sectionSeqRef.current += 1;
    setPrintSection({ id, seq: sectionSeqRef.current });
    setPage("print");
  }, []);

  // ST-20: when the page changes, move focus to the page so keyboard and screen-reader users start there. The
  // first restored page is not a change, and nothing moves focus while a dialog is open.
  const mainRef = useRef(null);
  const focusedPageRef = useRef(null);
  useEffect(() => {
    if (page !== "print") setPrintSection(null);
    if (!loaded) return;
    if (focusedPageRef.current === null) {
      focusedPageRef.current = page;
      return;
    }
    if (focusedPageRef.current === page) return;
    focusedPageRef.current = page;
    if (isSettingsOpen || isSearchOpen) return;
    // Made focusable here and dropped again on the next press inside it: otherwise a click on plain page content
    // would focus <main>, which does not scroll, and the arrow and page keys would stop scrolling the clicked list.
    mainRef.current?.setAttribute("tabindex", "-1");
    mainRef.current?.focus({ preventScroll: true });
  }, [page, loaded, isSettingsOpen, isSearchOpen]);

  // Add Item to Queue Handler
  const handleAddToQueue = useCallback(
    (item, templateId, qty = 1, sequenceConfig = null, options = null, { wholeSet = false } = {}) => {
      const resolved = resolveTemplateId(templateId);
      // Fill in the defaults first, so a second add of the same item matches the entry the first one made.
      const opts = options || defaultQueueOptions(settings);
      const seq = sequenceConfig || { enabled: false };
      const count = Math.max(1, parseInt(qty, 10) || 1);
      const line = { item, templateId: resolved, count, sequenceConfig: seq, options: opts, wholeSet };
      let added;
      try {
        ({ added } = addToQueue(queue, line));
      } catch (error) {
        // A refused add says why here, and returns false so the caller shows no success message.
        showToast(error.message, "error");
        return false;
      }
      setQueue((prev) => addToQueue(prev, line).queue);
      showToast(
        added
          ? `Added ${added} sticker(s) of "${item.name}" to print queue`
          : `"${item.name}" is already in the print queue`
      );
      return added;
    },
    [queue, settings, showToast]
  );

  const handleAddSizesToQueue = useCallback(
    (item, templateIds, qty, options) => {
      try {
        const result = appendMultiSizeQueue(queue, { item, templateIds, qty, options });
        setQueue(result.queue);
        showToast(
          result.added
            ? `Added ${result.added} stickers across ${result.sizesAdded} sizes`
            : "Those sticker sizes are already queued."
        );
        return true;
      } catch (error) {
        showToast(error.message, "error");
        return false;
      }
    },
    [queue, showToast]
  );

  const handleSmartQueue = useCallback(
    (request, reviewedKey) => {
      try {
        const live = items.find((item) => item.id === request.item.id && item.sku === request.item.sku);
        if (!live || JSON.stringify(live) !== JSON.stringify(request.item)) {
          throw Error("Equipment changed; reopen the Designer and review again.");
        }
        const result = appendReviewedSmartQueue(queue, { ...request, item: live }, reviewedKey, items);
        setQueue(result.queue);
        showToast(
          result.added ? `Added ${result.added} reviewed smart-size copies` : "These exact sizes are already queued."
        );
        return true;
      } catch (error) {
        showToast(error.message, "error");
        return false;
      }
    },
    [queue, items, showToast]
  );

  const handleLibraryBatch = useCallback(
    // Returns { added } on success and false on error. quiet leaves the success message to the caller.
    (requests, { quiet = false } = {}) => {
      try {
        const result = appendLibraryBatch(queue, requests, defaultQueueOptions(settings), items);
        setQueue(result.queue);
        if (!quiet) {
          showToast(
            result.added ? `Added ${result.added} stickers to print queue` : "Selected stickers are already queued."
          );
        }
        return { added: result.added };
      } catch (error) {
        showToast(error.message, "error");
        return false;
      }
    },
    [queue, settings, items, showToast]
  );

  // ST-09: the stock loaded for each paper. Print Now checks its labels against that stock, as the Print page does.
  const { store: mediaStore } = useMediaStore();
  const { recordAll: recordHistory } = useJobHistory();

  // Instant Single Print Handler (direct label print - independent from print queue)
  const handleDirectPrintItem = useCallback(
    (item, templateId, qty, sequenceConfig, options, reservedWindow = null) => {
      if (isPrintingRef.current) {
        if (reservedWindow && !reservedWindow.closed) {
          try {
            reservedWindow.close();
          } catch (_) {}
        }
        showToast("A print job is already being prepared, please wait...", "error");
        return;
      }

      // Print Now runs the same planner and checks as the Print page.
      const paperSize = settings.paperSize || "Roll";
      const count = Math.max(1, parseInt(qty, 10) || 1);
      const seq = sequenceConfig || { enabled: false };
      // ST-09: the stock loaded for this paper sets the margin and gap, and decides which labels may go on it.
      const media = mediaStore ? activeMediaFor(mediaStore, slotFor(paperSize, false)) : null;
      // Print Now follows the orientation chosen on the Print page; a roll is never turned.
      const orientation = paperSize === "Roll" ? "portrait" : savedSheetOrientation();
      // The one line Print Now sends. Its history is recorded from this queue, as the Print page records its own.
      const queue = [
        {
          item,
          templateId,
          qty: count,
          sequenceConfig: seq,
          options,
          copies: !seq.enabled && count > 1,
        },
      ];
      const plan = planJob(queue, {
        paperSize,
        orientation,
        sheetMargin: media?.marginMm ?? DIRECT_SHEET_MARGIN_MM,
        sheetGap: media?.gapMm ?? DIRECT_SHEET_GAP_MM,
        media,
        settings,
        items,
      });
      if (!plan.ok) {
        if (reservedWindow && !reservedWindow.closed) {
          try {
            reservedWindow.close();
          } catch (_) {}
        }
        showToast(planBlockReason(plan) || "No stickers to print", "error");
        return;
      }

      isPrintingRef.current = true;
      const labels = plan.labels;
      // On A4 or Letter the labels go onto as few sheets as fit; on the roll, one per page.
      const sheets = paperSize !== "Roll" ? plan.pages.map((page) => page.items) : null;
      setDirectPrintJob({
        labels,
        sheets,
        templateId,
        options,
        paperSize,
        orientation,
        reservedWindow,
        plan,
        queue,
      });
    },
    [settings, showToast, items, mediaStore]
  );

  // A failed save is shown to the user, never left silent. Repeats are shown at most once every 8 seconds.
  const lastStorageErrorAtRef = useRef(0);
  useEffect(() => {
    const onStorageError = (event) => {
      const now = Date.now();
      if (now - lastStorageErrorAtRef.current < 8000) return;
      lastStorageErrorAtRef.current = now;
      const reason = event?.detail?.error ? ` (${event.detail.error})` : "";
      showToast(
        `Could not save your changes${reason}. The last saved copy is still in place. Try the change again.`,
        "error"
      );
    };
    window.addEventListener(STORAGE_ERROR_EVENT, onStorageError);
    return () => window.removeEventListener(STORAGE_ERROR_EVENT, onStorageError);
  }, [showToast]);

  // Process direct print staging job once DOM and SVGs are mounted
  useEffect(() => {
    if (!directPrintJob || !directPrintRef.current) return;

    const timer = setTimeout(async () => {
      let dispatched = false; // true once the print dialog is opened
      try {
        if (!directPrintRef.current) return;
        const contentHtml = directPrintRef.current.innerHTML;
        const paperSize = directPrintJob.paperSize || "Roll";
        // A landscape sheet is turned round, and its print dialog is set to landscape, as on the Print page.
        const landscape = paperSize !== "Roll" && directPrintJob.orientation === "landscape";
        const paperDims = sheetDimensions(paperSize, landscape ? "landscape" : "portrait", directPrintJob.templateId);
        const isElectron = Boolean(typeof window !== "undefined" && window.desktopPrint?.isElectron);
        // ST-04: the saved printer calibration for this paper size, read at print time (same as the Print page).
        // A landscape sheet has none: the calibration is measured for portrait sheets.
        const printerProfile = landscape ? null : activePrinterProfile(await loadPrinterProfiles(), paperSize);

        const html = buildPrintDocumentHtml({
          contentHtml,
          paperSize,
          paperDims,
          sheetMargin: 0,
          rollTemplateIds: directPrintJob.labels.map((entry) => entry.templateId),
          title: `Direct Print - ${directPrintJob.labels[0]?.item?.name || "Sticker"} (${directPrintJob.labels.length} Label${directPrintJob.labels.length > 1 ? "s" : ""})`,
          brandName: settings?.brand || "Babin Rentals",
          autoClose: true,
          suppressWindowPrint: isElectron, // Prevent double print in Electron desktop app
          calibration: printerProfile,
        });

        // The job history records this print before the dialog opens, as the Print page does, so a crash after this
        // point never loses it. A print that is cancelled or does not open is recorded as such, and counts nothing.
        const context = directPrintContext({
          plan: directPrintJob.plan,
          queue: directPrintJob.queue,
          settings,
          printerProfile,
        });
        if (!context.ok) throw Error(context.error);
        const recorded = await recordHistory((view) => printDrafts(view, context.ctx));
        if (!recorded.ok) throw Error(recorded.errors[0]);

        dispatched = true;
        const res = await executePrintHtml(
          html,
          `Direct Print - ${directPrintJob.labels[0]?.item?.name || "Sticker"}`,
          directPrintJob.reservedWindow,
          { landscape }
        );

        if (res.ok && !res.cancelled) {
          showToast(
            `Sent ${directPrintJob.labels.length} sticker(s) to printer. Confirm them in Job history once they are out.`
          );
        } else {
          const outcome = res.cancelled ? "print_cancelled" : "print_failed";
          const ended = await recordHistory(() =>
            printEndDrafts(context.ctx.plan.jobId, recorded.result.revisionId, context.ctx.keys, outcome)
          );
          if (!ended.ok) showToast(`The print result could not be recorded: ${ended.errors[0]}`, "error");
          if (!res.ok) showToast(res.error || "Failed to open print dialog", "error");
          else if (ended.ok) showToast("Print cancelled. Nothing was counted.");
        }
      } catch (err) {
        const reserved = directPrintJob.reservedWindow;
        if (!dispatched && reserved && !reserved.closed) {
          try {
            reserved.close();
          } catch (_) {}
        }
        showToast("Print error: " + (err.message || "Failed to print"), "error");
      } finally {
        isPrintingRef.current = false;
        setDirectPrintJob(null);
      }
    }, 80);

    return () => clearTimeout(timer);
  }, [directPrintJob, settings, showToast, recordHistory]);

  // Open item in Designer
  // Opens several Library items together in the Designer, showing the first one.
  const handleOpenDesignerBatch = (batch, template) => {
    if (!batch.length) return;
    setDesignerBatch(batch);
    setDesignerItem(batch[0]);
    if (template) setDesignerTemplate(template);
    setPage("designer");
  };

  const handleOpenDesigner = (item, template) => {
    setDesignerBatch([]);
    setDesignerItem(item);
    if (template) setDesignerTemplate(template);
    setPage("designer");
  };

  // Count total stickers in queue
  const totalQueuedStickers = queue.reduce((acc, q) => acc + (q.qty || 1), 0);

  if (loadError) {
    return (
      <div
        role="alert"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          height: "100dvh",
          padding: 24,
          textAlign: "center",
          background: C.bg,
          color: C.white,
        }}
      >
        <style>{APP_CSS}</style>
        <h1 style={{ fontSize: 18 }}>Your saved data could not be opened</h1>
        <p style={{ fontSize: 13, maxWidth: 480, lineHeight: 1.6 }}>
          Nothing has been changed. Close any other program that may be using the file, then try again. {loadError}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            padding: "8px 16px",
            background: C.red,
            border: "none",
            borderRadius: 6,
            color: "#FFFFFF",
            fontWeight: 700,
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100dvh",
        background: C.bg,
        color: C.white,
        overflow: "hidden",
      }}
    >
      <style>{APP_CSS}</style>
      {/* Top Application Header */}
      <header className="studio-header">
        {/* Brand logo */}
        <button
          type="button"
          title="Go to Library"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexShrink: 0,
            cursor: "pointer",
            background: "transparent",
            border: "none",
            padding: 0,
          }}
          onClick={() => setPage("library")}
        >
          <img
            src={settings?.customLogo || STICKER_LOGO}
            alt={settings?.brand || "Babin Rentals"}
            style={{
              height: isPhone ? 30 : 40,
              width: "auto",
              display: "block",
              ...(settings?.customLogo
                ? {}
                : theme === "dark"
                  ? { filter: "invert(1)", mixBlendMode: "screen" }
                  : { mixBlendMode: "multiply" }),
            }}
          />
          {viewportWidth > 1100 && (
            <span
              style={{
                borderLeft: `1px solid ${C.border}`,
                paddingLeft: 10,
                fontSize: 13,
                fontWeight: 700,
                color: C.muted,
                whiteSpace: "nowrap",
              }}
            >
              Sticker Studio
            </span>
          )}
        </button>

        {/* Center Navigation Links */}
        <nav style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {[
            {
              id: "library",
              label: "Library",
              icon: CONCEPT_ICONS.library,
              count: items.length,
              countNouns: ["item", "items"],
            },
            { id: "designer", label: "Designer", icon: CONCEPT_ICONS.designer },
            {
              id: "print",
              label: "Print Queue",
              icon: CONCEPT_ICONS.printQueue,
              count: totalQueuedStickers,
              countNouns: ["sticker", "stickers"],
              badgeColor: C.red,
            },
            { id: "import", label: "Import", icon: CONCEPT_ICONS.import },
            { id: "production", label: "Production", icon: CONCEPT_ICONS.production },
            {
              id: PRINT_SECTIONS.JOB_HISTORY,
              label: "Job history",
              icon: CONCEPT_ICONS.history,
              title: "Job history on the print page (Print Queue)",
              onSelect: () => openPrintSection(PRINT_SECTIONS.JOB_HISTORY),
            },
            {
              id: PRINT_SECTIONS.SCAN_CHECK,
              label: "Verify",
              icon: CONCEPT_ICONS.verify,
              title: "Scan check after printing (Print Queue)",
              onSelect: () => openPrintSection(PRINT_SECTIONS.SCAN_CHECK),
            },
          ].map((tab) => {
            const active = page === tab.id;
            const hasCount = tab.count != null && tab.count > 0;
            // The count is part of the name, because aria-label replaces the badge text for assistive technology.
            const accessibleName = hasCount
              ? `${tab.label}, ${tab.count} ${tab.count === 1 ? tab.countNouns[0] : tab.countNouns[1]}`
              : tab.label;
            return (
              <button
                key={tab.id}
                aria-label={accessibleName}
                title={tabTitle(tab)}
                aria-current={active ? "page" : undefined}
                onClick={tab.onSelect || (() => setPage(tab.id))}
                style={{
                  padding: isPhone ? "6px 8px" : "6px 14px",
                  background: active ? "var(--control)" : "transparent",
                  border: `1px solid ${active ? C.border : "transparent"}`,
                  borderRadius: 6,
                  color: active ? C.white : C.muted,
                  fontSize: 12,
                  fontWeight: active ? 700 : 500,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  transition: "all .15s",
                }}
              >
                <Icon as={tab.icon} size="md" />
                <span className="studio-nav-label">{isPhone && tab.id === "print" ? "Print" : tab.label}</span>
                {hasCount && (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: "1px 6px",
                      borderRadius: 10,
                      background: tab.badgeColor || "var(--wash)",
                      color: tab.badgeColor ? "#fff" : C.white,
                    }}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Global tools sit at the right of the main navigation. */}
        <div className="studio-global-tools">
          {/* Barcode Quick Scan Trigger */}
          <button
            onClick={() => setIsSearchOpen(true)}
            style={{
              padding: "6px 12px",
              background: "var(--control)",
              border: `1px solid ${C.border}`,
              borderRadius: 6,
              color: C.white,
              fontSize: 12,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
            aria-label="Quick Scan"
            title="Scan barcode or press Ctrl+/ to quickly find and print"
          >
            <Icon as={CONCEPT_ICONS.quickScan} size="md" color={C.red} />
            {viewportWidth > 1000 && <span style={{ whiteSpace: "nowrap" }}>Quick Scan</span>}
            {viewportWidth > 1000 && (
              <kbd
                style={{
                  background: "var(--control2)",
                  padding: "1px 5px",
                  borderRadius: 3,
                  fontSize: 10,
                  color: C.muted,
                  fontFamily: "inherit",
                }}
              >
                Ctrl /
              </kbd>
            )}
          </button>

          <button
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            style={{
              padding: "6px 10px",
              background: "transparent",
              border: `1px solid ${C.border}`,
              borderRadius: 6,
              color: C.white,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
            }}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            <Icon as={theme === "dark" ? CONCEPT_ICONS.switchToLight : CONCEPT_ICONS.switchToDark} size="md" />
          </button>

          {/* Settings Trigger */}
          <button
            onClick={() => setIsSettingsOpen(true)}
            style={{
              padding: "6px 10px",
              background: isSettingsOpen ? "var(--control)" : "transparent",
              border: `1px solid ${C.border}`,
              borderRadius: 6,
              color: C.white,
              fontSize: 14,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            aria-label="App Settings & Branding"
            title="App Settings & Branding"
          >
            <Icon as={CONCEPT_ICONS.settings} size="md" />
          </button>
        </div>
      </header>

      {/* Main View Area */}
      <main
        ref={mainRef}
        onPointerDown={(e) => e.currentTarget.removeAttribute("tabindex")}
        style={{
          outline: "none",
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          display: "flex",
          overflow: "hidden",
          position: "relative",
        }}
      >
        {page === "library" && (
          <ErrorBoundary resetKeys={[page, items.length]}>
            <LibraryView
              items={items}
              onOpenPrintQueue={() => setPage("print")}
              setItems={setItems}
              onOpenDesigner={handleOpenDesigner}
              onOpenDesignerBatch={handleOpenDesignerBatch}
              onAddToQueue={handleAddToQueue}
              onAddLibraryBatch={handleLibraryBatch}
              showToast={showToast}
              isMobile={isMobile}
              isPhone={isPhone}
              settings={settings}
            />
          </ErrorBoundary>
        )}

        {page === "designer" && (
          <ErrorBoundary resetKeys={[page, designerItem?.id]}>
            <DesignerView
              items={items}
              selectedItem={designerItem}
              batch={designerBatch}
              setSelectedItem={setDesignerItem}
              templateId={designerTemplate}
              setTemplateId={setDesignerTemplate}
              onAddToQueue={handleAddToQueue}
              onAddSizesToQueue={handleAddSizesToQueue}
              onAddSmartToQueue={handleSmartQueue}
              onDirectPrintItem={handleDirectPrintItem}
              showToast={showToast}
              isMobile={isMobile}
              isPhone={isPhone}
              settings={settings}
            />
          </ErrorBoundary>
        )}

        {page === "print" && (
          <ErrorBoundary resetKeys={[page, queue.length]}>
            <PrintView
              queue={queue}
              setQueue={setQueue}
              showToast={showToast}
              isMobile={isMobile}
              isPhone={isPhone}
              settings={settings}
              items={items}
              focusSection={printSection}
              dialogOpen={isSettingsOpen || isSearchOpen}
            />
          </ErrorBoundary>
        )}

        {page === "production" && (
          <ErrorBoundary resetKeys={[page]}>
            <ProductionWorkspace
              items={items}
              onOpenPrint={() => setPage("print")}
              rollDpi={loadedRollDpi(mediaStore)}
            />
          </ErrorBoundary>
        )}

        {page === "import" && (
          <ErrorBoundary resetKeys={[page]}>
            <ImportView
              queue={queue}
              setQueue={setQueue}
              onOpenPrintQueue={() => setPage("print")}
              items={items}
              setItems={setItems}
              showToast={showToast}
              onDone={() => setPage("library")}
              isMobile={isMobile}
              isPhone={isPhone}
              settings={settings}
            />
          </ErrorBoundary>
        )}
      </main>

      {/* Quick Search & Barcode Scan Modal */}
      <QuickSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        items={items}
        onAddToQueue={handleAddToQueue}
        onOpenInDesigner={handleOpenDesigner}
        settings={settings}
        isPhone={isPhone}
      />

      {/* App & Brand Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        showToast={showToast}
        isPhone={isPhone}
        settings={settings}
        onSaveSettings={setSettings}
        allItems={items}
        allQueue={queue}
        onRestoreBackup={(backup, mode = "replace") => {
          // Stock profiles and printer/cutter calibration (ST-09). Backups from before them restore as before.
          applyProfileBackup(backup, mode)
            .then(({ written, skipped }) => {
              if (written.length) {
                announceMediaChange();
                announceCalibrationChange();
              }
              // The job history is merged, never replaced: a restore adds the events the backup has.
              if (written.includes("job history")) announceJobHistoryChange();
              if (written.includes("placement guides")) window.dispatchEvent(new Event(PLACEMENT_CHANGED));
              if (skipped.includes("placement guides"))
                showToast("Placement guides were not restored; local guides are unchanged.", "error");
              if (skipped.includes("job history")) {
                showToast(
                  "The backup's job history was not restored. The job history on this computer is unchanged.",
                  "error"
                );
              }
            })
            .catch(() => showToast("The backup's stock profiles or calibration could not be saved.", "error"));
          if (mode === "merge") {
            const merged = mergeBackupData({
              currentItems: items,
              currentQueue: queue,
              currentSettings: settings,
              backupData: backup,
            });
            setSettings(merged.settings);
            setItems(merged.items);
            setQueue(merged.queue);
            showToast(`Merged ${backup.items?.length || 0} item(s) from backup`);
          } else {
            if (backup.settings) setSettings(backup.settings);
            if (Array.isArray(backup.items)) setItems(backup.items);
            if (Array.isArray(backup.queue)) setQueue(backup.queue);
            showToast(`Restored ${backup.items?.length || 0} item(s) from backup`);
          }
        }}
      />

      {/* Toast Notification */}
      {/* The live region is always mounted so screen readers announce each new message. */}
      <div className="app-toast-region" role="status" aria-live="polite" aria-atomic="false">
        {[toasts.error, toasts.success].filter(Boolean).map((toast) => (
          <div
            key={toast.id}
            className={`app-toast ${TOAST_STYLES[toast.type]?.className ?? TOAST_STYLES.success.className}`}
          >
            <Icon
              as={TOAST_STYLES[toast.type]?.icon ?? TOAST_STYLES.success.icon}
              size="md"
              className="app-toast-icon"
              aria-hidden="true"
            />
            <span className="app-toast-text">{toast.message}</span>
            <button
              type="button"
              className="app-toast-close"
              aria-label="Dismiss notification"
              title="Dismiss notification"
              onClick={() => dismissToast(toast.type)}
            >
              <Icon as={CONCEPT_ICONS.close} />
            </button>
          </div>
        ))}
      </div>

      {/* Offscreen Staging Container for Direct / Instant Printing */}
      {directPrintJob && (
        <div
          style={{
            position: "fixed",
            left: -99999,
            top: -99999,
            pointerEvents: "none",
            opacity: 0,
          }}
        >
          <div ref={directPrintRef}>
            {directPrintJob.sheets
              ? directPrintJob.sheets.map((placedItems, pIdx) => (
                  <div key={pIdx} className="page-sheet" style={{ padding: 0 }}>
                    {placedItems.map((placed) => (
                      <PlacedSticker
                        key={placed.entry._uniqueId}
                        placed={placed}
                        k={3.7795}
                        entry={placed.entry}
                        theme={placed.entry.options?.theme || settings.defaultTheme || "light"}
                        codeType={placed.entry.options?.codeType || settings.defaultCodeType || "qr"}
                        logoPlacement={placed.entry.options?.logoPlacement || settings.logoPlacement || "left"}
                        fontScale={placed.entry.options?.fontScale || settings.fontScale || "standard"}
                        showCutMarks={settings?.showCutMarks || false}
                        outline
                        settings={settings}
                      />
                    ))}
                  </div>
                ))
              : directPrintJob.labels.map((entry) => (
                  <div key={entry._uniqueId} className="roll-label" style={{ page: rollPageName(entry.templateId) }}>
                    <StickerRender
                      templateId={entry.templateId}
                      item={entry.item}
                      scale={3.7795}
                      theme={entry.options?.theme || settings.defaultTheme || "light"}
                      codeType={entry.options?.codeType || settings.defaultCodeType || "qr"}
                      logoPlacement={entry.options?.logoPlacement || settings.logoPlacement || "left"}
                      fontScale={entry.options?.fontScale || settings.fontScale || "standard"}
                      showCutMarks={settings?.showCutMarks || false}
                      settings={settings}
                    />
                  </div>
                ))}
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { PAGES, STORE_KEYS, DEFAULT_SETTINGS, resolveTemplateId } from "./src/config/tokens.js";
import { isEditableTarget, isSettingsShortcut, pageForShortcut } from "./src/utils/navigation.js";
import { storeLoadChecked, storeSave, STORAGE_ERROR_EVENT } from "./src/utils/storage.js";
import { appendMultiSizeQueue } from "./src/utils/multiSizeQueue.js";
import { addToQueue } from "./src/utils/queueAdd.js";
import { STICKER_LOGO } from "./src/config/stickerLogo.js";
import { APP_CSS, DARK, LIGHT, initialAppTheme } from "./src/config/theme.js";
import { useViewport } from "./src/config/useViewport.js";
import { AppShell } from "./src/components/shell/AppShell.jsx";
import { ToastRegion } from "./src/components/shell/ToastRegion.jsx";
import { pageHeading } from "./src/components/shell/navItems.js";
import { Button } from "./src/components/common/Button.jsx";
import { InlineAlert } from "./src/components/common/InlineAlert.jsx";

import { ImportView } from "./src/components/import/ImportView.jsx";
import { ProductionWorkspace } from "./src/components/production/ProductionWorkspace.jsx";
import { LibraryView } from "./src/components/library/LibraryView.jsx";
import { DesignerView } from "./src/components/designer/DesignerView.jsx";
import { PrintView } from "./src/components/print/PrintView.jsx";
import { SettingsModal } from "./src/components/common/SettingsModal.jsx";
import { QuickSearchModal } from "./src/components/common/QuickSearchModal.jsx";
import { StickerRender } from "./src/components/sticker/StickerRender.jsx";
import { buildPrintDocumentHtml, executePrintHtml, getPaperDimensions, rollPageName } from "./src/utils/printUtils.js";
import { planJob, planBlockReason } from "./src/utils/jobPlanner.js";
import { PlacedSticker } from "./src/components/print/PlacedSticker.jsx";
import { mergeBackupData } from "./src/utils/backupUtils.js";
import { activePrinterProfile, loadPrinterProfiles } from "./src/utils/calibration.js";
import { applyProfileBackup } from "./src/utils/profileBackup.js";
import { announceMediaChange, useMediaStore } from "./src/components/print/useMediaProfiles.js";
import { activeMediaFor, slotFor } from "./src/utils/mediaProfiles.js";
import { announceCalibrationChange } from "./src/components/calibration/useCalibrationProfiles.js";
import { announceJobHistoryChange } from "./src/components/print/useJobHistory.js";
import { PLACEMENT_CHANGED } from "./src/utils/placementRecords.js";

// Sheet layout for "Print Now" on A4 or Letter: the Print page's default margin and gap.
const DIRECT_SHEET_MARGIN_MM = 5;
const DIRECT_SHEET_GAP_MM = 1.5;

// The whole stylesheet, mounted once per render path (the load-error screen or the app, never both).
function AppStyles() {
  return <style>{APP_CSS}</style>;
}

export default function App() {
  const { isPhone, isCompact, navMode } = useViewport();
  // Deprecated: `isMobile` is "narrower than the desktop band" (< 1280). New code uses the CSS bands instead.
  const isMobile = isCompact;

  // App State
  const [page, setPage] = useState("library");
  const [items, setItems] = useState([]);
  const [queue, setQueue] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [toast, setToast] = useState(null);
  const [theme, setTheme] = useState(() => initialAppTheme());
  const toastTimerRef = useRef(null);
  // The phone bar's More sheet (held here so the keyboard shortcuts can stay out of its way).
  const [moreOpen, setMoreOpen] = useState(false);
  // Storage: "idle" before the first save, "saved" with the time of the last one, "error" while a save is failing.
  const [saveState, setSaveState] = useState({ status: "idle" });
  const failedKeysRef = useRef(new Map());
  // Bumped by "Try again" so every save effect below runs again with the current data.
  const [saveNonce, setSaveNonce] = useState(0);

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
  // A toast is for a success. An error toast is a temporary shim until every view shows its errors inline.
  // Errors stay a little longer so they can be read; each message gets its own id so it animates in again.
  // An optional third argument { label, onAction } adds an action button (for example "Undo").
  // Keyboard focus on a toast (its Dismiss or action button) holds its timer until focus leaves. The toast body does
  // not take pointer events, so a toast never blocks the control beneath it.
  const toastFocusHeldRef = useRef(false);
  const startToastTimer = useCallback((ms) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, ms);
  }, []);

  const showToast = useCallback(
    (message, type = "success", action = null) => {
      toastFocusHeldRef.current = false;
      const withAction = action && action.label && typeof action.onAction === "function" ? action : null;
      setToast({ id: Date.now() + Math.random(), message, type, action: withAction });
      startToastTimer(type === "error" ? 5000 : withAction ? 6000 : 3200);
    },
    [startToastTimer]
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastFocusHeldRef.current = false;
    setToast(null);
  }, []);

  const holdToast = useCallback(
    (on) => {
      toastFocusHeldRef.current = on;
      if (on) {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      } else {
        startToastTimer(2000);
      }
    },
    [startToastTimer]
  );

  // Every save goes through here, so the header can show "Saved 14:02". A failed save is reported by storeSave
  // itself (the storage error event below), which is what raises the banner.
  const persist = useCallback(async (key, data) => {
    const result = await storeSave(key, data);
    if (result?.ok) {
      failedKeysRef.current.delete(key);
      setSaveState({ status: failedKeysRef.current.size ? "error" : "saved", at: Date.now() });
    }
    return result;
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
    persist(STORE_KEYS.items, items);
  }, [items, loaded, persist, saveNonce]);

  useEffect(() => {
    if (!loaded) return;
    persist(STORE_KEYS.queue, queue);
  }, [queue, loaded, persist, saveNonce]);

  useEffect(() => {
    if (!loaded) return;
    persist(STORE_KEYS.settings, settings);
  }, [settings, loaded, persist, saveNonce]);

  useEffect(() => {
    if (!loaded) return;
    persist(STORE_KEYS.page, page);
  }, [page, loaded, persist, saveNonce]);

  useEffect(() => {
    if (!loaded) return;
    persist(STORE_KEYS.designerTemplate, designerTemplate);
  }, [designerTemplate, loaded, persist, saveNonce]);

  useEffect(() => {
    if (!loaded) return;
    if (designerItem) {
      persist(STORE_KEYS.designerItemRef, { id: designerItem.id, sku: designerItem.sku });
    }
  }, [designerItem, loaded, persist, saveNonce]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    // The browser's own chrome (address bar on a phone) follows the theme.
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", (theme === "dark" ? DARK : LIGHT).canvas);
    if (loaded) persist(STORE_KEYS.theme, theme);
  }, [theme, loaded, persist, saveNonce]);

  // "Try again" on the save-failure banner: forget the failures and save everything again.
  const retrySave = useCallback(() => {
    failedKeysRef.current.clear();
    setSaveState((prev) => ({ status: "idle", at: prev.at }));
    setSaveNonce((n) => n + 1);
  }, []);

  // The More sheet only exists on the phone bar.
  useEffect(() => {
    if (navMode !== "bar") setMoreOpen(false);
  }, [navMode]);

  // Global Keyboard Shortcuts (Pressing "/" opens Quick Search & Barcode Scanner). Like the page shortcuts below,
  // it never steals the key from a text field, ignores Ctrl/Cmd/Alt combinations, and stays out of an open dialog.
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isSettingsOpen || isSearchOpen || moreOpen) return;
      if (isEditableTarget(e.target) || isEditableTarget(document.activeElement)) return;
      e.preventDefault();
      setIsSearchOpen(true);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSettingsOpen, isSearchOpen, moreOpen]);

  // ST-20: Alt+1 to Alt+5 switch pages, Ctrl+, opens App Settings. Ignored while a dialog is open, so a dialog's
  // own keys (Tab trap, Escape) are never overridden.
  useEffect(() => {
    const handleNavShortcut = (e) => {
      if (isSettingsOpen || isSearchOpen || moreOpen) return;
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
  }, [isSettingsOpen, isSearchOpen, moreOpen]);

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
    mainRef.current?.focus({ preventScroll: true });
  }, [page, loaded, isSettingsOpen, isSearchOpen]);

  // Add Item to Queue Handler
  const handleAddToQueue = useCallback(
    (item, templateId, qty = 1, sequenceConfig = null, options = null, { wholeSet = false } = {}) => {
      const resolved = resolveTemplateId(templateId);
      // Fill in the defaults first, so a second add of the same item matches the entry the first one made.
      const opts = options || {
        theme: settings.defaultTheme || "light",
        codeType: settings.defaultCodeType || "qr",
      };
      const seq = sequenceConfig || { enabled: false };
      const count = Math.max(1, parseInt(qty, 10) || 1);
      const line = { item, templateId: resolved, count, sequenceConfig: seq, options: opts, wholeSet };
      const { added } = addToQueue(queue, line);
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

  // Returns true when the sizes were queued, or { ok: false, message } when they could not be. The failure is also
  // shown as a toast (a temporary shim) unless the caller shows it inline and passes { quiet: true }.
  const handleAddSizesToQueue = useCallback(
    (item, templateIds, qty, options, { quiet = false } = {}) => {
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
        if (!quiet) showToast(error.message, "error");
        return { ok: false, message: error.message };
      }
    },
    [queue, showToast]
  );

  // ST-09: the stock loaded for each paper. Print Now checks its labels against that stock, as the Print page does.
  const { store: mediaStore } = useMediaStore();

  // Instant Single Print Handler (direct label print - independent from print queue).
  // Returns { ok: true } when the job was staged, or { ok: false, message } when it was refused. A refusal is also
  // shown as a toast (a temporary shim) unless the caller shows it inline and passes { quiet: true }.
  const handleDirectPrintItem = useCallback(
    (item, templateId, qty, sequenceConfig, options, reservedWindow = null, { quiet = false } = {}) => {
      if (isPrintingRef.current) {
        if (reservedWindow && !reservedWindow.closed) {
          try {
            reservedWindow.close();
          } catch (_) {}
        }
        const message = "A print job is already being prepared, please wait...";
        if (!quiet) showToast(message, "error");
        return { ok: false, message };
      }

      // Print Now runs the same planner and checks as the Print page.
      const paperSize = settings.paperSize || "Roll";
      const count = Math.max(1, parseInt(qty, 10) || 1);
      const seq = sequenceConfig || { enabled: false };
      // ST-09: the stock loaded for this paper sets the margin and gap, and decides which labels may go on it.
      const media = mediaStore ? activeMediaFor(mediaStore, slotFor(paperSize, false)) : null;
      const plan = planJob(
        [
          {
            item,
            templateId,
            qty: count,
            sequenceConfig: seq,
            options,
            copies: !seq.enabled && count > 1,
          },
        ],
        {
          paperSize,
          sheetMargin: media?.marginMm ?? DIRECT_SHEET_MARGIN_MM,
          sheetGap: media?.gapMm ?? DIRECT_SHEET_GAP_MM,
          media,
          settings,
          items,
        }
      );
      if (!plan.ok) {
        if (reservedWindow && !reservedWindow.closed) {
          try {
            reservedWindow.close();
          } catch (_) {}
        }
        const message = planBlockReason(plan) || "No stickers to print";
        if (!quiet) showToast(message, "error");
        return { ok: false, message };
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
        reservedWindow,
      });
      return { ok: true };
    },
    [settings, showToast, items, mediaStore]
  );

  // A failed save is shown to the user, never left silent: a banner stays up while any save is failing (it replaces
  // the repeating error toast) and the header says "Not saved".
  useEffect(() => {
    const onStorageError = (event) => {
      failedKeysRef.current.set(event?.detail?.key || "unknown", event?.detail?.error || "");
      setSaveState((prev) => ({ status: "error", at: prev.at, reason: event?.detail?.error || "" }));
    };
    window.addEventListener(STORAGE_ERROR_EVENT, onStorageError);
    return () => window.removeEventListener(STORAGE_ERROR_EVENT, onStorageError);
  }, []);

  // Process direct print staging job once DOM and SVGs are mounted
  useEffect(() => {
    if (!directPrintJob || !directPrintRef.current) return;

    const timer = setTimeout(async () => {
      try {
        if (!directPrintRef.current) return;
        const contentHtml = directPrintRef.current.innerHTML;
        const paperSize = directPrintJob.paperSize || "Roll";
        const paperDims = getPaperDimensions(paperSize, directPrintJob.templateId);
        const isElectron = Boolean(typeof window !== "undefined" && window.desktopPrint?.isElectron);
        // ST-04: the saved printer calibration for this paper size, read at print time (same as the Print page).
        const printerProfile = activePrinterProfile(await loadPrinterProfiles(), paperSize);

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

        const res = await executePrintHtml(
          html,
          `Direct Print - ${directPrintJob.labels[0]?.item?.name || "Sticker"}`,
          directPrintJob.reservedWindow
        );

        if (!res.ok) {
          showToast(res.error || "Failed to open print dialog", "error");
        } else if (res.cancelled) {
          showToast("Print cancelled");
        } else {
          showToast(`Sent ${directPrintJob.labels.length} sticker(s) to printer`);
        }
      } catch (err) {
        showToast("Print error: " + (err.message || "Failed to print"), "error");
      } finally {
        isPrintingRef.current = false;
        setDirectPrintJob(null);
      }
    }, 80);

    return () => clearTimeout(timer);
  }, [directPrintJob, settings, showToast]);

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

  // The ids and SKUs of the items that are in the print queue, so the Library can show an "In queue" status.
  const queuedKeys = useMemo(() => {
    const keys = new Set();
    for (const entry of queue) {
      if (entry?.item?.id != null) keys.add(String(entry.item.id));
      if (entry?.item?.sku) keys.add(String(entry.item.sku));
    }
    return keys;
  }, [queue]);

  const heading = pageHeading(page, {
    itemCount: items.length,
    queuedLabels: totalQueuedStickers,
    queueEntries: queue.length,
    designerItemName: designerItem?.name || "",
  });

  if (loadError) {
    return (
      <div className="app-loaderror">
        <AppStyles />
        <div className="ui-card ui-card--pad app-loaderror-card">
          <h1 className="app-loaderror-title">Your saved data could not be opened</h1>
          <InlineAlert tone="error" title="Nothing has been changed">
            Close any other program that may be using the file, then try again. {loadError}
          </InlineAlert>
          <Button variant="primary" tall onClick={() => window.location.reload()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const saveBanner =
    saveState.status === "error" ? (
      <InlineAlert
        tone="error"
        title="Changes are not being saved"
        actions={
          <Button size="sm" variant="secondary" onClick={retrySave}>
            Try again
          </Button>
        }
      >
        Your last saved copy is still in place.{saveState.reason ? ` (${saveState.reason})` : ""}
      </InlineAlert>
    ) : null;

  return (
    <>
      <AppStyles />
      <AppShell
        navMode={navMode}
        density={settings?.density === "floor" ? "floor" : undefined}
        page={page}
        title={heading.title}
        subtitle={heading.subtitle}
        counts={{ library: items.length, print: totalQueuedStickers }}
        brand={{
          name: settings?.brand || "Babin Rentals",
          logoSrc: settings?.customLogo || STICKER_LOGO,
          custom: Boolean(settings?.customLogo),
        }}
        theme={theme}
        onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onGoHome={() => setPage("library")}
        onNavigate={setPage}
        onOpenSection={openPrintSection}
        moreOpen={moreOpen}
        onMoreOpenChange={setMoreOpen}
        saveState={loaded ? saveState : { status: "idle" }}
        banner={saveBanner}
        mainRef={mainRef}
        extras={
          <>
            {/* Quick Search & Barcode Scan Modal */}
            <QuickSearchModal
              isOpen={isSearchOpen}
              onClose={() => setIsSearchOpen(false)}
              items={items}
              onAddToQueue={handleAddToQueue}
              onOpenInDesigner={handleOpenDesigner}
              onOpenImport={() => setPage("import")}
              settings={settings}
            />

            {/* App & Brand Settings Modal */}
            <SettingsModal
              isOpen={isSettingsOpen}
              onClose={() => setIsSettingsOpen(false)}
              showToast={showToast}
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
            <ToastRegion toast={toast} onDismiss={dismissToast} onHold={holdToast} />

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
                        <div
                          key={entry._uniqueId}
                          className="roll-label"
                          style={{ page: rollPageName(entry.templateId) }}
                        >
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
          </>
        }
      >
        {page === "library" && (
          <LibraryView
            items={items}
            onOpenPrintQueue={() => setPage("print")}
            setItems={setItems}
            onOpenDesigner={handleOpenDesigner}
            onOpenDesignerBatch={handleOpenDesignerBatch}
            onAddToQueue={handleAddToQueue}
            showToast={showToast}
            isMobile={isMobile}
            isPhone={isPhone}
            settings={settings}
            loaded={loaded}
            queuedKeys={queuedKeys}
            onOpenImport={() => setPage("import")}
          />
        )}

        {page === "designer" && (
          <DesignerView
            items={items}
            selectedItem={designerItem}
            batch={designerBatch}
            setSelectedItem={setDesignerItem}
            templateId={designerTemplate}
            setTemplateId={setDesignerTemplate}
            onAddToQueue={handleAddToQueue}
            onAddSizesToQueue={handleAddSizesToQueue}
            onDirectPrintItem={handleDirectPrintItem}
            showToast={showToast}
            isMobile={isMobile}
            isPhone={isPhone}
            settings={settings}
            onOpenImport={() => setPage("import")}
          />
        )}

        {page === "print" && (
          <PrintView
            queue={queue}
            setQueue={setQueue}
            showToast={showToast}
            isMobile={isMobile}
            isPhone={isPhone}
            settings={settings}
            items={items}
            focusSection={printSection}
            onOpenLibrary={() => setPage("library")}
          />
        )}

        {page === "production" && <ProductionWorkspace items={items} onOpenPrint={() => setPage("print")} />}

        {page === "import" && (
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
        )}
      </AppShell>
    </>
  );
}

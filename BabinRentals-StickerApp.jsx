import React, { Suspense, lazy, useState, useEffect, useRef, useCallback, useMemo, useReducer } from "react";
import { EMPTY_TOASTS, SUCCESS_TOAST_MS, makeToast, toastReducer } from "./src/utils/toastSlots.js";
import { PAGES, STORE_KEYS, DEFAULT_SETTINGS, resolveTemplateId } from "./src/config/tokens.js";
import {
  PRINT_SECTIONS,
  isDialogOpen,
  isEditableTarget,
  isSettingsShortcut,
  pageForShortcut,
} from "./src/utils/navigation.js";
import { storeLoadChecked, storeSave, STORAGE_ERROR_EVENT } from "./src/utils/storage.js";
import { appendMultiSizeQueue } from "./src/utils/multiSizeQueue.js";
import { appendLibraryLooks, libraryDesign, libraryOptions } from "./src/utils/libraryLooks.js";
import { appendDesignerBatch, batchKey } from "./src/utils/designerBatch.js";
import { appendDesignerDrafts } from "./src/utils/designerDrafts.js";
import {
  mergeProductDesignStores,
  readProductDesigns,
  serializeProductDesigns,
} from "./src/utils/productDesignStore.js";
import { EMPTY_CATEGORY_DESIGNS, mergeCategoryDesigns, readCategoryDesigns } from "./src/utils/categoryDesigns.js";
import { appendReviewedSmartQueue } from "./src/utils/smartSizes.js";
import { addToQueue, defaultQueueOptions } from "./src/utils/queueAdd.js";
import { queueManualBatch } from "./src/utils/manualLabelBatch.js";
import { STICKER_LOGO } from "./src/config/stickerLogo.js";
import { APP_CSS, DARK, LIGHT, initialAppTheme } from "./src/config/theme.js";
import { useViewport } from "./src/config/useViewport.js";
import { AppShell } from "./src/components/shell/AppShell.jsx";
import { ErrorBoundary } from "./src/components/common/ErrorBoundary.jsx";
import { CommandPalette } from "./src/components/common/CommandPalette.jsx";
import { readNavCollapsed, writeNavCollapsed } from "./src/components/shell/navCollapse.js";
import { pageHeading } from "./src/components/shell/navItems.js";
import { Button } from "./src/components/common/Button.jsx";
import { InlineAlert } from "./src/components/common/InlineAlert.jsx";
import { CONCEPT_ICONS, Icon } from "./src/components/common/Icon.jsx";

const ImportView = lazy(() =>
  import("./src/components/import/ImportView.jsx").then((m) => ({ default: m.ImportView }))
);
const ProductionWorkspace = lazy(() =>
  import("./src/components/production/ProductionWorkspace.jsx").then((m) => ({ default: m.ProductionWorkspace }))
);
import { LibraryView } from "./src/components/library/LibraryView.jsx";
import { DesignerView } from "./src/components/designer/DesignerView.jsx";
const PrintView = lazy(() => import("./src/components/print/PrintView.jsx").then((m) => ({ default: m.PrintView })));
const SettingsModal = lazy(() =>
  import("./src/components/common/SettingsModal.jsx").then((m) => ({ default: m.SettingsModal }))
);
import { buildUpdateSafetyContext, useDesktopUpdater } from "./src/hooks/useDesktopUpdater.js";
import { QuickSearchModal } from "./src/components/common/QuickSearchModal.jsx";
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
import { isCustomTemplateId } from "./src/utils/customTemplate.js";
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

// The whole stylesheet, mounted once per render path (the load-error screen or the app, never both).
function AppStyles() {
  return <style>{APP_CSS}</style>;
}

export default function App() {
  // The desktop sidebar can collapse to the icon rail. The choice is remembered, and only the desktop band shows it.
  const [navCollapsed, setNavCollapsed] = useState(readNavCollapsed);

  // The heavy views load on first use. Warm their chunks once the first screen is up, so opening one does not
  // wait for a download. A failed warm-up is harmless: the view still loads when it is opened.
  useEffect(() => {
    const warm = () => {
      import("./src/components/print/PrintView.jsx").catch(() => {});
      import("./src/components/production/ProductionWorkspace.jsx").catch(() => {});
      import("./src/components/import/ImportView.jsx").catch(() => {});
      import("./src/components/common/SettingsModal.jsx").catch(() => {});
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(warm, { timeout: 2000 });
      return () => window.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(warm, 300);
    return () => window.clearTimeout(id);
  }, []);
  const { isPhone, isCompact, navMode } = useViewport(navCollapsed);
  const toggleNavCollapsed = useCallback(() => setNavCollapsed((collapsed) => !collapsed), []);
  useEffect(() => {
    writeNavCollapsed(navCollapsed);
  }, [navCollapsed]);
  // Deprecated: `isMobile` is "narrower than the desktop band" (< 1280). New code uses the CSS bands instead.
  const isMobile = isCompact;

  // App State
  const [page, setPage] = useState("library");
  const [items, setItems] = useState([]);
  const [queue, setQueue] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(null);
  // Success and error toasts occupy separate slots (src/utils/toastSlots.js).
  const [toasts, dispatchToast] = useReducer(toastReducer, EMPTY_TOASTS);
  const [theme, setTheme] = useState(() => initialAppTheme());
  const toastTimerRef = useRef(null);
  // Storage: "idle" before the first save, "saved" with the time of the last one, "error" while a save is failing.
  const [saveState, setSaveState] = useState({ status: "idle" });
  const failedKeysRef = useRef(new Map());
  // Work the update guard waits for: saves still in flight, a print or PDF export in PrintView, and a backup or
  // restore. The backup count goes up and down per run, so overlapping runs cannot clear each other.
  const [savesPending, setSavesPending] = useState(0);
  const [printBusy, setPrintBusy] = useState(false);
  const [backupBusyCount, setBackupBusyCount] = useState(0);
  const reportBackupBusy = useCallback((busy) => setBackupBusyCount((n) => Math.max(0, n + (busy ? 1 : -1))), []);
  // Bumped by "Try again" so every save effect below runs again with the current data.
  const [saveNonce, setSaveNonce] = useState(0);

  // Designer State
  const [designerItem, setDesignerItem] = useState(null);
  // The Library items opened together in the Designer; empty when a single item was opened.
  const [designerBatch, setDesignerBatch] = useState([]);
  const [designerTemplate, setDesignerTemplate] = useState("t3");
  const [designerSection, setDesignerSection] = useState("products");
  const [designerDrafts, setDesignerDrafts] = useState(() => new Map());
  const [productDesignWarning, setProductDesignWarning] = useState("");
  const productDesignStorageReady = useRef(false);
  // The look new stickers of a category start with. `ready` stays false when the saved looks cannot be read, so they are
  // never written over.
  const [categoryDesigns, setCategoryDesigns] = useState(EMPTY_CATEGORY_DESIGNS);
  const [categoryDesignsReady, setCategoryDesignsReady] = useState(false);

  // Modals
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsMounted, setSettingsMounted] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [designerIntent, setDesignerIntent] = useState(null);

  // Direct Print Staging Job
  const [directPrintJob, setDirectPrintJob] = useState(null);
  const directPrintRef = useRef(null);
  const isPrintingRef = useRef(false);

  // Toast Helper
  // Toasts. A success and an error have separate slots, so a confirmation can neither wipe an error out nor hide
  // behind it. An error stays until it is dismissed. A success hides itself after a while, and keyboard focus on it
  // holds that timer until focus leaves. Each message gets its own id so it animates in again. An optional third
  // argument { label, onAction } adds an action button (for example "Undo").
  const showToast = useCallback((message, type = "success", action = null) => {
    const withAction = action && action.label && typeof action.onAction === "function" ? action : null;
    const next = { ...makeToast(message, type), action: withAction };
    if (next.type !== "error") {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(
        () => dispatchToast({ type: "dismiss", kind: "success" }),
        withAction ? 6000 : SUCCESS_TOAST_MS
      );
    }
    dispatchToast({ type: "show", toast: next });
  }, []);

  const dismissToast = useCallback((kind = "success") => {
    if (kind !== "error" && toastTimerRef.current) clearTimeout(toastTimerRef.current);
    dispatchToast({ type: "dismiss", kind });
  }, []);

  const holdToast = useCallback((on) => {
    if (on) {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    } else {
      toastTimerRef.current = setTimeout(() => dispatchToast({ type: "dismiss", kind: "success" }), 2000);
    }
  }, []);

  // Every save goes through here, so the header can show "Saved 14:02". A failed save is reported by storeSave
  // itself (the storage error event below), which is what raises the banner.
  const persist = useCallback(async (key, data) => {
    setSavesPending((n) => n + 1);
    try {
      const result = await storeSave(key, data);
      if (result?.ok) {
        failedKeysRef.current.delete(key);
        setSaveState({ status: failedKeysRef.current.size ? "error" : "saved", at: Date.now() });
      }
      return result;
    } finally {
      setSavesPending((n) => Math.max(0, n - 1));
    }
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
        storeLoadChecked(STORE_KEYS.productDesigns),
        storeLoadChecked(STORE_KEYS.categoryDesigns),
      ]);

      if (!alive) return;

      // A value that cannot be read is not an empty one. Carrying on would save defaults over it, so nothing
      // is loaded and, with `loaded` still false, nothing is saved.
      const unreadable = results.slice(0, 7).find((result) => !result.ok);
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
            qr_url: "",
            isPrinted: true,
          },
          {
            id: "demo-2",
            sku: "LNS-SIG-2470",
            name: "Sigma 24-70mm f/2.8 DG DN Art Lens (Sony E)",
            category: "Lens",
            qr_url: "",
            isPrinted: false,
          },
          {
            id: "demo-3",
            sku: "LGT-APU-MC8",
            name: "Aputure MC Pro RGB LED 8-Light Kit",
            category: "Lighting",
            qr_url: "",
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

      // Optional design data must not prevent inventory/printing from opening or overwrite unreadable data.
      try {
        if (!results[7].ok) throw Error(results[7].error);
        setDesignerDrafts(readProductDesigns(results[7].value, restoredItems));
        productDesignStorageReady.current = true;
      } catch {
        setProductDesignWarning(
          "Saved designs could not be read. Existing design data is unchanged; new designs are session-only."
        );
      }
      try {
        if (!results[8].ok) throw Error(results[8].error);
        setCategoryDesigns(readCategoryDesigns(results[8].value));
        setCategoryDesignsReady(true);
      } catch {
        // The looks stay off for this visit, and the saved value stays as it is. The Designer says so.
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
    if (!loaded || !productDesignStorageReady.current) return;
    try {
      const value = serializeProductDesigns(designerDrafts, items);
      persist(STORE_KEYS.productDesigns, value).then((result) => {
        setProductDesignWarning(
          result?.ok ? "" : "Product designs could not be saved. Keep the app open and retry saving."
        );
      });
    } catch {
      setProductDesignWarning("Product designs could not be serialized. Previous saved designs are unchanged.");
    }
  }, [designerDrafts, items, loaded, persist, saveNonce]);

  useEffect(() => {
    if (!loaded || !categoryDesignsReady) return;
    persist(STORE_KEYS.categoryDesigns, categoryDesigns);
  }, [categoryDesigns, categoryDesignsReady, loaded, persist, saveNonce]);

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

  // Global Keyboard Shortcuts: "/" or Ctrl+/ (Cmd+/ on a Mac) opens Quick Search & Barcode Scanner, the key the Quick
  // Scan hint shows. Outside text fields a bare "/" types nothing, so it opens the search too. It ignores Alt
  // combinations, stays off while any dialog is open so it never stacks on one, and never steals the key from a
  // text field.
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        if (isSettingsOpen || isSearchOpen || (!isCommandOpen && isDialogOpen(document))) return;
        e.preventDefault();
        setIsCommandOpen((prev) => !prev);
        return;
      }
      if (e.key !== "/" || e.altKey) return;
      if (isSettingsOpen || isSearchOpen || isCommandOpen || isDialogOpen(document)) return;
      if (isEditableTarget(e.target) || isEditableTarget(document.activeElement)) return;
      e.preventDefault();
      setIsSearchOpen(true);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSettingsOpen, isSearchOpen, isCommandOpen]);

  // ST-20: Alt+1 to Alt+4 switch pages, Ctrl+, opens App Settings. Ignored while any dialog is open, including ones a
  // page owns (the item editor), so a shortcut never discards what is being typed there.
  useEffect(() => {
    const handleNavShortcut = (e) => {
      if (isSettingsOpen || isSearchOpen || isDialogOpen(document)) return;
      // Page shortcuts never steal keys from a text field (Option+digit types a character on a Mac).
      const target = isEditableTarget(e.target) ? null : pageForShortcut(e);
      if (target) {
        e.preventDefault();
        setPage(target);
        return;
      }
      if (isSettingsShortcut(e)) {
        e.preventDefault();
        setSettingsMounted(true);
        setIsSettingsOpen(true);
      }
    };
    window.addEventListener("keydown", handleNavShortcut);
    return () => window.removeEventListener("keydown", handleNavShortcut);
  }, [isSettingsOpen, isSearchOpen, isCommandOpen]);

  // ST-20: a deep link opens the Print Queue page on one of its tabs (Job history or Verify, see PRINT_SECTIONS). The
  // sequence number makes a repeat request open it again. The request is cleared when another page is shown, so a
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

  // The design a product prints in when it is queued outside the Designer. A category with no look has none.
  const designFor = useCallback(
    (item) => libraryDesign(item, { categoryDesigns, drafts: designerDrafts }),
    [categoryDesigns, designerDrafts]
  );

  // Add Item to Queue Handler
  const handleAddToQueue = useCallback(
    (item, templateId, qty = 1, sequenceConfig = null, options = null, { wholeSet = false } = {}) => {
      if (isCustomTemplateId(templateId)) {
        showToast("Custom sizes are preview-only until print geometry is verified.", "error");
        return false;
      }
      const resolved = resolveTemplateId(templateId);
      const seq = sequenceConfig || { enabled: false };
      const count = Math.max(1, parseInt(qty, 10) || 1);
      let line;
      let added;
      try {
        // Fill in the item's look, or the defaults, first, so a second add of the same item matches the entry the first
        // one made.
        const opts =
          options ||
          libraryOptions({ item, templateId: resolved, design: designFor(item), settings, numbered: seq.enabled });
        line = { item, templateId: resolved, count, sequenceConfig: seq, options: opts, wholeSet };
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
    [queue, settings, designFor, showToast]
  );

  // Several manual labels pasted from a spreadsheet (ST-C03). The batch joins the queue whole or not at all, and the
  // Library is not touched. Returns true when queued; a refusal is shown as an error toast and returns false.
  const handleAddManualBatch = useCallback(
    (batch, templateId, options = null) => {
      try {
        const result = queueManualBatch(queue, batch, {
          templateId: resolveTemplateId(templateId),
          options: options || defaultQueueOptions(settings),
        });
        setQueue(result.queue);
        showToast(
          result.added
            ? `Added ${result.added} manual label(s) from ${batch.lines.length} pasted row(s) to print queue`
            : "These pasted labels are already in the print queue."
        );
        return true;
      } catch (error) {
        showToast(error.message, "error");
        return false;
      }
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

  // Returns true when the reviewed smart sizes were queued. A refusal is shown as an error toast and returns false.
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

  // Adds the Library batch to the queue. Returns { added } on success and false on error. quiet leaves the success
  // message to the caller.
  const handleLibraryBatch = useCallback(
    (requests, { quiet = false } = {}) => {
      try {
        const result = appendLibraryLooks(queue, requests, { settings, items, designFor });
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
    [queue, settings, items, designFor, showToast]
  );

  const handleQueueDesignerDrafts = (selected, drafts) => {
    try {
      const result = appendDesignerDrafts(queue, selected, drafts, items);
      setQueue(result.queue);
      showToast(result.added ? `Added ${result.added} designed stickers` : "Selected designs are already queued.");
      return true;
    } catch (error) {
      showToast(error.message, "error");
      return false;
    }
  };

  // ST-09: the stock loaded for each paper. Print Now checks its labels against that stock, as the Print page does.
  const { store: mediaStore } = useMediaStore();
  // The job history: Print Now records its job here, as the Print page does.
  const { recordAll: recordHistory } = useJobHistory();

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
      // Print Now follows the orientation chosen on the Print page; a roll is never turned.
      const orientation = paperSize === "Roll" ? "portrait" : savedSheetOrientation();
      // The one line Print Now sends. Its history is recorded from this queue, as the Print page records its own.
      const directQueue = [
        {
          item,
          templateId,
          qty: count,
          sequenceConfig: seq,
          options,
          copies: !seq.enabled && count > 1,
        },
      ];
      const plan = planJob(directQueue, {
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
        orientation,
        reservedWindow,
        plan,
        queue: directQueue,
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
            printEndDrafts(context.ctx.plan.jobId, recorded.result.revisionId, recorded.result.keys, outcome)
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
    setDesignerSection("products");
    setDesignerItem(batch[0]);
    if (template) setDesignerTemplate(template);
    setPage("designer");
  };

  const handleOpenDesigner = (item, template) => {
    setDesignerBatch(item ? [item] : []);
    setDesignerSection("products");
    setDesignerItem(item);
    if (template) setDesignerTemplate(template);
    setPage("designer");
  };

  const handleAppendDesignerBatch = (batch, template) => {
    if (!batch.length) return;
    setDesignerBatch((previous) => appendDesignerBatch(previous, batch));
    setDesignerSection("products");
    setDesignerItem(batch[0]);
    if (template) setDesignerTemplate(template);
    setPage("designer");
  };
  const handleChooseDesignerItem = (item) => {
    // Browsing the full library must not turn a single-product design into a growing batch.
    setDesignerBatch((previous) => (previous.length > 1 ? appendDesignerBatch(previous, [item]) : [item]));
    setDesignerItem(item);
  };
  const handleOpenManualDesigner = (section) => {
    setDesignerSection(section === "location" ? "location" : "other");
    setPage("designer");
  };
  // Resolve selected records from the current Library, not stale snapshots after an edit/deletion.
  // Kept between renders while neither changes, because the Designer's batch check is worked out from them.
  const designerItemsByKey = useMemo(() => new Map(items.map((item) => [batchKey(item), item])), [items]);
  const liveDesignerBatch = useMemo(
    () => designerBatch.map((item) => designerItemsByKey.get(batchKey(item))).filter(Boolean),
    [designerBatch, designerItemsByKey]
  );
  const liveDesignerItem =
    (designerItem && designerItemsByKey.get(batchKey(designerItem))) || liveDesignerBatch[0] || null;
  // The item the Designer previews: the chosen one, else the first in the Library (DesignerView falls back the same way).
  const designerPreviewItem = liveDesignerItem || items[0] || null;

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
    designerItemName: designerPreviewItem?.name || "",
  });

  const [settingsInitialTab, setSettingsInitialTab] = useState("brand");
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);

  const updater = useDesktopUpdater(
    buildUpdateSafetyContext({
      printActive: Boolean(directPrintJob) || printBusy,
      backupBusy: backupBusyCount > 0,
      savesPending,
      saveStatus: saveState.status,
    })
  );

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

  const openSettingsTab = (tab = "brand") => {
    setSettingsInitialTab(tab);
    setSettingsMounted(true);
    setIsSettingsOpen(true);
  };

  const updateBanner =
    !updateBannerDismissed &&
    updater.isDesktop &&
    (updater.state.status === "available" || updater.state.status === "downloaded") ? (
      <InlineAlert
        tone={updater.state.status === "downloaded" ? "info" : "warn"}
        title={
          updater.state.status === "downloaded"
            ? `Sticker Studio ${updater.state.availableVersion} is ready to install`
            : `Sticker Studio ${updater.state.availableVersion} is available`
        }
        onDismiss={() => setUpdateBannerDismissed(true)}
        actions={
          <Button size="sm" variant="secondary" onClick={() => openSettingsTab("updates")}>
            Review update
          </Button>
        }
      >
        {updater.state.status === "downloaded"
          ? "A verified data backup will be saved before restarting."
          : "Open Software Update to review release notes and download."}
      </InlineAlert>
    ) : null;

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
    ) : (
      updateBanner
    );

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
        onOpenSettings={() => openSettingsTab("brand")}
        onGoHome={() => setPage("library")}
        onNavigate={setPage}
        navCollapsed={navCollapsed}
        onToggleNavCollapsed={isCompact ? undefined : toggleNavCollapsed}
        saveState={loaded ? saveState : { status: "idle" }}
        banner={saveBanner}
        mainRef={mainRef}
        extras={
          <>
            {/* ST-42 Global Command Palette (Ctrl/Cmd+K) */}
            <CommandPalette
              open={isCommandOpen}
              onClose={() => setIsCommandOpen(false)}
              items={items}
              theme={theme}
              onNavigate={(p) => {
                setDesignerIntent(null);
                setPage(p);
              }}
              onOpenFreeDesign={() => {
                setDesignerIntent({ mode: "free", tab: "canvas", seq: Date.now() });
                setPage("designer");
              }}
              onOpenMyDesigns={() => {
                setDesignerIntent({ mode: "free", tab: "designs", seq: Date.now() });
                setPage("designer");
              }}
              onOpenSettings={() => {
                setSettingsMounted(true);
                setIsSettingsOpen(true);
              }}
              onOpenQuickScan={() => setIsSearchOpen(true)}
              onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              onSelectEquipment={(item) => {
                setDesignerIntent({ mode: "products", seq: Date.now() });
                if (item) {
                  handleOpenDesigner(item);
                } else {
                  setPage("designer");
                }
              }}
            />
            {/* Quick Search & Barcode Scan Modal */}
            <QuickSearchModal
              isOpen={isSearchOpen}
              onClose={() => setIsSearchOpen(false)}
              items={items}
              onAddToQueue={handleAddToQueue}
              onOpenInDesigner={handleOpenDesigner}
              onOpenImport={() => setPage("import")}
              settings={settings}
              isPhone={isPhone}
              designFor={designFor}
            />

            {/* App & Brand Settings Modal */}
            {settingsMounted && (
              <ErrorBoundary>
                <Suspense fallback={null}>
                  <SettingsModal
                    isOpen={isSettingsOpen}
                    onClose={() => setIsSettingsOpen(false)}
                    showToast={showToast}
                    isPhone={isPhone}
                    settings={settings}
                    onSaveSettings={setSettings}
                    allItems={items}
                    allQueue={queue}
                    updater={updater}
                    initialTab={settingsInitialTab}
                    onBackupBusyChange={reportBackupBusy}
                    onRestoreBackup={(backup, mode = "replace") => {
                      // Restore design state together with inventory. The existing persistence effect saves the result.
                      const mergedData =
                        mode === "merge"
                          ? mergeBackupData({
                              currentItems: items,
                              currentQueue: queue,
                              currentSettings: settings,
                              backupData: backup,
                            })
                          : null;
                      const nextItems = mergedData?.items ?? (Array.isArray(backup.items) ? backup.items : items);
                      if (productDesignStorageReady.current) {
                        try {
                          const local = serializeProductDesigns(designerDrafts, items);
                          const next =
                            backup.productDesigns == null
                              ? local
                              : mode === "merge"
                                ? mergeProductDesignStores(local, backup.productDesigns)
                                : backup.productDesigns;
                          setDesignerDrafts(readProductDesigns(next, nextItems));
                        } catch {
                          setProductDesignWarning("Saved product designs could not be restored safely.");
                        }
                      } else if (backup.productDesigns != null) {
                        setProductDesignWarning(
                          "Saved designs were not restored because local design storage could not be read."
                        );
                      }
                      // A backup made before category looks existed has none, and leaves this computer's alone.
                      if (backup.categoryDesigns != null) {
                        try {
                          if (!categoryDesignsReady) throw Error("Saved category looks could not be read.");
                          setCategoryDesigns(
                            mode === "merge"
                              ? mergeCategoryDesigns(categoryDesigns, backup.categoryDesigns)
                              : readCategoryDesigns(backup.categoryDesigns)
                          );
                        } catch {
                          showToast(
                            "Category looks were not restored; the ones on this computer are unchanged.",
                            "error"
                          );
                        }
                      }
                      // Stock profiles and printer/cutter calibration (ST-09). Backups from before them restore as before.
                      reportBackupBusy(true);
                      applyProfileBackup(backup, mode)
                        .then(({ written, skipped }) => {
                          if (written.length) {
                            announceMediaChange();
                            announceCalibrationChange();
                          }
                          // The job history is merged, never replaced: a restore adds the events the backup has.
                          if (written.includes("job history")) announceJobHistoryChange();
                          if (written.includes("placement guides")) window.dispatchEvent(new Event(PLACEMENT_CHANGED));
                          if (skipped.includes("manual labels"))
                            showToast("Saved manual labels were not restored; local labels are unchanged.", "error");
                          if (skipped.includes("placement guides"))
                            showToast("Placement guides were not restored; local guides are unchanged.", "error");
                          if (skipped.includes("job history")) {
                            showToast(
                              "The backup's job history was not restored. The job history on this computer is unchanged.",
                              "error"
                            );
                          }
                        })
                        .catch(() =>
                          showToast("The backup's stock profiles or calibration could not be saved.", "error")
                        )
                        .finally(() => reportBackupBusy(false));
                      if (mode === "merge") {
                        const merged = mergedData;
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
                </Suspense>
              </ErrorBoundary>
            )}

            {/* Toast Notification. The live region is always mounted so screen readers announce each new message. */}
            <div className="app-toast-region" role="status" aria-live="polite" aria-atomic="false">
              {[toasts.error, toasts.success].filter(Boolean).map((toast) => {
                const isError = toast.type === "error";
                return (
                  <div
                    key={toast.id}
                    className={`app-toast ${isError ? "app-toast-error" : "app-toast-success"}`}
                    // A success hides itself; focus on it holds that timer until focus leaves.
                    onFocus={isError ? undefined : () => holdToast(true)}
                    onBlur={
                      isError
                        ? undefined
                        : (e) => {
                            if (!e.currentTarget.contains(e.relatedTarget)) holdToast(false);
                          }
                    }
                  >
                    <Icon
                      as={isError ? CONCEPT_ICONS.error : CONCEPT_ICONS.success}
                      size="md"
                      className="app-toast-icon"
                      aria-hidden="true"
                    />
                    <span className="app-toast-text">{toast.message}</span>
                    {toast.action && (
                      <button
                        type="button"
                        className="app-toast-action"
                        onClick={() => {
                          toast.action.onAction?.();
                          dismissToast(toast.type);
                        }}
                      >
                        {toast.action.label}
                      </button>
                    )}
                    <button
                      type="button"
                      className="app-toast-close"
                      aria-label="Dismiss notification"
                      title="Dismiss notification"
                      onClick={() => dismissToast(toast.type)}
                    >
                      <Icon as={CONCEPT_ICONS.close} size="sm" />
                    </button>
                  </div>
                );
              })}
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
                            qrConfig={entry.options?.qrConfig || null}
                            editableArtwork={entry.options?.editableArtwork || null}
                          />
                        </div>
                      ))}
                </div>
              </div>
            )}
          </>
        }
      >
        <ErrorBoundary key={page}>
          {page === "library" && (
            <LibraryView
              items={items}
              onOpenPrintQueue={() => setPage("print")}
              setItems={setItems}
              onOpenDesigner={handleOpenDesigner}
              onOpenDesignerBatch={handleOpenDesignerBatch}
              onAppendDesignerBatch={handleAppendDesignerBatch}
              onOpenManualDesigner={handleOpenManualDesigner}
              onAddToQueue={handleAddToQueue}
              onAddLibraryBatch={handleLibraryBatch}
              showToast={showToast}
              isMobile={isMobile}
              isPhone={isPhone}
              settings={settings}
              loaded={loaded}
              queuedKeys={queuedKeys}
              queue={queue}
              onSaveSettings={setSettings}
              onOpenImport={() => setPage("import")}
              designFor={designFor}
            />
          )}

          {page === "designer" && (
            <DesignerView
              items={items}
              selectedItem={liveDesignerItem}
              batch={liveDesignerBatch}
              initialSection={designerSection}
              onSectionChange={setDesignerSection}
              productDrafts={designerDrafts}
              productDesignWarning={productDesignWarning}
              onSaveProductDrafts={setDesignerDrafts}
              categoryDesigns={categoryDesigns}
              onSaveCategoryDesigns={categoryDesignsReady ? setCategoryDesigns : null}
              onClearCategoryDesigns={() => {
                setCategoryDesigns(EMPTY_CATEGORY_DESIGNS);
                setCategoryDesignsReady(true);
              }}
              onQueueProductDrafts={handleQueueDesignerDrafts}
              queue={queue}
              onOpenLibrary={() => setPage("library")}
              setSelectedItem={handleChooseDesignerItem}
              designerIntent={designerIntent}
              templateId={designerTemplate}
              setTemplateId={setDesignerTemplate}
              onAddToQueue={handleAddToQueue}
              onAddSizesToQueue={handleAddSizesToQueue}
              onAddSmartToQueue={handleSmartQueue}
              onAddManualBatch={handleAddManualBatch}
              onQueueFreeEntries={(entries) => {
                if (!Array.isArray(entries) || entries.length === 0) return;
                setQueue((prev) => [...prev, ...entries]);
              }}
              onShowToast={showToast}
              onDirectPrintItem={handleDirectPrintItem}
              onUpdateProductUrl={(targetItem, url) => {
                if (!targetItem?.id) return;
                // qr_url is the field the sticker QR reads; product_url/public_url stay in step for older saves.
                const saved = { qr_url: url, product_url: url, public_url: url };
                setItems((prev) => prev.map((it) => (it.id === targetItem.id ? { ...it, ...saved } : it)));
                if (designerItem?.id === targetItem.id) {
                  setDesignerItem((prev) => (prev ? { ...prev, ...saved } : prev));
                }
                showToast(url ? "Saved product URL updated." : "Saved product URL cleared.");
              }}
              showToast={showToast}
              isMobile={isMobile}
              isPhone={isPhone}
              settings={settings}
              onOpenImport={() => setPage("import")}
            />
          )}

          <Suspense fallback={<div style={{ padding: 24 }}>Loading…</div>}>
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
                dialogOpen={isSettingsOpen || isSearchOpen}
                onBusyChange={setPrintBusy}
                onOpenLibrary={() => setPage("library")}
              />
            )}

            {page === "production" && (
              <ProductionWorkspace
                items={items}
                onOpenPrint={() => openPrintSection(PRINT_SECTIONS.JOB_HISTORY)}
                rollDpi={loadedRollDpi(mediaStore)}
                onQueueArtwork={handleAddToQueue}
                settings={settings}
              />
            )}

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
                designFor={designFor}
              />
            )}
          </Suspense>
        </ErrorBoundary>
      </AppShell>
    </>
  );
}

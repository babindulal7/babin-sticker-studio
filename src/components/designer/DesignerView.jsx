import { createPortal } from "react-dom";
import React, { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  ListChecks,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Printer,
  Search,
  Star,
  X,
} from "lucide-react";
import {
  TEMPLATES,
  SIZE_GROUPS,
  MORE_TEMPLATE_IDS,
  STICKER_COLOURS,
  blackOnThermal,
  isRoundTemplate,
  labelCountFor,
  makeSequencedSku,
  parseSkuSeed,
  parseContents,
  resolveCodeType,
  suggestTemplate,
} from "../../config/tokens.js";
import { Button } from "../common/Button.jsx";
import { CategoryTypeBadge } from "../common/Icons.jsx";
import { EmptyState } from "../common/EmptyState.jsx";
import { InlineAlert } from "../common/InlineAlert.jsx";
import { QuantityStepper } from "../common/QuantityStepper.jsx";
import { Select } from "../common/Input.jsx";
import { SegmentedControl } from "../common/SegmentedControl.jsx";
import { StatusChip } from "../common/StatusChip.jsx";
import { StickerRender, logoPositionKind, logoPositionNote } from "../sticker/StickerRender.jsx";
import { reservePrintWindow } from "../../utils/printUtils.js";
import { labelCodeType } from "../../utils/codeGeometry.js";
import { batchKey } from "../../utils/designerBatch.js";
import { sharedDesign } from "../../utils/designerDrafts.js";
import { batchRows, lookOf, wearLook } from "../../utils/batchReview.js";
import { categoryDraft } from "../../utils/categoryDesigns.js";
import { designProblems, qrDesignCheck } from "../../utils/qrCheck.js";
import { isDialogOpen, isEditableTarget } from "../../utils/navigation.js";
import { designSignature, storableDesign, withProductDesign } from "../../utils/productDesignStore.js";
import { usePreviewNavigation } from "../../hooks/usePreviewNavigation.js";
import { useDesignHistory } from "../../hooks/useDesignHistory.js";
import { smartSizePlan, smartReviewKey, smartSizeChoices } from "../../utils/smartSizes.js";
import { isOsUnit } from "../../utils/osUnitImport.js";
import { neighbourRecord, recordPosition } from "../../utils/recordStepping.js";
import { isSerialized, serializedCopiesError } from "../../utils/serialUnits.js";
import { PREVIEW_SAMPLES, previewSampleItem } from "../../utils/previewSamples.js";
import { manualLabelItem, manualLabelProblems, MANUAL_LIMITS } from "../../utils/manualLabels.js";
import { SavedManualLabels } from "./SavedManualLabels.jsx";
import { ManualBatchPaste } from "./ManualBatchPaste.jsx";
import { MANUAL_STICKER_GROUPS, manualStickerPreset } from "../../utils/manualStickerPresets.js";
import { cutShortReport, markShortenedText, onLabelSettled } from "../../utils/textFit.js";
import { clampZoom, previewShortcut } from "../../utils/previewNavigation.js";
import { DEFAULT_QR_DESIGN_CONFIG, normalizeQrDesignConfig } from "../../utils/qrIdentity.js";
import { DEFAULT_LAYOUT_DRAFT } from "../../utils/layoutDraft.js";
import { artworkItemSupported, artworkTemplateSupported, snapshotArtwork } from "../../utils/layoutArtwork.js";
import { currentStyleVersion, designMatchesStyle, styleRefOf, usableStyles } from "../../utils/styleTemplates.js";
import { StyleLibraryPanel } from "./StyleLibraryPanel.jsx";

const FreeDesignerWorkspace = lazy(() =>
  import("./FreeDesignerWorkspace.jsx").then((m) => ({ default: m.FreeDesignerWorkspace }))
);
import { QrSettingsPanel } from "./QrSettingsPanel.jsx";
import { DesignerLayerEditor } from "./DesignerLayerEditor.jsx";
import { DesignerLayerOverlay } from "./DesignerLayerOverlay.jsx";
import { RackShelfBulkPanel } from "./RackShelfBulkPanel.jsx";
import { MarketingStickerPanel } from "./MarketingStickerPanel.jsx";
import { BatchReviewDialog } from "./BatchReviewDialog.jsx";
import { CategoryLook } from "./CategoryLook.jsx";
import { PreviewToolbar } from "./PreviewToolbar.jsx";

// Appearance choices survive a trip to another page (sessionStorage, read in an effect). Quantity and the
// numbering sequence are not stored (DESIGN_PLAN G10).
const PREFS_KEY = "bsa.ui.designer";
// Quick holds what most stickers need; Advanced holds the rest. The choice is kept for the browser session.
const PANEL_KEY = "bsa.ui.designer.panel";
const PANELS = [
  { id: "quick", label: "Quick" },
  { id: "advanced", label: "Advanced" },
];
// A changed design is saved this long after the last change, so a drag does not save on every step.
const AUTOSAVE_MS = 400;
const THEME_IDS = STICKER_COLOURS.map((colour) => colour.id);
const CODE_TYPES = ["qr", "barcode", "none"];
const LOGO_PLACEMENTS = ["left", "header", "hidden"];
const FONT_SCALES = ["compact", "standard", "large"];
const ZOOM_MIN = 0.6;
// Auto-fit never goes above 250% (FIT_MAX_ZOOM). Manual zoom (keys, buttons, Ctrl+wheel) can go up to 300%
// (ZOOM_MANUAL_MAX), so + still changes the readout when the preview is fitted at 250%.
const FIT_MAX_ZOOM = 2.5;
const ZOOM_MANUAL_MAX = 3;
const ZOOM_STEP = 0.1;
const ZOOM_BUTTON_STEP = 0.2;
const MM_TO_PX = 3.78;
const PHONE_SCALE = 0.55;
const STAGE_GAP_PX = 24;
const CAPTION_PX = 28;
const MAX_QTY = 9999;
const MIXED_MAX_QTY = 500;
const MINI_LONG_EDGE_PX = 28;

const COLOUR_WORDS = { light: "white", dark: "black", warning: "yellow" };
const COLOUR_NAMES = { light: "White", dark: "Black", warning: "Yellow" };
const CODE_WORDS = { qr: "QR code", barcode: "barcode", none: "no code" };

function roundZoom(value) {
  return Math.round(value * 100) / 100;
}

function readPrefs() {
  try {
    const raw = window.sessionStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const data = JSON.parse(raw);
    const prefs = {};
    if (THEME_IDS.includes(data.theme)) prefs.theme = data.theme;
    if (CODE_TYPES.includes(data.codeType)) prefs.codeType = data.codeType;
    if (LOGO_PLACEMENTS.includes(data.logoPlacement)) prefs.logoPlacement = data.logoPlacement;
    if (FONT_SCALES.includes(data.fontScale)) prefs.fontScale = data.fontScale;
    if (typeof data.zoom === "number" && data.zoom >= ZOOM_MIN && data.zoom <= ZOOM_MANUAL_MAX) prefs.zoom = data.zoom;
    // Auto-fit is stored too: a zoom chosen by hand stays until Auto-fit or Fit preview is used again.
    if (typeof data.autoFit === "boolean") prefs.autoFit = data.autoFit;
    if (data.qrConfig && typeof data.qrConfig === "object") {
      prefs.qrConfig = normalizeQrDesignConfig(data.qrConfig);
    }
    return prefs;
  } catch (_) {
    return {};
  }
}

function readPanel() {
  try {
    return window.sessionStorage.getItem(PANEL_KEY) === "advanced" ? "advanced" : "quick";
  } catch (_) {
    return "quick";
  }
}

function writePrefs(prefs) {
  try {
    window.sessionStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch (_) {
    // Storage can be full or blocked; the choices then last only for this visit.
  }
}

// App handlers answer `true` / `{ ok: false, message }` (and older ones `false`). Returns the failure text, or null.
function failureMessage(result, fallback) {
  if (result === false) return fallback;
  if (result && typeof result === "object" && result.ok === false) return result.message || fallback;
  return null;
}

// Moves a roving selection with the arrow keys (APG radio group): +1 or -1, wrapping; null for other keys.
function stepFor(key, index, count) {
  if (key === "ArrowRight" || key === "ArrowDown") return (index + 1) % count;
  if (key === "ArrowLeft" || key === "ArrowUp") return (index - 1 + count) % count;
  return null;
}

// The size of a size card's mini rectangle: the longest edge is always MINI_LONG_EDGE_PX.
function miniSize(template) {
  const scale = MINI_LONG_EDGE_PX / Math.max(template.w, template.h);
  return {
    width: Math.max(4, Math.round(template.w * scale)),
    height: Math.max(4, Math.round(template.h * scale)),
  };
}

function sequenceFor(sku) {
  const seed = parseSkuSeed(sku);
  return {
    enabled: false,
    prefix: seed?.prefix ?? (sku ? `${sku}-` : "SKU-"),
    start: seed?.start ?? 1,
    pad: seed?.pad ?? 2,
  };
}

export function DesignerView({
  items = [],
  selectedItem,
  batch = [],
  initialSection = "products",
  productDrafts = null,
  productDesignWarning = "",
  onSaveProductDrafts,
  onQueueProductDrafts,
  categoryDesigns = null,
  onSaveCategoryDesigns,
  onClearCategoryDesigns,
  queue = [],
  onOpenLibrary,
  setSelectedItem,
  templateId,
  setTemplateId,
  onAddToQueue,
  onAddSizesToQueue,
  onAddSmartToQueue,
  onAddManualBatch,
  onQueueFreeEntries,
  onShowToast,
  designerIntent,
  onDirectPrintItem,
  onOpenImport,
  onUpdateProductUrl,
  onSectionChange,
  isPhone,
  settings,
}) {
  // No demo fallback: an empty Library shows an empty state (DESIGN_PLAN D2 task 4).
  const [freeDesignMode, setFreeDesignMode] = useState(initialSection === "free");
  const [freeInitialTab, setFreeInitialTab] = useState("canvas");
  const [headerSlot, setHeaderSlot] = useState(null);
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return undefined;
    const mq = window.matchMedia ? window.matchMedia("(min-width: 1280px)") : null;
    const sync = () => {
      const slot = document.getElementById("app-header-center");
      setHeaderSlot(slot && (!mq || mq.matches) ? slot : null);
    };
    sync();
    if (!mq) return undefined;
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);

  useEffect(() => {
    if (!designerIntent) return;
    if (designerIntent.mode === "free") {
      setFreeInitialTab(designerIntent.tab || "canvas");
      setFreeDesignMode(true);
    } else if (designerIntent.mode === "products") {
      setFreeDesignMode(false);
    }
  }, [designerIntent]);
  const [manualMode, setManualMode] = useState(initialSection !== "products" && initialSection !== "free");
  const [manualSection, setManualSection] = useState(initialSection === "location" ? "location" : "other");
  // Tell the app which section is open, so leaving the Designer and coming back reopens it (MI-004).
  const openSection = freeDesignMode ? "free" : manualMode ? manualSection : "products";
  useEffect(() => {
    onSectionChange?.(openSection);
  }, [openSection, onSectionChange]);
  const [manualPresetId, setManualPresetId] = useState("");
  const [manualPresetSearch, setManualPresetSearch] = useState("");
  const [manualFields, setManualFields] = useState({ title: "", code: "", badge: "" });
  const [manualHierarchy, setManualHierarchy] = useState({ warehouse: "", rack: "", shelf: "", bin: "" });
  const [manualMarketing, setManualMarketing] = useState({ message: "", website: "", contact: "", campaign: "" });
  const [savedManualList, setSavedManualList] = useState([]);
  const manualItem = useMemo(() => manualLabelItem(manualFields), [manualFields]);
  const currentItem = manualMode ? manualItem : selectedItem || items[0] || null;
  const currentSku = currentItem?.sku;
  // The product on screen, or null in the manual sections, which hold no product design.
  const ownerKey = !manualMode && currentItem ? batchKey(currentItem) : null;
  // The product whose saved design the form holds. It follows the product on screen once the form has been loaded
  // for that product, so the form never shows one product's design while another is on screen.
  const [formKey, setFormKey] = useState(() => ownerKey);
  const selectedProducts = batch.length ? batch : selectedItem ? [selectedItem] : [];
  const [selectionSearch, setSelectionSearch] = useState("");
  const [selectionExpanded, setSelectionExpanded] = useState(false);
  const [localDrafts, setLocalDrafts] = useState(() => new Map());
  const drafts = productDrafts ?? localDrafts;
  const updateDrafts = onSaveProductDrafts ?? setLocalDrafts;
  const selectionQuery = selectionSearch.trim().toLowerCase();
  const visibleSelection = selectedProducts.filter(
    (item) =>
      !selectionQuery ||
      [item.name, item.sku].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(selectionQuery)
      )
  );

  // Appearance preferences. Initial values come from Settings; a stored choice from this session replaces them.
  const [prefs, setPrefs] = useState(() => ({
    theme: settings?.defaultTheme || "light",
    codeType: settings?.defaultCodeType || "qr",
    logoPlacement: settings?.logoPlacement || "left",
    fontScale: settings?.fontScale || "standard",
    zoom: 1.3,
    qrConfig: { ...DEFAULT_QR_DESIGN_CONFIG, mode: settings?.qrMode || DEFAULT_QR_DESIGN_CONFIG.mode },
  }));
  const prefsRef = useRef(prefs);
  const { theme, codeType, logoPlacement, fontScale, zoom, qrConfig } = prefs;

  const [showDielines, setShowDielines] = useState(false);
  const [showCutMarks, setShowCutMarks] = useState(false);
  const [qty, setQty] = useState(1);
  const [multiSize, setMultiSize] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(true);
  const [batchOpen, setBatchOpen] = useState(true);
  const [pickedSizes, setPickedSizes] = useState([]);
  const [smartSize, setSmartSize] = useState(false);
  const [reviewedSmart, setReviewedSmart] = useState("");
  const [moreOpen, setMoreOpen] = useState(() => MORE_TEMPLATE_IDS.includes(templateId));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState("");
  // The preview draws the record, or a sample of it that tests the label's text room. A sample is a copy.
  const [sample, setSample] = useState("record");
  const [shortened, setShortened] = useState([]);
  const [artworkBySize, setArtworkBySize] = useState({});
  const [panel, setPanel] = useState(readPanel);
  const [styleLibrary, setStyleLibrary] = useState(null);
  const [stylesUnreadable, setStylesUnreadable] = useState(false);
  // The look the products of a batch share: it comes from the first one designed, and is kept here while another one is
  // on screen, so looking at a second product does not change the rest.
  const [batchLook, setBatchLook] = useState(null);
  const advancedRef = useRef(null);
  // The check before a batch is queued, and whether every product takes the look on screen for that queueing.
  const [reviewOpen, setReviewOpen] = useState(false);
  const [sameForAll, setSameForAll] = useState(false);
  const [selectedLayer, setSelectedLayer] = useState("logo");

  const normalSizes = multiSize && pickedSizes.length ? pickedSizes : [templateId];

  const [sequenceConfig, setSequenceConfig] = useState(() => sequenceFor(currentSku));
  const prevSkuRef = useRef(currentSku);
  const previewRef = useRef(null);
  const navRef = useRef(null);
  const colourRefs = useRef([]);
  const sizeGroupRef = useRef(null);
  // The "Change equipment" summary: keyboard focus returns here once a choice removes the picker's buttons.
  const equipmentTriggerRef = useRef(null);

  // Opt-in smart sizes: a reviewed, exact breakdown is required before anything is queued.
  const smartRequest = {
    item: currentItem,
    base: templateId,
    quantity: qty,
    numbered: Boolean(sequenceConfig.enabled),
    multiple: multiSize,
    options: { theme, codeType, logoPlacement, fontScale },
  };
  let smartRows = [];
  let smartError = "";
  if (smartSize) {
    try {
      smartRows = smartSizePlan(smartRequest);
    } catch (error) {
      smartError = error.message;
    }
  }
  const reviewKey = smartRows.length ? smartReviewKey(smartRequest, smartRows) : "";
  const smartReviewed = Boolean(reviewKey) && reviewedSmart === reviewKey;
  useEffect(() => setReviewedSmart(""), [reviewKey]);
  const smartUnavailable =
    manualMode ||
    multiSize ||
    Boolean(sequenceConfig.enabled) ||
    isOsUnit(currentItem) ||
    isSerialized(currentItem) ||
    smartSizeChoices(templateId).length < 2;
  const selectedSizes = smartSize && smartRows.length ? smartRows.map((row) => row.templateId) : normalSizes;
  // Size cards show the chosen base size while smart sizes are on; the breakdown lists the rest.
  const chipSizes = smartSize ? [templateId] : selectedSizes;
  const mixed = selectedSizes.length > 1;
  const previewFactor = MM_TO_PX * (isPhone ? PHONE_SCALE : 1);
  const previewTemplates = selectedSizes.map((id) => TEMPLATES[id] || TEMPLATES.t3);
  const sizesKey = selectedSizes.join(",");
  const previewItem = useMemo(
    () => (manualMode ? currentItem : previewSampleItem(sample, currentItem, items)),
    [manualMode, sample, currentItem, items]
  );

  // The preview is fitted to the window until a zoom is chosen by hand. The hook owns Auto-fit, pan and the
  // preview keys; the zoom value itself lives in prefs so it can be kept between visits.
  // The setter is stable. The hook's Auto-fit effect re-runs whenever its callbacks change, and a changing setter would
  // re-fit the preview on every render, so a keyboard or button zoom could be overwritten by the fitted value.
  const setPreviewZoom = useCallback((value) => {
    const current = prefsRef.current.zoom;
    const next = roundZoom(typeof value === "function" ? value(current) : value);
    if (next === current) return;
    const nextPrefs = { ...prefsRef.current, zoom: next };
    prefsRef.current = nextPrefs;
    setPrefs(nextPrefs);
  }, []);
  const navigation = usePreviewNavigation({
    viewport: previewRef,
    zoom,
    setZoom: setPreviewZoom,
    maxZoom: FIT_MAX_ZOOM,
    baseWidth:
      previewTemplates.reduce((sum, t) => sum + t.w, 0) * previewFactor +
      STAGE_GAP_PX * Math.max(0, previewTemplates.length - 1),
    baseHeight: Math.max(...previewTemplates.map((t) => t.h)) * previewFactor,
    extraHeight: CAPTION_PX,
  });
  useEffect(() => {
    navRef.current = navigation;
  });

  // Manual zoom from the buttons and the keys. It leaves Auto-fit and may go one step past the fitted ceiling.
  const zoomBy = (delta) => {
    navigation.setAutoFit(false);
    setPreviewZoom((z) => clampZoom(z + delta, ZOOM_MANUAL_MAX));
  };
  // The hook's keys clamp at the fit ceiling, so + and - are taken here; F, 0 and PageUp/PageDown stay with the hook.
  const onPreviewKeyDown = (e) => {
    const action = previewShortcut(e);
    if (action === "in" || action === "out") {
      e.preventDefault();
      zoomBy(action === "in" ? ZOOM_BUTTON_STEP : -ZOOM_BUTTON_STEP);
      return;
    }
    navigation.panProps.onKeyDown(e);
  };
  const previewPanProps = { ...navigation.panProps, onKeyDown: onPreviewKeyDown };

  const mountRestoreRef = useRef({ initialSection, currentItem, drafts, categoryDesigns, setTemplateId });
  // True from the render that holds the choices put back on mount. Autosave waits for it, so the restore itself is
  // never mistaken for a change.
  const [restored, setRestored] = useState(false);
  // Saved choices: a stored zoom is only put back when the user had turned Auto-fit off.
  useEffect(() => {
    const {
      initialSection: mountSection,
      currentItem: mountItem,
      drafts: mountDrafts,
      categoryDesigns: mountLooks,
      setTemplateId: mountSetTemplateId,
    } = mountRestoreRef.current;
    setRestored(true);
    const saved = readPrefs();
    const { autoFit: savedAutoFit, zoom: savedZoom, ...choices } = saved;
    const initialDraft =
      mountSection === "products" && mountItem
        ? (mountDrafts.get(batchKey(mountItem)) ?? categoryDraft(mountLooks, mountItem))
        : null;
    if (initialDraft) {
      Object.assign(choices, initialDraft.options, {
        qrConfig: initialDraft.options.qrConfig || { ...DEFAULT_QR_DESIGN_CONFIG, customUrl: "" },
      });
      if (initialDraft.options?.editableArtworkBySize) {
        setArtworkBySize(initialDraft.options.editableArtworkBySize);
      } else if (initialDraft.options?.editableArtwork && initialDraft.sizes?.[0]) {
        setArtworkBySize({ [initialDraft.sizes[0]]: initialDraft.options.editableArtwork });
      }
      setQty(initialDraft.quantity);
      setMultiSize(initialDraft.sizes.length > 1);
      setPickedSizes(initialDraft.sizes);
      mountSetTemplateId(initialDraft.sizes[0]);
    }
    if (!Object.keys(saved).length && !initialDraft) return;
    const next = { ...prefsRef.current, ...choices };
    if (savedAutoFit === false && savedZoom !== undefined) {
      next.zoom = savedZoom;
      navRef.current.setAutoFit(false);
    }
    prefsRef.current = next;
    setPrefs(next);
  }, []);

  // Ctrl plus wheel zooms the preview by hand. A native listener is needed to call preventDefault on the wheel.
  useEffect(() => {
    const el = previewRef.current;
    if (!el) return undefined;
    function onWheel(e) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      navRef.current.setAutoFit(false);
      setPreviewZoom((z) => clampZoom(z + (e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP), ZOOM_MANUAL_MAX));
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [setPreviewZoom]);

  // Stored with the appearance choices, so a page change brings back the same zoom mode.
  useEffect(() => {
    writePrefs({ ...prefsRef.current, autoFit: navigation.autoFit });
  }, [navigation.autoFit, zoom]);

  // Text cut short on the drawn label is marked on the label and named under the preview, after each redraw.
  useEffect(() => {
    // Measured again once the sticker font and the labels' images have loaded, since either can change the layout.
    const measure = () => {
      const found = markShortenedText(previewRef.current);
      setShortened((old) =>
        old.length === found.length && old.every((v, i) => v.full === found[i].full && v.printed === found[i].printed)
          ? old
          : found
      );
    };
    measure();
    return onLabelSettled(previewRef.current, measure);
  }, [
    previewItem,
    sizesKey,
    zoom,
    theme,
    codeType,
    logoPlacement,
    fontScale,
    settings,
    showDielines,
    showCutMarks,
    isPhone,
  ]);

  // A new item starts with numbering off and the sequence the SKU implies.
  useEffect(() => {
    if (prevSkuRef.current !== currentSku) {
      prevSkuRef.current = currentSku;
      setSequenceConfig(sequenceFor(currentSku));
    }
  }, [currentSku]);

  function savePrefs(patch) {
    const next = { ...prefsRef.current, ...patch };
    prefsRef.current = next;
    setPrefs(next);
    writePrefs({ ...next, autoFit: navRef.current?.autoFit !== false });
  }

  const setTheme = (value) => savePrefs({ theme: value });
  const setCodeType = (value) => savePrefs({ codeType: value });
  const setLogoPlacement = (value) => savePrefs({ logoPlacement: value });
  const setFontScale = (value) => savePrefs({ fontScale: value });
  const setQrConfig = (value) => savePrefs({ qrConfig: normalizeQrDesignConfig(value) });

  function onColourKeyDown(e, index) {
    const next = stepFor(e.key, index, STICKER_COLOURS.length);
    if (next === null) return;
    e.preventDefault();
    setTheme(STICKER_COLOURS[next].id);
    colourRefs.current[next]?.focus();
  }

  // Size cards in single-choice mode are buttons (as on main, so each is found by its name). Only the chosen card is a
  // tab stop, and the arrow keys move to the next card and choose it. Keys pressed anywhere else in the group (the
  // "More sizes" summary, its select) keep their native behaviour.
  function onSizeKeyDown(e) {
    const radios = Array.from(sizeGroupRef.current?.querySelectorAll("[data-size-id]") || []).filter((el) => {
      const details = el.closest("details");
      return !details || details.open;
    });
    const index = radios.indexOf(e.target);
    if (index < 0) return;
    const next = stepFor(e.key, index, radios.length);
    if (next === null) return;
    e.preventDefault();
    const target = radios[next];
    target.focus();
    chooseSize(target.dataset.sizeId);
  }

  const filteredItems = items.filter((i) => {
    const q = search.trim().toLowerCase();
    return !q || (i.name && i.name.toLowerCase().includes(q)) || (i.sku && i.sku.toLowerCase().includes(q));
  });

  // Previous and Next step through the equipment list in the order it is shown.
  const recordItems = selectedProducts.length > 1 ? selectedProducts : filteredItems;
  const previousRecord = currentItem ? neighbourRecord(recordItems, currentItem, -1) : null;
  const nextRecord = currentItem ? neighbourRecord(recordItems, currentItem, 1) : null;
  const recordLabel = currentItem ? recordPosition(recordItems, currentItem) : "";

  const suggestedId = currentItem ? suggestTemplate(currentItem.category, currentItem.name) : null;
  // In single-choice mode the chosen size is the one tab stop, so a chosen "More sizes" card keeps its group open.
  const choiceIsInMore = !multiSize && MORE_TEMPLATE_IDS.includes(templateId);

  const chooseSize = (id) => {
    if (!multiSize) {
      setTemplateId(id);
      return;
    }
    const next = selectedSizes.includes(id) ? selectedSizes.filter((t) => t !== id) : [...selectedSizes, id];
    if (!next.length) return;
    setPickedSizes(next);
    setTemplateId(next.includes(id) ? id : next[next.length - 1]);
  };

  const keptLook =
    batchLook && selectedProducts.length > 1 && selectedProducts.some((item) => batchKey(item) === batchLook.key)
      ? batchLook
      : null;

  // Puts an item's design into the form: its own, else its category's look, else the look of the batch, else the
  // defaults. Nothing is written.
  const loadDesignFor = (item, look = keptLook) => {
    const saved =
      drafts.get(batchKey(item)) ?? categoryDraft(categoryDesigns, item) ?? (look ? wearLook(look, item) : null);
    if (saved) {
      savePrefs({
        ...saved.options,
        qrConfig: saved.options.qrConfig || { ...DEFAULT_QR_DESIGN_CONFIG, customUrl: "" },
      });
      if (saved.options?.editableArtworkBySize) {
        setArtworkBySize(saved.options.editableArtworkBySize);
      } else if (saved.options?.editableArtwork && saved.sizes?.[0]) {
        setArtworkBySize({ [saved.sizes[0]]: saved.options.editableArtwork });
      } else {
        setArtworkBySize({});
      }
      setQty(saved.quantity);
      setMultiSize(saved.sizes.length > 1);
      setPickedSizes(saved.sizes);
      setTemplateId(saved.sizes[0]);
    } else {
      // An asset-specific custom URL must never follow the user to a different equipment record.
      setQrConfig({ ...qrConfig, mode: "dual-purpose", customUrl: "" });
      setArtworkBySize({});
      setQty(1);
      setMultiSize(false);
      setPickedSizes([]);
      setTemplateId(suggestTemplate(item.category, item.name));
    }
    setSmartSize(false);
    setReviewedSmart("");
    setSequenceConfig(sequenceFor(item.sku));
  };

  // Chooses an equipment record and starts its numbering sequence from its SKU. The change made to the record being
  // left is written first, for that record.
  const chooseEquipment = (item) => {
    if (!manualMode && currentItem && batchKey(item) === batchKey(currentItem)) return;
    commitPendingDesign();
    // The product that sets the look is being left: its look is kept as it is now.
    const setsLook = ownerKey && selectedProducts.length > 1 && (!keptLook || keptLook.key === ownerKey);
    const look = setsLook ? lookOf(currentItem, { ...design, sizes: normalSizes }) : keptLook;
    setBatchLook(look);
    loadDesignFor(item, look);
    setFormKey(batchKey(item));
    setSelectedItem(item);
  };

  const totalQty = smartSize ? qty : qty * selectedSizes.length;
  // A serialized item is one physical unit: several copies of it are refused unless its labels are numbered as units.
  const serialRefusal = currentItem ? serializedCopiesError(currentItem, qty, Boolean(sequenceConfig.enabled)) : null;
  const mixedBlocked = !smartSize && mixed && (Boolean(sequenceConfig.enabled) || qty > MIXED_MAX_QTY);
  let blockReason = null;
  if (mixedBlocked) blockReason = "Turn off numbering and use at most 500 copies per size.";
  else if (smartSize && !smartError && !smartReviewed) {
    blockReason = "Smart sizes are on. Review the sizes and quantities under Advanced first.";
  } else if (smartSize && smartError) blockReason = `Smart sizes are on, under Advanced. ${smartError}`;
  const manualProblems = manualMode ? manualLabelProblems(manualFields, { qty, sequenceConfig, items }) : [];
  const blocked =
    manualProblems.length > 0 ||
    Boolean(serialRefusal) ||
    (smartSize ? Boolean(smartError) || !smartReviewed || !onAddSmartToQueue : mixedBlocked);
  const activeSizeArtwork = artworkBySize[templateId] || null;
  const customLayoutSupported =
    !manualMode &&
    artworkTemplateSupported(templateId) &&
    artworkItemSupported(currentItem) &&
    codeType === "qr" &&
    !sequenceConfig.enabled;
  const customLayoutEnabled = Boolean(activeSizeArtwork) && customLayoutSupported;
  const activeArtworkElements = activeSizeArtwork || DEFAULT_LAYOUT_DRAFT;

  const setArtworkForSize = (nextElements) => {
    const snap = snapshotArtwork(nextElements);
    setArtworkBySize((prev) => ({ ...prev, [templateId]: snap }));
  };
  const toggleCustomLayout = (enabled) => {
    if (!enabled) {
      setArtworkBySize((prev) => {
        const next = { ...prev };
        delete next[templateId];
        return next;
      });
      return;
    }
    if (!activeSizeArtwork) setArtworkForSize(DEFAULT_LAYOUT_DRAFT);
  };

  // Undo and redo cover the whole design. A new product, or the choices put back on mount, start a new history.
  const history = useDesignHistory({
    scope: `${manualMode ? `manual:${manualSection}` : formKey}|${restored}`,
    snapshot: {
      templateId,
      multiSize,
      pickedSizes: multiSize ? pickedSizes : [],
      qty,
      theme,
      codeType,
      logoPlacement,
      fontScale,
      qrConfig,
      artworkBySize,
    },
    onRestore: (d) => {
      savePrefs({
        theme: d.theme,
        codeType: d.codeType,
        logoPlacement: d.logoPlacement,
        fontScale: d.fontScale,
        qrConfig: d.qrConfig,
      });
      setMultiSize(d.multiSize);
      setPickedSizes(d.pickedSizes);
      setTemplateId(d.templateId);
      setQty(d.qty);
      setArtworkBySize(d.artworkBySize);
    },
  });
  const historyRef = useRef(history);
  useEffect(() => {
    historyRef.current = history;
  });
  // Free Design has its own undo on the same keys. A product undo here re-renders in the middle of the key press, which
  // swaps out Free Design's listener before it runs, so this one stays out while Free Design is open.
  const freeDesignModeRef = useRef(freeDesignMode);
  useEffect(() => {
    freeDesignModeRef.current = freeDesignMode;
  }, [freeDesignMode]);
  // Ctrl+Z undoes, Ctrl+Shift+Z and Ctrl+Y redo (Cmd on a Mac). A text field keeps its own undo, and a dialog keeps its keys.
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      if (freeDesignModeRef.current) return;
      // A dropdown has no text to undo, and it keeps the focus after a choice.
      const typing = isEditableTarget(e.target) && e.target.tagName !== "SELECT";
      if (typing || isDialogOpen(document)) return;
      e.preventDefault();
      if (key === "y" || e.shiftKey) historyRef.current.redo();
      else historyRef.current.undo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const appearance = {
    theme,
    codeType,
    logoPlacement,
    fontScale,
    ...(codeType === "qr" && qrConfig ? { qrConfig } : {}),
    ...(customLayoutEnabled ? { editableArtwork: activeSizeArtwork } : {}),
  };
  // The saved options and the design they make up. Memoised, so the autosave signature below is only rebuilt when the
  // design itself changes, not on every render.
  const draftOptions = useMemo(() => {
    const validArtwork = Object.entries(artworkBySize).filter(([id, els]) => artworkTemplateSupported(id) && els);
    return {
      theme,
      codeType,
      logoPlacement,
      fontScale,
      ...(codeType === "qr" && qrConfig ? { qrConfig } : {}),
      ...(validArtwork.length > 0 ? { editableArtworkBySize: Object.fromEntries(validArtwork) } : {}),
    };
  }, [theme, codeType, logoPlacement, fontScale, qrConfig, artworkBySize]);
  const design = useMemo(
    () => ({ sizes: sizesKey ? sizesKey.split(",") : [], quantity: qty, options: draftOptions }),
    [sizesKey, qty, draftOptions]
  );
  const soloAction = mixed || smartSize;

  // ST-C10: a saved style chosen in the Designer. Its published version marks the queued labels, but only
  // while the sizes and look are still exactly the style's: a change by hand drops the mark.
  const [appliedStyle, setAppliedStyle] = useState(null);
  const styleDesign = { sizes: [...selectedSizes], options: appearance };
  const appliedStyleMatches = Boolean(
    appliedStyle && !smartSize && designMatchesStyle(styleDesign, { design: appliedStyle.design })
  );
  const queueAppearance = appliedStyleMatches ? { ...appearance, styleRef: { ...appliedStyle.ref } } : appearance;
  const applyStyleDesign = (design, ref) => {
    savePrefs({
      ...design.options,
      qrConfig: design.options.qrConfig || { ...DEFAULT_QR_DESIGN_CONFIG, customUrl: "" },
    });
    setSmartSize(false);
    setReviewedSmart("");
    setMultiSize(design.sizes.length > 1);
    setPickedSizes(design.sizes);
    setTemplateId(design.sizes[0]);
    setAppliedStyle(ref ? { ref, design } : null);
  };

  const quickStyles = useMemo(() => (styleLibrary ? usableStyles(styleLibrary) : []), [styleLibrary]);
  const chooseQuickStyle = (id) => {
    const style = quickStyles.find((st) => st.id === id);
    const version = currentStyleVersion(style);
    if (version) applyStyleDesign(version.design, styleRefOf(style, version));
  };

  // The QR panel and the layers are under Advanced, so what they warn about is also said next to the code type.
  const designNotes = useMemo(() => {
    if (!previewItem || !design.sizes.length) return null;
    const withCode = design.sizes.find(
      (id) => codeType === "qr" && resolveCodeType({ templateId: id, requested: "qr", settings }) !== "none"
    );
    return {
      ...designProblems({ item: previewItem, draft: design, settings }),
      link:
        withCode && qrConfig.showQr !== false
          ? qrDesignCheck({ item: previewItem, templateId: withCode, theme, settings, qrConfig }).linkNote
          : null,
    };
  }, [previewItem, design, settings, codeType, theme, qrConfig]);
  const hasNotes = Boolean(
    designNotes &&
    (designNotes.link || designNotes.blocking.length || designNotes.scan.length || designNotes.advice.length)
  );
  // The button that opens the details goes away with its panel, so the focus moves to the panel it opens.
  const openDetails = () => {
    choosePanel("advanced");
    requestAnimationFrame(() => advancedRef.current?.focus());
  };

  // The design as the store keeps it: appearance, sizes and copies. Numbered and smart-size settings are session-only,
  // so they are never part of a stored design.
  const currentDraft = () => ({
    sizes: [...selectedSizes],
    quantity: qty,
    options: draftOptions,
    numbered: false,
    smart: false,
  });

  // Autosave. A design changed here is saved without pressing "Save current design", so it is not lost when the page
  // or the app is closed. A change waits AUTOSAVE_MS for more changes, then it is written for the product it was made
  // on. Opening an item, and the restore on mount, only set the baseline: nothing is written until the design changes.
  // Numbered and smart-size jobs stay session-only: they are never written, and turning them on leaves the saved
  // design as it was. A draft the store would refuse is not saved, so one bad value cannot block every other design.
  const autosaveSignature = useMemo(() => designSignature(design), [design]);
  const autosaveAllowed =
    !sequenceConfig.enabled &&
    !smartSize &&
    Number.isInteger(qty) &&
    qty >= 1 &&
    qty <= 9999 &&
    selectedSizes.length > 0 &&
    new Set(selectedSizes).size === selectedSizes.length &&
    selectedSizes.every((id) => Object.hasOwn(TEMPLATES, id));
  const autosaveBase = useRef({ key: null, signature: "", restored: false });
  // The change waiting for the autosave delay, if any: { key, draft, signature, restored, timer }.
  const pendingDesign = useRef(null);
  const updateDraftsRef = useRef(updateDrafts);
  useLayoutEffect(() => {
    updateDraftsRef.current = updateDrafts;
  });
  // Writes the waiting change for the product it was made on. The product on screen is never the target, so an item
  // switch cannot move a design onto another product. Only the drafts state is updated here, through the same path
  // whether the write is for the delay, a switch, a mode change, or the page going away.
  const commitPendingDesign = useCallback(() => {
    const pending = pendingDesign.current;
    if (!pending) return;
    pendingDesign.current = null;
    clearTimeout(pending.timer);
    autosaveBase.current = { key: pending.key, signature: pending.signature, restored: pending.restored };
    updateDraftsRef.current((drafts) => withProductDesign(drafts, pending.key, pending.draft));
  }, []);
  const cancelPendingDesign = () => {
    const pending = pendingDesign.current;
    if (!pending) return;
    pendingDesign.current = null;
    clearTimeout(pending.timer);
  };
  // Leaving the Designer inside the wait saves at once. The pending change is still set when this runs on unmount.
  useEffect(() => () => commitPendingDesign(), [commitPendingDesign]);
  // Closing the window, or hiding the tab, inside the wait saves at once. flushSync commits the drafts now, and the
  // App's effect that stores them runs before it returns, so the write is started at once. In the desktop app the write goes through an asynchronous file call, so it is best effort if the window closes at once.
  useEffect(() => {
    const flushNow = () => {
      if (pendingDesign.current) flushSync(commitPendingDesign);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") flushNow();
    };
    window.addEventListener("pagehide", flushNow);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flushNow);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [commitPendingDesign]);
  useEffect(() => {
    const base = autosaveBase.current;
    if (ownerKey == null || formKey !== ownerKey) {
      // A manual section, or the form is not loaded for the product on screen yet: a change still waiting is written.
      commitPendingDesign();
      autosaveBase.current = { key: null, signature: "", restored };
      return undefined;
    }
    if (base.key !== ownerKey || base.restored !== restored) {
      commitPendingDesign();
      autosaveBase.current = { key: ownerKey, signature: autosaveSignature, restored };
      return undefined;
    }
    if (!autosaveAllowed) {
      // Numbering or a smart-size job was switched on: a change made before that is still written.
      commitPendingDesign();
      return undefined;
    }
    if (base.signature === autosaveSignature) {
      // Changed and changed back inside the wait: there is nothing to save.
      cancelPendingDesign();
      return undefined;
    }
    const draft = storableDesign({ ...design, numbered: false, smart: false });
    if (!draft) {
      commitPendingDesign();
      return undefined;
    }
    cancelPendingDesign();
    pendingDesign.current = {
      key: ownerKey,
      draft,
      signature: autosaveSignature,
      restored,
      timer: setTimeout(commitPendingDesign, AUTOSAVE_MS),
    };
    return undefined;
    // The signature stands for the design, so the design object itself is not listed. The helpers only use refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerKey, formKey, autosaveSignature, autosaveAllowed, restored]);
  // The form follows the product on screen. A product chosen from outside the Designer (QuickSearch, for one) loads its
  // own saved design here, after the outgoing change is written. A layout effect, so the first paint already shows it.
  useLayoutEffect(() => {
    if (formKey === ownerKey) return;
    commitPendingDesign();
    if (ownerKey) loadDesignFor(currentItem);
    setFormKey(ownerKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerKey, formKey]);
  const applyDesignToSelection = () => {
    if (!currentItem || manualMode || smartSize || sequenceConfig.enabled) return;
    commitPendingDesign();
    const currentKey = batchKey(currentItem);
    const source = currentDraft();
    autosaveBase.current = { key: currentKey, signature: autosaveSignature, restored };
    updateDrafts((previous) => {
      const next = new Map(previous);
      next.set(currentKey, source);
      for (const item of selectedProducts) {
        const key = batchKey(item);
        if (key !== currentKey) next.set(key, sharedDesign(source, next.get(key)));
      }
      return next;
    });
  };
  // Several products: they are checked together, then queued together.
  const isBatch = !manualMode && Boolean(currentItem) && selectedProducts.length > 1 && Boolean(onQueueProductDrafts);
  const batchBlocked = smartSize || Boolean(sequenceConfig.enabled);
  const reportStylesUnreadable = useCallback(() => setStylesUnreadable(true), []);
  const openReview = () => {
    commitPendingDesign();
    setSameForAll(false);
    setReviewOpen(true);
  };
  const reviewRows = useMemo(
    () =>
      reviewOpen && isBatch
        ? batchRows({
            selected: selectedProducts,
            drafts,
            current: { ...design, numbered: false, smart: false },
            currentKey: ownerKey,
            look: keptLook && keptLook.key !== ownerKey ? keptLook : lookOf(currentItem, design),
            categoryDesigns,
            sameForAll,
          })
        : [],
    // The selected products, the product on screen and the kept look are worked out on every render, from the batch, its
    // key and the look listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reviewOpen, isBatch, batch, batchLook, drafts, design, ownerKey, categoryDesigns, sameForAll]
  );
  const addReviewed = (rows) => {
    const added = onQueueProductDrafts(
      rows.map((row) => row.item),
      new Map(rows.map((row) => [row.key, row.draft]))
    );
    if (added !== false) setReviewOpen(false);
  };
  const editReviewedRef = useRef(null);
  useEffect(() => {
    editReviewedRef.current = (item) => {
      setReviewOpen(false);
      chooseEquipment(item);
    };
  });
  const editReviewed = useCallback((item) => editReviewedRef.current(item), []);
  // Save current design writes the design now, unless it is already the saved one (autosave may have written it).
  const saveCurrentDesign = () => {
    if (!ownerKey || !autosaveAllowed) return;
    if (pendingDesign.current) {
      commitPendingDesign();
      return;
    }
    const draft = storableDesign(currentDraft());
    if (!draft) return;
    const key = ownerKey;
    autosaveBase.current = { key, signature: autosaveSignature, restored };
    updateDraftsRef.current((previous) => withProductDesign(previous, key, draft));
  };

  const handleQueueStickers = () => {
    if (!currentItem || blocked) return;
    setNotice(null);
    if (smartSize) {
      if (!blocked && onAddSmartToQueue(smartRequest, reviewedSmart)) setReviewedSmart("");
      return;
    }
    if (mixed) {
      if (blocked || !onAddSizesToQueue) return;
      const mixedAppearance = selectedSizes.every((id) => artworkTemplateSupported(id))
        ? queueAppearance
        : (({ editableArtwork: _ignored, ...rest }) => rest)(queueAppearance);
      const result = onAddSizesToQueue(currentItem, selectedSizes, qty, mixedAppearance, { quiet: true });
      const message = failureMessage(result, "These sticker sizes could not be added to the queue.");
      if (message) setNotice(message);
      return;
    }
    // The App confirms the add (and says when the item was already queued): no second toast here.
    onAddToQueue(currentItem, templateId, qty, sequenceConfig, queueAppearance);
  };

  const handleInstantPrint = () => {
    if (!currentItem || blocked) return;
    if (manualMode) {
      handleQueueStickers();
      return;
    }
    // Smart sizes and mixed sizes always go through the reviewed print queue, never straight to a printer.
    if (smartSize || mixed) {
      handleQueueStickers();
      return;
    }
    if (onDirectPrintItem) {
      setNotice(null);
      // Synchronously reserve print window inside click gesture to prevent browser popup blocking
      const reservedWindow = reservePrintWindow();
      const result = onDirectPrintItem(currentItem, templateId, qty, sequenceConfig, queueAppearance, reservedWindow, {
        quiet: true,
      });
      const message = failureMessage(result, "The stickers could not be sent to the printer.");
      if (message) setNotice(message);
    } else {
      handleQueueStickers();
    }
  };

  const choosePanel = (id) => {
    setPanel(id);
    try {
      window.sessionStorage.setItem(PANEL_KEY, id);
    } catch (_) {
      // The choice then lasts only for this visit.
    }
  };

  const pickItem = (item) => {
    chooseEquipment(item);
    setPickerOpen(false);
    // Focus moves to the trigger before the picker closes, so the focused choice is not removed from the page.
    equipmentTriggerRef.current?.focus();
  };

  const renderSizeCard = (id, label, suggested) => {
    const t = TEMPLATES[id];
    const picked = chipSizes.includes(id);
    const mini = miniSize(t);
    const shared = {
      type: "button",
      className: "ui-choice dsg-size",
      title: `${t.name}: ${t.desc}`,
      "data-size-id": id,
      onClick: () => chooseSize(id),
    };
    const choiceState = multiSize ? {} : { tabIndex: picked ? 0 : -1 };
    return (
      <button key={id} {...shared} aria-pressed={picked} {...choiceState}>
        <span
          className="dsg-size-mini"
          aria-hidden="true"
          style={{ width: mini.width, height: mini.height, borderRadius: isRoundTemplate(t) ? "50%" : undefined }}
        />
        <span className="dsg-size-text">
          <span className="dsg-size-name">{label}</span>
        </span>
        {suggested && (
          <StatusChip tone="blue" icon={Star} className="dsg-size-chip">
            Suggested
          </StatusChip>
        )}
      </button>
    );
  };

  const openManualSection = (section) => {
    commitPendingDesign();
    setManualMode(true);
    setSmartSize(false);
    setManualSection(section);
    setManualPresetId("");
    setManualPresetSearch("");
  };
  const applyManualPreset = (id) => {
    const preset = manualStickerPreset(id);
    setManualPresetId(preset?.id || "");
    if (!preset) return;
    setManualFields((previous) => ({ ...previous, badge: preset.badge }));
    setMultiSize(false);
    setSmartSize(false);
    setTemplateId(preset.templateId);
  };
  const activeManualPreset = manualStickerPreset(manualPresetId);
  const manualPresetQuery = manualPresetSearch.trim().toLowerCase();
  const filteredManualPresets = MANUAL_STICKER_GROUPS[manualSection].filter(
    (preset) =>
      !manualPresetQuery ||
      [preset.label, preset.badge, preset.description].some((v) => String(v).toLowerCase().includes(manualPresetQuery))
  );
  const colourName = COLOUR_NAMES[theme] || "White";
  const colourWord = COLOUR_WORDS[theme] || "white";
  const previewSizesWord = `${selectedSizes.length} ${selectedSizes.length === 1 ? "size" : "sizes"}`;

  const modeBar = (
    <div
      className={`fd-mode-bar${headerSlot ? " fd-mode-bar--header" : ""}`}
      role="group"
      aria-label="Sticker designer tabs"
    >
      <button
        type="button"
        className="ui-chip"
        aria-pressed={!freeDesignMode && !manualMode}
        onClick={() => {
          commitPendingDesign();
          setFreeDesignMode(false);
          setManualMode(false);
        }}
      >
        Products
      </button>
      <button
        type="button"
        className="ui-chip"
        aria-pressed={!freeDesignMode && manualMode && manualSection === "location"}
        onClick={() => {
          setFreeDesignMode(false);
          openManualSection("location");
        }}
      >
        Rack &amp; Shelf
      </button>
      <button
        type="button"
        className="ui-chip"
        aria-label="Other Stickers"
        aria-pressed={!freeDesignMode && manualMode && manualSection === "other"}
        onClick={() => {
          setFreeDesignMode(false);
          openManualSection("other");
        }}
      >
        Other Stickers
      </button>
      <button
        type="button"
        className="ui-chip"
        data-testid="designer-tab-free"
        data-designer-mode="free-design"
        aria-pressed={freeDesignMode && freeInitialTab !== "designs"}
        onClick={() => {
          commitPendingDesign();
          setFreeInitialTab("canvas");
          setFreeDesignMode(true);
        }}
      >
        Free Design
      </button>
      <button
        type="button"
        className="ui-chip"
        data-testid="designer-tab-my-designs"
        data-designer-mode="my-designs"
        aria-pressed={freeDesignMode && freeInitialTab === "designs"}
        onClick={() => {
          commitPendingDesign();
          setFreeInitialTab("designs");
          setFreeDesignMode(true);
        }}
      >
        My Designs
      </button>
    </div>
  );

  return (
    <div className="fd-host" data-testid={freeDesignMode ? "designer-free-host" : "designer-page-host"}>
      {headerSlot ? createPortal(modeBar, headerSlot) : modeBar}
      {freeDesignMode ? (
        <Suspense
          fallback={
            <div className="ui-page">
              <p className="ui-help">Loading Free Designer...</p>
            </div>
          }
        >
          <FreeDesignerWorkspace
            settings={settings}
            items={items}
            initialSubtab={freeInitialTab}
            onQueueFreeEntries={onQueueFreeEntries}
            onNotify={(msg, type) => onShowToast?.(msg, type === "error" ? "error" : undefined)}
          />
        </Suspense>
      ) : (
        <div
          className="studio-workspace dsg-workspace"
          data-testid="designer-workspace"
          data-controls={controlsOpen ? "open" : "collapsed"}
          data-batch={batchOpen ? "open" : "collapsed"}
        >
          <aside
            className="dsg-selection"
            data-testid="designer-selected-products"
            data-expanded={selectionExpanded}
            aria-label="Selected products"
          >
            <button
              type="button"
              className="dsg-selection-toggle ui-choice"
              aria-expanded={selectionExpanded}
              onClick={() => setSelectionExpanded((value) => !value)}
            >
              Selected products ({selectedProducts.length}) · {selectionExpanded ? "Hide" : "Show"}
            </button>
            <div className="dsg-selection-head">
              <div className="studio-drawer-head">
                <h2 className="dsg-title" style={{ margin: 0 }}>
                  Selected products
                </h2>
                <button
                  type="button"
                  className="studio-drawer-toggle"
                  data-testid="designer-batch-collapse"
                  aria-label="Hide selected products"
                  title="Hide batch panel"
                  onClick={() => setBatchOpen(false)}
                >
                  <PanelLeftClose size={16} aria-hidden="true" focusable="false" />
                </button>
              </div>
              <p className="dsg-count">{selectedProducts.length} selected</p>
              {onOpenLibrary && (
                <Button
                  variant="secondary"
                  leftIcon={<Plus size={16} />}
                  onClick={() => {
                    commitPendingDesign();
                    onOpenLibrary();
                  }}
                >
                  Add from Library
                </Button>
              )}
              {!manualMode && currentItem && (
                <>
                  <Button variant="secondary" disabled={!autosaveAllowed} onClick={saveCurrentDesign}>
                    Save current design
                  </Button>
                  <p className="ui-help">
                    Changes to a design are saved on this device as you make them. Numbered and reviewed smart-size jobs
                    remain session-only.
                  </p>
                  {productDesignWarning && (
                    <p role="status" className="ui-help">
                      {productDesignWarning}
                    </p>
                  )}
                </>
              )}
              {selectedProducts.length > 1 && !manualMode && (
                <>
                  <Button
                    variant="secondary"
                    disabled={smartSize || sequenceConfig.enabled}
                    onClick={applyDesignToSelection}
                  >
                    Apply size &amp; style to all
                  </Button>
                  <p className="ui-help">
                    Saves this look to every selected product. Each keeps its own code and quantity.
                  </p>
                </>
              )}
              {selectedProducts.length > 1 && (
                <input
                  className="ui-input"
                  aria-label="Search selected products"
                  placeholder="Search selected..."
                  value={selectionSearch}
                  onChange={(event) => setSelectionSearch(event.target.value)}
                />
              )}
            </div>
            <div role="group" aria-label="Items opened together from the Library" className="dsg-selection-list">
              {visibleSelection.map((item) => {
                const active = !manualMode && currentItem && batchKey(item) === batchKey(currentItem);
                return (
                  <button
                    key={batchKey(item)}
                    type="button"
                    className="ui-choice dsg-stack-choice"
                    aria-pressed={Boolean(active)}
                    onClick={() => {
                      setManualMode(false);
                      chooseEquipment(item);
                    }}
                  >
                    {item.name}
                    <span className="ui-choice-sub">{item.sku}</span>
                    {drafts.has(batchKey(item)) && <span className="ui-choice-sub">Design saved</span>}
                  </button>
                );
              })}
              {!visibleSelection.length && (
                <p className="ui-help">
                  {selectedProducts.length
                    ? "No matching selected products."
                    : "Select equipment in Library to build a design batch."}
                </p>
              )}
            </div>
          </aside>
          <aside className="studio-controls" data-testid="designer-controls" aria-label="Designer controls">
            <div className="studio-controls-scroll" data-testid="designer-controls-scroll">
              <section className="dsg-section">
                <div className="studio-drawer-head">
                  <h2 className="dsg-title" style={{ margin: 0 }}>
                    Sticker designer
                  </h2>
                  <button
                    type="button"
                    className="studio-drawer-toggle"
                    data-testid="designer-controls-collapse"
                    aria-label="Hide designer controls"
                    title="Hide controls"
                    onClick={() => setControlsOpen(false)}
                  >
                    <PanelRightClose size={16} aria-hidden="true" focusable="false" />
                    <span>Hide</span>
                  </button>
                </div>
                {manualMode && (
                  <div className="dsg-stack" data-testid="manual-label-form">
                    <p className="ui-help">
                      {manualSection === "location"
                        ? "Name racks, shelves, bins and storage zones without creating equipment records."
                        : "Create case, kit, workflow, warning and other labels outside the equipment Library."}
                    </p>
                    <input
                      className="ui-input"
                      aria-label="Filter preset list"
                      placeholder="Filter sticker types..."
                      value={manualPresetSearch}
                      onChange={(event) => setManualPresetSearch(event.target.value)}
                    />
                    <Select
                      label="Sticker type"
                      name="manual-sticker-type"
                      value={manualPresetId}
                      onChange={applyManualPreset}
                      options={[
                        { value: "", label: "Blank manual sticker" },
                        ...filteredManualPresets.map((preset) => ({
                          value: preset.id,
                          label: preset.label,
                        })),
                      ]}
                    />
                    {activeManualPreset && (
                      <div className="dsg-stack" data-testid="manual-preset-guidance">
                        <p className="ui-help">{activeManualPreset.description}</p>
                        <p className="ui-help">
                          Example: {activeManualPreset.exampleTitle} · {activeManualPreset.exampleCode}
                        </p>
                        <p className="ui-help">Suggested size: {TEMPLATES[activeManualPreset.templateId].name}</p>
                      </div>
                    )}
                    <p className="ui-help">
                      Enter your own unique label code. Examples are guidance only and do not register a location in
                      Rental OS.
                    </p>
                    {[
                      { key: "title", label: "Label text", max: MANUAL_LIMITS.titleChars },
                      { key: "code", label: "Code", max: MANUAL_LIMITS.codeChars },
                      { key: "badge", label: "Corner word (optional)", max: MANUAL_LIMITS.badgeChars },
                    ].map((field) => (
                      <label key={field.key} className="dsg-stack">
                        {field.label}
                        <input
                          className="ui-input"
                          value={manualFields[field.key]}
                          maxLength={field.max}
                          onChange={(event) => {
                            const value = event.target.value;
                            setManualFields((previous) => ({ ...previous, [field.key]: value }));
                          }}
                        />
                      </label>
                    ))}
                    {manualProblems.length > 0 && <InlineAlert tone="error">{manualProblems.join(" ")}</InlineAlert>}
                    {manualSection === "location" && (
                      <RackShelfBulkPanel
                        items={items}
                        savedLabels={savedManualList}
                        hierarchy={manualHierarchy}
                        onChangeHierarchy={setManualHierarchy}
                        onQueueBatch={
                          onAddManualBatch ? (batch) => onAddManualBatch(batch, templateId, appearance) : null
                        }
                      />
                    )}
                    {manualSection === "other" && (
                      <MarketingStickerPanel
                        marketing={manualMarketing}
                        onChange={setManualMarketing}
                        onApplyToSticker={(m) => {
                          const title = [m.message, m.contact]
                            .filter(Boolean)
                            .join(" · ")
                            .slice(0, MANUAL_LIMITS.titleChars);
                          setManualFields((prev) => ({
                            ...prev,
                            ...(title ? { title } : {}),
                            ...(m.campaign ? { badge: m.campaign.slice(0, MANUAL_LIMITS.badgeChars) } : {}),
                          }));
                        }}
                        onApplyPublicQr={(url) => {
                          setCodeType("qr");
                          setQrConfig({ ...qrConfig, mode: "custom-url", customUrl: url });
                        }}
                      />
                    )}
                    <SavedManualLabels
                      fields={manualFields}
                      templateId={templateId}
                      items={items}
                      section={manualSection}
                      category={manualPresetId || undefined}
                      hierarchy={manualSection === "location" ? manualHierarchy : null}
                      marketing={manualSection === "other" ? manualMarketing : null}
                      onLabelsLoaded={setSavedManualList}
                      onUse={(entry) => {
                        setManualPresetId(entry.category || "");
                        setManualFields({ title: entry.title, code: entry.code, badge: entry.badge });
                        if (entry.hierarchy) setManualHierarchy(entry.hierarchy);
                        if (entry.marketing) setManualMarketing(entry.marketing);
                        if (entry.templateId) {
                          setMultiSize(false);
                          setTemplateId(entry.templateId);
                        }
                      }}
                      onClone={(entry) => {
                        setManualPresetId(entry.category || "");
                        setManualFields({
                          title: entry.title,
                          code: `${entry.code}-COPY`.slice(0, MANUAL_LIMITS.codeChars),
                          badge: entry.badge,
                        });
                        if (entry.hierarchy) setManualHierarchy(entry.hierarchy);
                        if (entry.marketing) setManualMarketing(entry.marketing);
                        if (entry.templateId) {
                          setMultiSize(false);
                          setTemplateId(entry.templateId);
                        }
                      }}
                    />
                    {onAddManualBatch && (
                      <ManualBatchPaste
                        items={items}
                        templateId={templateId}
                        onQueue={(batch) => onAddManualBatch(batch, templateId, appearance)}
                      />
                    )}
                  </div>
                )}
                {!manualMode && !currentItem && (
                  <EmptyState
                    icon={Palette}
                    title="No equipment yet"
                    actions={
                      onOpenImport ? (
                        <Button variant="secondary" onClick={onOpenImport}>
                          Import items
                        </Button>
                      ) : null
                    }
                  >
                    Add items in the Library or import a spreadsheet, then choose one to design.
                  </EmptyState>
                )}
                {!manualMode && currentItem && (
                  <div className="dsg-stack">
                    <div>
                      <p className="dsg-item-name" data-testid="designer-equipment-name">
                        {currentItem.name}
                      </p>
                      <div className="dsg-item-meta">
                        <span>{currentItem.sku}</span>
                        <CategoryTypeBadge category={currentItem.category} name={currentItem.name} compact />
                      </div>
                    </div>
                    <div className="dsg-record">
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label="Previous equipment record"
                        disabled={!previousRecord}
                        onClick={() => previousRecord && chooseEquipment(previousRecord)}
                      >
                        Previous
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label="Next equipment record"
                        disabled={!nextRecord}
                        onClick={() => nextRecord && chooseEquipment(nextRecord)}
                      >
                        Next
                      </Button>
                      {recordLabel && (
                        <span data-testid="record-position" className="ui-help">
                          {recordLabel}
                        </span>
                      )}
                    </div>
                    <details
                      className="dsg-disclosure"
                      open={pickerOpen}
                      onToggle={(e) => setPickerOpen(e.currentTarget.open)}
                    >
                      <summary ref={equipmentTriggerRef}>Change equipment</summary>
                      <div className="dsg-stack">
                        <div className="ui-search">
                          <Search size={16} aria-hidden="true" focusable="false" />
                          <input
                            type="text"
                            className="ui-input"
                            aria-label="Search equipment"
                            placeholder="Search equipment..."
                            autoComplete="off"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                          />
                          {search && (
                            <button
                              type="button"
                              className="ui-search-clear"
                              aria-label="Clear equipment search"
                              onClick={() => setSearch("")}
                            >
                              <X size={16} aria-hidden="true" focusable="false" />
                            </button>
                          )}
                        </div>
                        <p className="dsg-count">
                          {search.trim()
                            ? `${filteredItems.length} of ${items.length} items`
                            : `${items.length} ${items.length === 1 ? "item" : "items"}`}
                        </p>
                        <div className="dsg-list">
                          {filteredItems.map((item) => {
                            const key = item.id || item.sku;
                            const active = key === (currentItem.id || currentItem.sku);
                            return (
                              <button
                                key={key}
                                type="button"
                                className="ui-choice dsg-stack-choice"
                                aria-pressed={active}
                                onClick={() => pickItem(item)}
                              >
                                {item.name}
                                <span className="ui-choice-sub">{item.sku}</span>
                              </button>
                            );
                          })}
                        </div>
                        {!filteredItems.length && <p className="ui-help">No matching equipment.</p>}
                      </div>
                    </details>
                  </div>
                )}
              </section>

              {currentItem && (
                <div className="dsg-panels">
                  <SegmentedControl ariaLabel="Designer options" items={PANELS} value={panel} onChange={choosePanel} />
                </div>
              )}
              {/* Both panels stay on the page, so a half-finished edit in one is still there after a look at the other. */}
              <div hidden={panel !== "quick"} data-testid="designer-quick">
                {currentItem &&
                  !manualMode &&
                  (quickStyles.length > 0 || stylesUnreadable || onSaveCategoryDesigns !== undefined) && (
                    <section className="dsg-section">
                      <h2 className="dsg-title">Style</h2>
                      <div className="dsg-stack">
                        {stylesUnreadable && (
                          <p className="ui-help" role="status">
                            Saved styles could not be read. The reason is under Advanced, Saved styles.
                          </p>
                        )}
                        {quickStyles.length > 0 && (
                          <Select
                            label="Saved style"
                            name="quick-style"
                            value={appliedStyleMatches ? appliedStyle.ref.id : ""}
                            onChange={chooseQuickStyle}
                            options={[
                              { value: "", label: "Choose a saved style" },
                              ...quickStyles.map((st) => ({ value: st.id, label: st.name })),
                            ]}
                          />
                        )}
                        {onSaveCategoryDesigns !== undefined && (
                          <CategoryLook
                            item={currentItem}
                            design={design}
                            categoryDesigns={categoryDesigns}
                            onSave={onSaveCategoryDesigns}
                            onClear={onClearCategoryDesigns}
                            disabled={!autosaveAllowed}
                          />
                        )}
                      </div>
                    </section>
                  )}
                {currentItem && (
                  <section className="dsg-section">
                    <h2 className="dsg-title">Sticker size</h2>
                    <div className="dsg-stack">
                      <label className="ui-check">
                        <input
                          type="checkbox"
                          checked={multiSize}
                          disabled={smartSize}
                          onChange={(e) => {
                            setMultiSize(e.target.checked);
                            setPickedSizes([templateId]);
                          }}
                        />
                        <span>Select multiple sticker sizes</span>
                      </label>
                      <div
                        ref={sizeGroupRef}
                        role="group"
                        aria-label={multiSize ? "Sticker sizes" : "Sticker size"}
                        className="dsg-stack"
                        onKeyDown={multiSize ? undefined : onSizeKeyDown}
                      >
                        {multiSize && (
                          <div className="dsg-row">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                setPickedSizes([...SIZE_GROUPS.map((g) => g.templateId), ...MORE_TEMPLATE_IDS])
                              }
                            >
                              Select all sizes
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setPickedSizes([templateId])}>
                              Keep current only
                            </Button>
                          </div>
                        )}
                        <div className="dsg-sizes">
                          {SIZE_GROUPS.map((g) =>
                            renderSizeCard(
                              g.templateId,
                              `${g.label} · ${TEMPLATES[g.templateId].w}×${TEMPLATES[g.templateId].h}\u00A0mm`,
                              suggestedId === g.templateId
                            )
                          )}
                        </div>
                        {/* The labelled select for the other sizes stays visible: inside the closed disclosure it could not be
                      reached by keyboard, screen reader or test. Choosing from it is the same as choosing a card. */}
                        {!multiSize && (
                          <Select
                            label="More sticker sizes"
                            name="more-sticker-sizes"
                            value={MORE_TEMPLATE_IDS.includes(templateId) ? templateId : ""}
                            onChange={(id) => {
                              if (id) chooseSize(id);
                            }}
                            options={[
                              { value: "", label: "More sizes…" },
                              ...MORE_TEMPLATE_IDS.map((id) => ({
                                value: id,
                                label: `${TEMPLATES[id].name} (${TEMPLATES[id].size})`,
                              })),
                            ]}
                          />
                        )}
                        <details
                          className="dsg-disclosure"
                          open={moreOpen || choiceIsInMore}
                          onToggle={(e) => setMoreOpen(e.currentTarget.open)}
                        >
                          {/* The chosen size is a tab stop; it must stay visible, so the disclosure cannot close over it. */}
                          <summary
                            onClick={(e) => {
                              if (choiceIsInMore) e.preventDefault();
                            }}
                          >
                            More sizes ({MORE_TEMPLATE_IDS.length})
                          </summary>
                          <div className="dsg-stack">
                            <div className="dsg-sizes">
                              {MORE_TEMPLATE_IDS.map((id) =>
                                renderSizeCard(
                                  id,
                                  `${TEMPLATES[id].name} · ${TEMPLATES[id].w}×${TEMPLATES[id].h}\u00A0mm`,
                                  suggestedId === id
                                )
                              )}
                            </div>
                          </div>
                        </details>
                      </div>
                      {mixed && !smartSize && (
                        <p role="status" className="ui-help">
                          {selectedSizes.length} sizes selected · {totalQty} stickers ({qty} per size). Preview includes
                          all selected sizes. Mixed sizes use the print queue; use A4/Letter or separate thermal stock.
                        </p>
                      )}
                    </div>
                  </section>
                )}
                {currentItem && (
                  <section className="dsg-section">
                    <h2 className="dsg-title">Appearance</h2>
                    <div className="dsg-stack">
                      <div role="radiogroup" aria-label="Sticker colour" className="dsg-colours">
                        {STICKER_COLOURS.map((c, index) => {
                          const picked = theme === c.id;
                          return (
                            <button
                              key={c.id}
                              ref={(el) => {
                                colourRefs.current[index] = el;
                              }}
                              type="button"
                              role="radio"
                              aria-checked={picked}
                              tabIndex={picked ? 0 : -1}
                              className="ui-choice dsg-colour"
                              onClick={() => setTheme(c.id)}
                              onKeyDown={(e) => onColourKeyDown(e, index)}
                            >
                              <span className="dsg-swatch" aria-hidden="true" style={{ background: c.swatch }} />
                              {c.label}
                            </button>
                          );
                        })}
                      </div>
                      <Select
                        label="Code type"
                        name="code-type"
                        value={codeType}
                        onChange={setCodeType}
                        options={[
                          { value: "qr", label: "QR code" },
                          { value: "barcode", label: "Barcode" },
                          { value: "none", label: "Text only" },
                        ]}
                      />
                      {codeType !== "none" &&
                        resolveCodeType({ templateId, requested: codeType, settings }) === "none" && (
                          <InlineAlert tone="info">
                            This size prints without a code. Check the code settings in Settings if you expected one.
                          </InlineAlert>
                        )}
                      {hasNotes && (
                        <div className="dsg-stack" data-testid="quick-qr-notes">
                          {designNotes.blocking.length > 0 && (
                            <InlineAlert tone="warn" title="This design would stop the print job.">
                              {designNotes.blocking.join(" ")}
                            </InlineAlert>
                          )}
                          {designNotes.scan.length > 0 && (
                            <InlineAlert tone="warn" title="The QR code may not scan.">
                              {designNotes.scan.join(" ")}
                            </InlineAlert>
                          )}
                          {designNotes.advice.length > 0 && <p className="ui-help">{designNotes.advice.join(" ")}</p>}
                          {designNotes.link && <p className="ui-help">{designNotes.link}</p>}
                          <div className="dsg-row">
                            <Button variant="secondary" size="sm" onClick={openDetails}>
                              QR and layout details
                            </Button>
                          </div>
                        </div>
                      )}
                      {codeType === "barcode" &&
                        selectedSizes.some(
                          (id) => TEMPLATES[id]?.shape === "circle" || TEMPLATES[id]?.shape === "oval"
                        ) && (
                          <InlineAlert tone="info">Round and oval sizes use QR codes rather than barcodes.</InlineAlert>
                        )}
                      {blackOnThermal(settings?.paperSize, [theme]) && (
                        <InlineAlert tone="warn">
                          A full black sticker on a roll printer prints patchy and wears the print head.
                        </InlineAlert>
                      )}
                    </div>
                  </section>
                )}
                {currentItem && (
                  <section className="dsg-section">
                    <h2 className="dsg-title">Quantity</h2>
                    <div className="dsg-stack">
                      <div className="dsg-row">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={smartSize || manualMode}
                          onClick={() => {
                            setQty(labelCountFor(currentItem));
                            setSequenceConfig((prev) => ({ ...prev, enabled: false }));
                          }}
                        >
                          Use inventory quantity ({labelCountFor(currentItem)}) as copies
                        </Button>
                      </div>
                      <div
                        className="dsg-row"
                        onChange={(e) => {
                          // Main applies a typed number as it is typed. The stepper commits its text on blur or Enter, so a
                          // valid entry is applied here too; the stepper still clamps and tidies the text when it commits.
                          const typed = parseInt(e.target.value, 10);
                          if (Number.isFinite(typed)) setQty(Math.min(MAX_QTY, Math.max(1, typed)));
                        }}
                      >
                        <QuantityStepper
                          value={qty}
                          onChange={setQty}
                          min={1}
                          max={MAX_QTY}
                          label="stickers"
                          inputLabel="Sticker quantity"
                        />
                      </div>
                      {qty >= MAX_QTY && <p className="ui-help">Up to {MAX_QTY} stickers per size.</p>}
                      {serialRefusal && (
                        <p
                          role="alert"
                          id="designer-serial-note"
                          data-testid="serial-copies-note"
                          className="dsg-reason"
                        >
                          {serialRefusal} Tick Number each copy to print a series of units.
                        </p>
                      )}
                      {qty > 1 && (
                        <label className="ui-check">
                          <input
                            type="checkbox"
                            checked={Boolean(sequenceConfig.enabled)}
                            disabled={smartSize}
                            onChange={(e) => setSequenceConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
                          />
                          <span>
                            Number each copy
                            {sequenceConfig.enabled && (
                              <>
                                {" "}
                                <span className="dsg-seq">
                                  {makeSequencedSku(currentItem.sku, sequenceConfig, 0)} →{" "}
                                  {makeSequencedSku(currentItem.sku, sequenceConfig, qty - 1)}
                                </span>
                              </>
                            )}
                          </span>
                        </label>
                      )}
                    </div>
                  </section>
                )}
              </div>
              <div
                ref={advancedRef}
                hidden={panel !== "advanced"}
                data-testid="designer-advanced"
                role="group"
                aria-label="Advanced options"
                tabIndex={-1}
              >
                {currentItem && codeType === "qr" && (
                  <QrSettingsPanel
                    qrConfig={qrConfig}
                    onChange={setQrConfig}
                    item={previewItem}
                    templateId={templateId}
                    theme={theme}
                    settings={settings}
                    onUpdateProductUrl={onUpdateProductUrl}
                  />
                )}

                {currentItem && (
                  <section className="dsg-section">
                    <h2 className="dsg-title">Logo and text</h2>
                    <div className="dsg-stack">
                      <Select
                        label="Logo position"
                        name="logo-placement"
                        value={logoPlacement}
                        onChange={setLogoPlacement}
                        options={[
                          { value: "left", label: "Left column" },
                          { value: "header", label: "Top bar" },
                          { value: "hidden", label: "Hidden" },
                        ]}
                        helperText={logoPositionNote(
                          logoPositionKind({ templateId, codeType, settings, item: previewItem, qrConfig }),
                          logoPlacement
                        )}
                      />
                      <Select
                        label="Text size"
                        name="font-scale"
                        value={fontScale}
                        onChange={setFontScale}
                        options={[
                          { value: "standard", label: "Standard" },
                          { value: "large", label: "Large" },
                          { value: "compact", label: "Compact" },
                        ]}
                      />
                    </div>
                  </section>
                )}
                {currentItem && !manualMode && (
                  <DesignerLayerEditor
                    templateId={templateId}
                    item={currentItem}
                    codeType={codeType}
                    numbered={Boolean(sequenceConfig.enabled)}
                    settings={settings}
                    enabled={customLayoutEnabled}
                    onToggleEnabled={toggleCustomLayout}
                    elements={activeArtworkElements}
                    onChangeElements={(nextEls) => setArtworkForSize(nextEls)}
                    selectedLayer={selectedLayer}
                    onSelectLayer={setSelectedLayer}
                    canUndo={history.canUndo}
                    canRedo={history.canRedo}
                    onUndo={history.undo}
                    onRedo={history.redo}
                    onResetLayout={(defaults) => setArtworkForSize(defaults)}
                  />
                )}

                {currentItem && !manualMode && (
                  <section className="dsg-section">
                    <h2 className="dsg-title">Saved styles</h2>
                    <StyleLibraryPanel
                      design={styleDesign}
                      onUse={applyStyleDesign}
                      applied={appliedStyle?.ref ?? null}
                      appliedMatches={appliedStyleMatches}
                      onLibrary={setStyleLibrary}
                      onReadError={reportStylesUnreadable}
                    />
                  </section>
                )}
                {currentItem && (
                  <section className="dsg-section">
                    <h2 className="dsg-title">Optional smart sizes</h2>
                    <div className="dsg-stack">
                      <label className="ui-check">
                        <input
                          type="checkbox"
                          checked={smartSize}
                          disabled={!smartSize && smartUnavailable}
                          onChange={(e) => {
                            setSmartSize(e.target.checked);
                            setReviewedSmart("");
                          }}
                        />
                        <span>Smart 7-step size distribution</span>
                      </label>
                      <p className="ui-help">
                        Off by default. This uses your total quantity: up to 7 at the starting size, 7 at the next
                        smaller size, and the rest at the final supported size. Every copy keeps the same SKU. Choose a
                        larger ordinary preset to enable it; numbered, multi-select and Rental OS units are excluded.
                      </p>
                      {smartSize && (
                        <div data-testid="smart-size-breakdown" className="dsg-smart">
                          {smartError ? (
                            <p role="alert" className="dsg-reason">
                              {smartError}
                            </p>
                          ) : (
                            <>
                              {smartRows.map((row) => (
                                <div key={row.templateId} className="dsg-smart-row">
                                  <span>
                                    {TEMPLATES[row.templateId].name} · {row.w} × {row.h}&nbsp;mm
                                  </span>
                                  <strong>{row.qty} copies</strong>
                                </div>
                              ))}
                              <strong>{totalQty} total copies</strong>
                              <p className="ui-help">
                                These are current presets, not the old app&apos;s dimensions. Mixed thermal sizes need
                                separate stock. Nothing is sent directly to the printer.
                              </p>
                              <label className="ui-check">
                                <input
                                  type="checkbox"
                                  checked={smartReviewed}
                                  onChange={(e) => setReviewedSmart(e.target.checked ? reviewKey : "")}
                                />
                                <span>I reviewed the exact sizes and quantities</span>
                              </label>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </section>
                )}
                {currentItem && (
                  <section className="dsg-section">
                    <h2 className="dsg-title">Preview options</h2>
                    <div className="dsg-stack">
                      <div className="dsg-row">
                        <Button variant="secondary" size="sm" onClick={navigation.reset}>
                          Actual size
                        </Button>
                      </div>
                      <label className="ui-check">
                        <input
                          type="checkbox"
                          checked={navigation.autoFit}
                          onChange={(e) => navigation.setAutoFit(e.target.checked)}
                        />
                        <span>Auto-fit preview</span>
                      </label>
                      <label className="ui-check" title="Show bleed and safe-area guides">
                        <input
                          type="checkbox"
                          checked={showDielines}
                          onChange={(e) => setShowDielines(e.target.checked)}
                        />
                        <span>Show guides</span>
                      </label>
                      <label className="ui-check">
                        <input
                          type="checkbox"
                          checked={showCutMarks}
                          onChange={(e) => setShowCutMarks(e.target.checked)}
                        />
                        <span>Cut marks</span>
                      </label>
                      <p className="ui-help">
                        Drag the preview to pan. Focus it, then + or − to zoom, F to fit, 0 to reset.
                      </p>
                    </div>
                  </section>
                )}
              </div>
            </div>

            {currentItem && (
              <div className="ui-actionbar" data-testid="designer-action-bar">
                <p className="ui-actionbar-info" aria-live="polite">
                  {selectedSizes.length} {selectedSizes.length === 1 ? "size" : "sizes"} · {totalQty}{" "}
                  {totalQty === 1 ? "sticker" : "stickers"}
                </p>
                {blockReason && (
                  <p id="designer-block-reason" className="dsg-reason">
                    {blockReason}
                  </p>
                )}
                {isBatch && batchBlocked && (
                  <p id="designer-batch-reason" className="dsg-reason">
                    Numbered and smart-size jobs are added one product at a time.
                  </p>
                )}
                {notice && (
                  <InlineAlert data-testid="designer-notice" tone="error" onDismiss={() => setNotice(null)}>
                    {notice}
                  </InlineAlert>
                )}
                <div
                  className={`dsg-actions${isBatch ? " dsg-actions--batch" : ""}${soloAction ? " dsg-actions--solo" : ""}`}
                >
                  {isBatch && (
                    <Button
                      tall
                      onClick={openReview}
                      disabled={batchBlocked}
                      leftIcon={<ListChecks size={18} />}
                      aria-describedby={batchBlocked ? "designer-batch-reason" : undefined}
                    >
                      Check and add all {selectedProducts.length} products
                    </Button>
                  )}
                  <Button
                    tall={!isBatch}
                    variant={isBatch ? "secondary" : "primary"}
                    onClick={handleQueueStickers}
                    disabled={blocked}
                    leftIcon={<Plus size={isBatch ? 16 : 18} strokeWidth={2.5} />}
                    aria-describedby={
                      blockReason ? "designer-block-reason" : serialRefusal ? "designer-serial-note" : undefined
                    }
                  >
                    {isBatch ? `Only this one (${totalQty})` : `Add ${totalQty} to Print Queue`}
                  </Button>
                  {!soloAction && (
                    <Button
                      variant="secondary"
                      onClick={handleInstantPrint}
                      disabled={blocked}
                      leftIcon={<Printer size={16} />}
                      title="Print directly to roll label printer or single sheet without going to queue"
                      aria-describedby={
                        blockReason ? "designer-block-reason" : serialRefusal ? "designer-serial-note" : undefined
                      }
                    >
                      Print Now ({qty})
                    </Button>
                  )}
                </div>
              </div>
            )}
          </aside>

          <section
            className="studio-preview studio-preview--dots"
            data-testid="designer-preview"
            aria-label="Sticker preview"
          >
            <PreviewToolbar
              history={history}
              zoom={zoom}
              onZoomIn={() => zoomBy(ZOOM_BUTTON_STEP)}
              onZoomOut={() => zoomBy(-ZOOM_BUTTON_STEP)}
              onFit={navigation.fitNow}
            />
            <div className="studio-preview-head">
              <span className="dsg-row">
                {!batchOpen && (
                  <button
                    type="button"
                    className="studio-drawer-reopen"
                    data-testid="designer-batch-reopen"
                    aria-label="Show selected products"
                    onClick={() => setBatchOpen(true)}
                  >
                    <PanelLeftOpen size={15} aria-hidden="true" focusable="false" />
                    <span>Batch ({selectedProducts.length})</span>
                  </button>
                )}
                <span>Live preview</span>
              </span>
              <span className="dsg-row">
                <span>
                  {previewSizesWord} · {colourName}
                </span>
                {!controlsOpen && (
                  <button
                    type="button"
                    className="studio-drawer-reopen"
                    data-testid="designer-controls-reopen"
                    aria-label="Show designer controls"
                    onClick={() => setControlsOpen(true)}
                  >
                    <PanelRightOpen size={15} aria-hidden="true" focusable="false" />
                    <span>Controls</span>
                  </button>
                )}
              </span>
            </div>
            <div className="dsg-preview-tools">
              <Select
                name="preview-sample"
                aria-label="Preview sample text"
                label="Sample text"
                value={sample}
                onChange={setSample}
                options={PREVIEW_SAMPLES.map((s) => ({ value: s.id, label: s.label }))}
              />
            </div>
            <p data-testid="shortened-report" role="status" className="dsg-shortened">
              {cutShortReport(shortened)}
            </p>
            {/* The preview is a focusable pan region; its keys are a shortcut, and the zoom buttons are the accessible control. */}
            <div
              ref={previewRef}
              className="studio-preview-scroll studio-pan-canvas"
              role="region"
              data-testid="designer-preview-canvas"
              aria-keyshortcuts="+ - 0 F"
              {...previewPanProps}
              aria-label="Sticker artwork. Drag to pan; plus or minus to zoom; F to fit; zero to reset."
            >
              {!currentItem && (
                <EmptyState icon={Palette} title="Nothing to preview" className="dsg-empty">
                  Choose equipment from the Library to see its stickers here.
                </EmptyState>
              )}
              {currentItem && (
                <div className="dsg-stage">
                  {selectedSizes.map((id) => {
                    const t = TEMPLATES[id] || TEMPLATES.t3;
                    const settled = resolveCodeType({ templateId: id, requested: codeType, settings });
                    const code = labelCodeType({
                      templateId: id,
                      requested: codeType,
                      settings,
                      sku: previewItem?.sku || currentItem.sku || "SKU-XXXX",
                      hasContents: t.h >= 45 && parseContents(previewItem?.contents).length > 0,
                      logoHidden: (logoPlacement !== "auto" ? logoPlacement : settings?.logoPlacement) === "hidden",
                    });
                    // A barcode too thin to scan on this size prints as a QR code; say so under the preview.
                    const barcodeSwapped = settled === "barcode" && code === "qr";
                    const copies = smartSize ? smartRows.find((row) => row.templateId === id)?.qty : undefined;
                    return (
                      <div key={id} className="dsg-piece">
                        <p className="dsg-caption">
                          {t.name} · {t.w} × {t.h}&nbsp;mm{copies ? ` · ${copies} copies` : ""}
                          {barcodeSwapped ? " · QR code: a barcode is not used for this SKU here" : ""}
                        </p>
                        <div
                          className="dsg-sticker"
                          style={{ position: "relative" }}
                          role="img"
                          aria-label={`${currentItem.name}, ${t.w} × ${t.h} mm, ${colourWord}, ${CODE_WORDS[code] || "no code"}, SKU ${currentItem.sku}`}
                        >
                          <StickerRender
                            templateId={id}
                            item={previewItem}
                            scale={MM_TO_PX * zoom * (isPhone ? PHONE_SCALE : 1)}
                            showDielines={showDielines}
                            showCutMarks={showCutMarks}
                            theme={theme}
                            codeType={codeType}
                            logoPlacement={logoPlacement}
                            fontScale={fontScale}
                            settings={settings}
                            qrConfig={codeType === "qr" ? qrConfig : null}
                            editableArtwork={
                              !manualMode &&
                              artworkBySize[id] &&
                              artworkTemplateSupported(id) &&
                              artworkItemSupported(previewItem) &&
                              codeType === "qr" &&
                              !sequenceConfig.enabled
                                ? artworkBySize[id]
                                : null
                            }
                          />
                          {!manualMode &&
                            id === templateId &&
                            customLayoutEnabled &&
                            artworkItemSupported(previewItem) && (
                              <DesignerLayerOverlay
                                elements={activeArtworkElements}
                                templateId={id}
                                selectedLayer={selectedLayer}
                                onSelectLayer={setSelectedLayer}
                                onChangeElements={(nextEls) => setArtworkForSize(nextEls)}
                              />
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          <BatchReviewDialog
            isOpen={reviewOpen && isBatch}
            onClose={() => setReviewOpen(false)}
            rows={reviewRows}
            queue={queue}
            items={items}
            sameForAll={sameForAll}
            onSameForAll={setSameForAll}
            settings={settings}
            onEdit={editReviewed}
            onAdd={addReviewed}
          />
        </div>
      )}
    </div>
  );
}

export default DesignerView;

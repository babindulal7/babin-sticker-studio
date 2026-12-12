import React, { useEffect, useRef, useState } from "react";
import { Palette, Plus, Printer, Search, Star, X, ZoomIn, ZoomOut } from "lucide-react";
import {
  TEMPLATES,
  SIZE_GROUPS,
  MORE_TEMPLATE_IDS,
  STICKER_COLOURS,
  blackOnThermal,
  makeSequencedSku,
  parseSkuSeed,
  resolveCodeType,
  suggestTemplate,
} from "../../config/tokens.js";
import { Button, IconButton } from "../common/Button.jsx";
import { CategoryTypeBadge } from "../common/Icons.jsx";
import { EmptyState } from "../common/EmptyState.jsx";
import { InlineAlert } from "../common/InlineAlert.jsx";
import { QuantityStepper } from "../common/QuantityStepper.jsx";
import { Select } from "../common/Input.jsx";
import { StatusChip } from "../common/StatusChip.jsx";
import { StickerRender } from "../sticker/StickerRender.jsx";
import { reservePrintWindow } from "../../utils/printUtils.js";
import { batchKey } from "../../utils/designerBatch.js";

// Appearance choices survive a trip to another page (sessionStorage, read in an effect). Quantity and the
// numbering sequence are not stored (DESIGN_PLAN G10).
const PREFS_KEY = "bsa.ui.designer";
const THEME_IDS = STICKER_COLOURS.map((colour) => colour.id);
const CODE_TYPES = ["qr", "barcode", "none"];
const LOGO_PLACEMENTS = ["left", "header", "hidden"];
const FONT_SCALES = ["compact", "standard", "large"];
const ZOOM_MIN = 0.6;
const ZOOM_MAX = 2.5;
const ZOOM_STEP = 0.1;
const MM_TO_PX = 3.78;
const PHONE_SCALE = 0.55;
const STAGE_GAP_PX = 24;
const MAX_QTY = 9999;
const MIXED_MAX_QTY = 500;
const MINI_LONG_EDGE_PX = 28;

const COLOUR_WORDS = { light: "white", dark: "black", warning: "yellow" };
const COLOUR_NAMES = { light: "White", dark: "Black", warning: "Yellow" };
const CODE_WORDS = { qr: "QR code", barcode: "barcode", none: "no code" };

function clampZoom(value) {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value));
}

function roundZoom(value) {
  return Math.round(value * 10) / 10;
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
    if (typeof data.zoom === "number" && data.zoom >= ZOOM_MIN && data.zoom <= ZOOM_MAX) prefs.zoom = data.zoom;
    return prefs;
  } catch (_) {
    return {};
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
  setSelectedItem,
  templateId,
  setTemplateId,
  onAddToQueue,
  onAddSizesToQueue,
  onDirectPrintItem,
  onOpenImport,
  isPhone,
  settings,
}) {
  // No demo fallback: an empty Library shows an empty state (DESIGN_PLAN D2 task 4).
  const currentItem = selectedItem || items[0] || null;
  const currentSku = currentItem?.sku;

  // Appearance preferences. Initial values come from Settings; a stored choice from this session replaces them.
  const [prefs, setPrefs] = useState(() => ({
    theme: settings?.defaultTheme || "light",
    codeType: settings?.defaultCodeType || "qr",
    logoPlacement: settings?.logoPlacement || "left",
    fontScale: settings?.fontScale || "standard",
    zoom: 1.3,
  }));
  const prefsRef = useRef(prefs);
  const { theme, codeType, logoPlacement, fontScale, zoom } = prefs;

  const [showDielines, setShowDielines] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showCutMarks, setShowCutMarks] = useState(false);
  const [qty, setQty] = useState(1);
  const [multiSize, setMultiSize] = useState(false);
  const [pickedSizes, setPickedSizes] = useState([]);
  const [moreOpen, setMoreOpen] = useState(() => MORE_TEMPLATE_IDS.includes(templateId));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState("");

  const selectedSizes = multiSize && pickedSizes.length ? pickedSizes : [templateId];
  const mixed = selectedSizes.length > 1;

  const [sequenceConfig, setSequenceConfig] = useState(() => sequenceFor(currentSku));
  const prevSkuRef = useRef(currentSku);
  const previewRef = useRef(null);
  const colourRefs = useRef([]);
  const sizeGroupRef = useRef(null);

  useEffect(() => {
    prefsRef.current = prefs;
  });

  // Restore the stored appearance once the page has mounted (never during render: SSR-safe).
  useEffect(() => {
    const saved = readPrefs();
    if (!Object.keys(saved).length) return;
    const next = { ...prefsRef.current, ...saved };
    prefsRef.current = next;
    setPrefs(next);
  }, []);

  // Ctrl plus wheel zooms the preview. A native listener is needed to call preventDefault on the wheel.
  useEffect(() => {
    const el = previewRef.current;
    if (!el) return undefined;
    function onWheel(e) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      savePrefs({ zoom: clampZoom(roundZoom(prefsRef.current.zoom + delta)) });
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // savePrefs only reads refs and stable setters, so registering once is correct.
  }, []);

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
    writePrefs(next);
  }

  const setTheme = (value) => savePrefs({ theme: value });
  const setCodeType = (value) => savePrefs({ codeType: value });
  const setLogoPlacement = (value) => savePrefs({ logoPlacement: value });
  const setFontScale = (value) => savePrefs({ fontScale: value });
  const setZoomTo = (value) => savePrefs({ zoom: clampZoom(roundZoom(value)) });
  const zoomBy = (delta) => setZoomTo(zoom + delta);

  function fitToPreview() {
    const el = previewRef.current;
    if (!el) return;
    const style = window.getComputedStyle(el);
    const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const available = el.clientWidth - padding;
    const widthMm = selectedSizes.reduce((sum, id) => sum + (TEMPLATES[id] || TEMPLATES.t3).w, 0);
    const gaps = STAGE_GAP_PX * Math.max(0, selectedSizes.length - 1);
    const pxPerZoom = widthMm * MM_TO_PX * (isPhone ? PHONE_SCALE : 1);
    if (available <= gaps || pxPerZoom <= 0) return;
    // Rounded down to a tenth, so the artwork never overflows by rounding.
    setZoomTo(Math.floor(((available - gaps) / pxPerZoom) * 10) / 10);
  }

  function onPreviewKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      zoomBy(ZOOM_STEP);
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      zoomBy(-ZOOM_STEP);
    } else if (e.key === "0") {
      e.preventDefault();
      setZoomTo(1);
    }
  }

  function onColourKeyDown(e, index) {
    const next = stepFor(e.key, index, STICKER_COLOURS.length);
    if (next === null) return;
    e.preventDefault();
    setTheme(STICKER_COLOURS[next].id);
    colourRefs.current[next]?.focus();
  }

  // Size cards in single-choice mode are radios: the arrow keys move and select, as in a radio group.
  // Keys pressed anywhere else in the group (the "More sizes" summary) keep their native behaviour.
  function onSizeKeyDown(e) {
    const radios = Array.from(sizeGroupRef.current?.querySelectorAll('[role="radio"]') || []).filter((el) => {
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

  const tpl = TEMPLATES[templateId] || TEMPLATES.t3;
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

  const totalQty = qty * selectedSizes.length;
  const blocked = mixed && (Boolean(sequenceConfig.enabled) || qty > MIXED_MAX_QTY);
  const blockReason = blocked ? "Turn off numbering and use at most 500 copies per size." : null;
  const appearance = { theme, codeType, logoPlacement, fontScale };

  const handleQueueStickers = () => {
    if (!currentItem) return;
    setNotice(null);
    if (mixed) {
      if (blocked || !onAddSizesToQueue) return;
      const result = onAddSizesToQueue(currentItem, selectedSizes, qty, appearance, { quiet: true });
      const message = failureMessage(result, "These sticker sizes could not be added to the queue.");
      if (message) setNotice(message);
      return;
    }
    // The App confirms the add (and says when the item was already queued): no second toast here.
    onAddToQueue(currentItem, templateId, qty, sequenceConfig, appearance);
  };

  const handleInstantPrint = () => {
    if (!currentItem) return;
    if (mixed) {
      handleQueueStickers();
      return;
    }
    if (onDirectPrintItem) {
      setNotice(null);
      // Synchronously reserve print window inside click gesture to prevent browser popup blocking
      const reservedWindow = reservePrintWindow();
      const result = onDirectPrintItem(currentItem, templateId, qty, sequenceConfig, appearance, reservedWindow, {
        quiet: true,
      });
      const message = failureMessage(result, "The stickers could not be sent to the printer.");
      if (message) setNotice(message);
    } else {
      handleQueueStickers();
    }
  };

  const pickItem = (item) => {
    setSelectedItem(item);
    const newSeed = parseSkuSeed(item.sku);
    if (newSeed) {
      setSequenceConfig((prev) => ({ ...prev, prefix: newSeed.prefix, start: newSeed.start, pad: newSeed.pad }));
    }
    setPickerOpen(false);
  };

  const renderSizeCard = (id, label, suggested) => {
    const t = TEMPLATES[id];
    const picked = selectedSizes.includes(id);
    const mini = miniSize(t);
    const shared = {
      type: "button",
      className: "ui-choice dsg-size",
      title: `${t.name}: ${t.desc}`,
      "data-size-id": id,
      onClick: () => chooseSize(id),
    };
    const choiceState = multiSize
      ? { "aria-pressed": picked }
      : { role: "radio", "aria-checked": picked, tabIndex: picked ? 0 : -1 };
    return (
      <button key={id} {...shared} {...choiceState}>
        <span className="dsg-size-mini" aria-hidden="true" style={{ width: mini.width, height: mini.height }} />
        <span className="dsg-size-text">
          <span className="dsg-size-name">{label}</span>
          {suggested && (
            <StatusChip tone="blue" icon={Star}>
              Suggested
            </StatusChip>
          )}
        </span>
      </button>
    );
  };

  const colourName = COLOUR_NAMES[theme] || "White";
  const colourWord = COLOUR_WORDS[theme] || "white";
  const previewSizesWord = `${selectedSizes.length} ${selectedSizes.length === 1 ? "size" : "sizes"}`;

  return (
    <div className="studio-workspace" data-testid="designer-workspace">
      <aside className="studio-controls" data-testid="designer-controls" aria-label="Designer controls">
        <div className="studio-controls-scroll" data-testid="designer-controls-scroll">
          <section className="dsg-section">
            <h2 className="dsg-title">Equipment</h2>
            {!currentItem && (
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
            {currentItem && (
              <div className="dsg-stack">
                {batch.length > 1 && (
                  <div role="group" aria-label="Items opened together from the Library" className="dsg-stack">
                    {batch.map((item) => {
                      const active = batchKey(item) === batchKey(currentItem);
                      return (
                        <button
                          key={batchKey(item)}
                          type="button"
                          className="ui-choice dsg-stack-choice"
                          aria-pressed={active}
                          onClick={() => setSelectedItem(item)}
                        >
                          {item.name}
                          <span className="ui-choice-sub">{item.sku}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <div>
                  <p className="dsg-item-name">{currentItem.name}</p>
                  <div className="dsg-item-meta">
                    <span>{currentItem.sku}</span>
                    <CategoryTypeBadge category={currentItem.category} name={currentItem.name} compact />
                  </div>
                </div>
                <details
                  className="dsg-disclosure"
                  open={pickerOpen}
                  onToggle={(e) => setPickerOpen(e.currentTarget.open)}
                >
                  <summary>Change equipment</summary>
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
            <section className="dsg-section">
              <h2 className="dsg-title">Sticker size</h2>
              <div className="dsg-stack">
                <label className="ui-check">
                  <input
                    type="checkbox"
                    checked={multiSize}
                    onChange={(e) => {
                      setMultiSize(e.target.checked);
                      setPickedSizes([templateId]);
                    }}
                  />
                  <span>Select multiple sticker sizes</span>
                </label>
                <div
                  ref={sizeGroupRef}
                  role={multiSize ? "group" : "radiogroup"}
                  aria-label={multiSize ? "Sticker sizes" : "Sticker size"}
                  className="dsg-stack"
                  onKeyDown={multiSize ? undefined : onSizeKeyDown}
                >
                  <div className="dsg-sizes">
                    {SIZE_GROUPS.map((g) =>
                      renderSizeCard(
                        g.templateId,
                        `${g.label} · ${TEMPLATES[g.templateId].w}×${TEMPLATES[g.templateId].h} mm`,
                        suggestedId === g.templateId
                      )
                    )}
                  </div>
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
                            `${TEMPLATES[id].name} · ${TEMPLATES[id].w}×${TEMPLATES[id].h} mm`,
                            suggestedId === id
                          )
                        )}
                      </div>
                    </div>
                  </details>
                </div>
                {mixed && (
                  <p role="status" className="ui-help">
                    {selectedSizes.length} sizes selected · {totalQty} stickers ({qty} per size). Preview: {tpl.size}.
                    Mixed sizes use the print queue; use A4/Letter or separate thermal stock.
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
                <details
                  className="dsg-disclosure"
                  open={showAdvanced}
                  onToggle={(e) => setShowAdvanced(e.currentTarget.open)}
                >
                  <summary>Logo, text and guides</summary>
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
                    <label className="ui-check" title="Show bleed and safe-area guides">
                      <input
                        type="checkbox"
                        checked={showDielines}
                        onChange={(e) => setShowDielines(e.target.checked)}
                      />
                      <span>Show guides</span>
                    </label>
                  </div>
                </details>
                {codeType !== "none" && resolveCodeType({ templateId, requested: codeType, settings }) === "none" && (
                  <InlineAlert tone="info">
                    This size prints without a code. Small labels need Codes on small labels turned on in Settings.
                  </InlineAlert>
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
                  <QuantityStepper value={qty} onChange={setQty} min={1} max={MAX_QTY} label="stickers" />
                </div>
                {qty >= MAX_QTY && <p className="ui-help">Up to {MAX_QTY} stickers per size.</p>}
                {qty > 1 && (
                  <label className="ui-check">
                    <input
                      type="checkbox"
                      checked={Boolean(sequenceConfig.enabled)}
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

          {currentItem && (
            <section className="dsg-section">
              <h2 className="dsg-title">Preview controls</h2>
              <div className="dsg-stack">
                <div className="dsg-zoom" role="group" aria-label="Zoom">
                  <IconButton ariaLabel="Zoom out" onClick={() => zoomBy(-ZOOM_STEP)}>
                    <ZoomOut size={18} aria-hidden="true" focusable="false" />
                  </IconButton>
                  <span className="dsg-zoom-read" aria-live="polite">
                    {Math.round(zoom * 100)}%
                  </span>
                  <IconButton ariaLabel="Zoom in" onClick={() => zoomBy(ZOOM_STEP)}>
                    <ZoomIn size={18} aria-hidden="true" focusable="false" />
                  </IconButton>
                  <Button variant="secondary" size="sm" onClick={() => setZoomTo(1)}>
                    Actual size
                  </Button>
                  <Button variant="secondary" size="sm" onClick={fitToPreview}>
                    Fit
                  </Button>
                </div>
                <label className="ui-check">
                  <input type="checkbox" checked={showCutMarks} onChange={(e) => setShowCutMarks(e.target.checked)} />
                  <span>Cut marks</span>
                </label>
              </div>
            </section>
          )}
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
            {notice && (
              <InlineAlert data-testid="designer-notice" tone="error" onDismiss={() => setNotice(null)}>
                {notice}
              </InlineAlert>
            )}
            <div className={`dsg-actions${mixed ? " dsg-actions--solo" : ""}`}>
              <Button
                tall
                onClick={handleQueueStickers}
                disabled={blocked}
                leftIcon={<Plus size={18} strokeWidth={2.5} />}
                aria-describedby={blockReason ? "designer-block-reason" : undefined}
              >
                Add {totalQty} to Print Queue
              </Button>
              {!mixed && (
                <Button
                  variant="secondary"
                  onClick={handleInstantPrint}
                  disabled={blocked}
                  leftIcon={<Printer size={16} />}
                  title="Print directly to roll label printer or single sheet without going to queue"
                  aria-describedby={blockReason ? "designer-block-reason" : undefined}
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
        <div className="studio-preview-head">
          <span>Live preview</span>
          <span>
            {previewSizesWord} · {colourName}
          </span>
        </div>
        {/* The preview is a focusable scroll region; its keys are a shortcut, and the zoom buttons are the accessible control. */}
        {/* eslint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */}
        <div
          ref={previewRef}
          className="studio-preview-scroll"
          role="region"
          aria-label="Sticker artwork. Plus and minus zoom, zero resets."
          aria-keyshortcuts="+ - 0"
          tabIndex={0}
          onKeyDown={onPreviewKeyDown}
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
                const code = resolveCodeType({ templateId: id, requested: codeType, settings });
                return (
                  <div key={id} className="dsg-piece">
                    <p className="dsg-caption">
                      {t.name} · {t.w} × {t.h} mm
                    </p>
                    <div
                      className="dsg-sticker"
                      role="img"
                      aria-label={`${currentItem.name}, ${t.w} × ${t.h} mm, ${colourWord}, ${CODE_WORDS[code] || "no code"}, SKU ${currentItem.sku}`}
                    >
                      <StickerRender
                        templateId={id}
                        item={currentItem}
                        scale={MM_TO_PX * zoom * (isPhone ? PHONE_SCALE : 1)}
                        showDielines={showDielines}
                        showCutMarks={showCutMarks}
                        theme={theme}
                        codeType={codeType}
                        logoPlacement={logoPlacement}
                        fontScale={fontScale}
                        settings={settings}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {/* eslint-enable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */}
      </section>
    </div>
  );
}

export default DesignerView;

import React, { useState, useEffect, useMemo, useRef } from "react";
import { usePreviewNavigation } from "../../hooks/usePreviewNavigation.js";
import { ZoomIn, ZoomOut, Eye, EyeOff, Plus, Minus } from "lucide-react";
import { Icon, CONCEPT_ICONS } from "../common/Icon.jsx";
import {
  C,
  TEMPLATES,
  SIZE_GROUPS,
  MORE_TEMPLATE_IDS,
  STICKER_COLOURS,
  makeSequencedSku,
  parseSkuSeed,
  suggestTemplate,
  labelCountFor,
} from "../../config/tokens.js";
import { CategoryTypeBadge } from "../common/Icons.jsx";
import { StickerRender } from "../sticker/StickerRender.jsx";
import { reservePrintWindow } from "../../utils/printUtils.js";
import { smartSizePlan, smartReviewKey, smartSizeChoices } from "../../utils/smartSizes.js";
import { isOsUnit } from "../../utils/osUnitImport.js";
import { neighbourRecord, recordPosition } from "../../utils/recordStepping.js";
import { isSerialized, serializedCopiesError } from "../../utils/serialUnits.js";
import { batchKey } from "../../utils/designerBatch.js";
import { PREVIEW_SAMPLES, previewSampleItem } from "../../utils/previewSamples.js";
import { cutShortReport, markShortenedText, onLabelSettled } from "../../utils/textFit.js";
import { MANUAL_LIMITS, manualLabelItem, manualLabelProblems } from "../../utils/manualLabels.js";
import { SavedManualLabels } from "./SavedManualLabels.jsx";

const chip = (active) => ({
  padding: "5px 10px",
  background: active ? C.red : "var(--control)",
  border: `1px solid ${active ? C.red : C.border}`,
  borderRadius: 6,
  color: active ? "#FFFFFF" : C.muted,
  fontSize: 11,
  fontWeight: active ? 700 : 500,
  cursor: "pointer",
  whiteSpace: "nowrap",
});

const control = {
  padding: "5px 10px",
  background: "var(--control)",
  border: `1px solid ${C.border}`,
  borderRadius: 6,
  color: C.white,
  fontSize: 11,
  outline: "none",
};

// Used only when the Library has no equipment. It keeps the code below type-safe;
// hasItem gates every control that would print or queue it.
const NO_ITEM = { id: null, name: "", sku: "", category: "" };

export function DesignerView({
  items = [],
  selectedItem,
  batch = [],
  setSelectedItem,
  templateId,
  setTemplateId,
  onAddToQueue,
  onAddSizesToQueue,
  onAddSmartToQueue,
  onDirectPrintItem,
  showToast,
  isPhone,
  settings,
}) {
  const realItem = selectedItem || items[0] || null;
  // What the label is made from: a Library item, or text typed here (a manual rack, shelf or case label).
  const [source, setSource] = useState("equipment");
  const manualMode = source === "manual";
  const [manualFields, setManualFields] = useState({ title: "", badge: "", code: "" });
  const manualItem = useMemo(() => manualLabelItem(manualFields), [manualFields]);
  // A manual label always has something to preview; whether it can print is decided by manualProblems below.
  const hasItem = manualMode || Boolean(realItem);
  // The empty item is kept between renders, so the preview is only redrawn when something it shows changes.
  const currentItem = useMemo(
    () => (manualMode ? manualItem : realItem || NO_ITEM),
    [manualMode, manualItem, realItem]
  );
  // Touch targets: phones get at least 36px tall controls (the size-chip minimum).
  const phoneMinHeight = isPhone ? { minHeight: 36 } : null;
  const phoneTouch = isPhone ? { minHeight: 36, padding: "8px 12px" } : null;

  const [theme, setTheme] = useState(() => settings?.defaultTheme || "light");
  const [codeType, setCodeType] = useState(() => settings?.defaultCodeType || "qr");
  const [logoPlacement, setLogoPlacement] = useState(() => settings?.logoPlacement || "left");
  const [fontScale, setFontScale] = useState(() => settings?.fontScale || "standard");
  const [showDielines, setShowDielines] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showCutMarks, setShowCutMarks] = useState(false);
  const [zoom, setZoom] = useState(1.3);
  const previewViewport = useRef(null);
  const [qty, setQty] = useState(1);
  // Raw text while the quantity field is being typed in; null when not editing.
  const [qtyDraft, setQtyDraft] = useState(null);
  const [multiSize, setMultiSize] = useState(false);
  const [pickedSizes, setPickedSizes] = useState([]);
  const [smartSize, setSmartSize] = useState(false);
  const [reviewedSmart, setReviewedSmart] = useState("");
  const normalSizes = multiSize && pickedSizes.length ? pickedSizes : [templateId];
  const [search, setSearch] = useState("");

  // Sequencing state
  const seed = parseSkuSeed(currentItem.sku);
  const [sequenceConfig, setSequenceConfig] = useState({
    enabled: false,
    prefix: seed?.prefix ?? (currentItem.sku ? `${currentItem.sku}-` : "SKU-"),
    start: seed?.start ?? 1,
    pad: seed?.pad ?? 2,
  });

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
  // Size chips show the chosen base size while smart sizes are on; the breakdown lists the rest.
  const chipSizes = smartSize ? [templateId] : selectedSizes;
  const mixed = selectedSizes.length > 1;
  const previewFactor = 3.78 * (isPhone ? 0.55 : 1);
  const previewTemplates = selectedSizes.map((id) => TEMPLATES[id] || TEMPLATES.t3);
  const navigation = usePreviewNavigation({
    viewport: previewViewport,
    zoom,
    setZoom,
    maxZoom: 2.5,
    baseWidth: Math.max(...previewTemplates.map((t) => t.w)) * previewFactor,
    baseHeight: previewTemplates.reduce((n, t) => n + t.h, 0) * previewFactor,
    extraHeight: previewTemplates.length * 24 + Math.max(0, previewTemplates.length - 1) * 12,
  });

  // The preview draws the record, or a sample of it that tests the label's text room. A sample is a copy: the record
  // is never changed. Text cut short on the drawn label is marked on the label and named under the preview, after
  // each redraw.
  const [sample, setSample] = useState("record");
  // Samples test a Library record against the library; a manual label previews what was typed.
  const previewItem = useMemo(
    () => (manualMode ? currentItem : previewSampleItem(sample, currentItem, items)),
    [manualMode, sample, currentItem, items]
  );
  const [shortened, setShortened] = useState([]);
  const sizesKey = selectedSizes.join(",");
  useEffect(() => {
    // Measured again once the sticker font and the labels' images have loaded, since either can change the layout.
    const measure = () => {
      const found = markShortenedText(previewViewport.current);
      setShortened((old) =>
        old.length === found.length && old.every((v, i) => v.full === found[i].full && v.printed === found[i].printed)
          ? old
          : found
      );
    };
    measure();
    return onLabelSettled(previewViewport.current, measure);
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

  // Synchronize sequence config when currentItem changes
  const prevSkuRef = useRef(currentItem.sku);
  useEffect(() => {
    if (prevSkuRef.current !== currentItem.sku) {
      prevSkuRef.current = currentItem.sku;
      const newSeed = parseSkuSeed(currentItem.sku);
      setSequenceConfig({
        enabled: false,
        prefix: newSeed?.prefix ?? (currentItem.sku ? `${currentItem.sku}-` : "SKU-"),
        start: newSeed?.start ?? 1,
        pad: newSeed?.pad ?? 2,
      });
    }
  }, [currentItem.sku]);

  const filteredItems = items.filter((i) => {
    const q = search.trim().toLowerCase();
    return !q || (i.name && i.name.toLowerCase().includes(q)) || (i.sku && i.sku.toLowerCase().includes(q));
  });

  // Previous and Next step through the equipment list in the order it is shown.
  const previousRecord = neighbourRecord(filteredItems, currentItem, -1);
  const nextRecord = neighbourRecord(filteredItems, currentItem, 1);
  const recordLabel = recordPosition(filteredItems, currentItem);
  const chooseEquipment = (item) => {
    setSelectedItem(item);
    const newSeed = parseSkuSeed(item.sku);
    if (newSeed)
      setSequenceConfig((prev) => ({ ...prev, prefix: newSeed.prefix, start: newSeed.start, pad: newSeed.pad }));
  };

  const suggestedId = suggestTemplate(currentItem.category, currentItem.name);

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
  const totalQty = smartSize ? qty : qty * selectedSizes.length;
  // A serialized item is one physical unit: several copies of it are refused unless its labels are numbered as units.
  const serialRefusal = serializedCopiesError(currentItem, qty, Boolean(sequenceConfig.enabled));
  const mixedBlocked = mixed && (Boolean(sequenceConfig.enabled) || qty > 500);
  // A manual label is checked as typed: text, a code no equipment uses, and a count the queue takes.
  const manualProblems = manualMode ? manualLabelProblems(manualFields, { qty, sequenceConfig, items }) : [];
  const blocked = smartSize
    ? Boolean(smartError) || !smartReviewed || !onAddSmartToQueue
    : mixedBlocked || Boolean(serialRefusal) || manualProblems.length > 0;
  const actionsDisabled = blocked || !hasItem;
  const handleQueueStickers = () => {
    if (!hasItem) return;
    if (smartSize) {
      if (!blocked && onAddSmartToQueue(smartRequest, reviewedSmart)) setReviewedSmart("");
      return;
    }
    if (mixed) {
      if (!blocked)
        onAddSizesToQueue?.(currentItem, selectedSizes, qty, {
          theme,
          codeType,
          logoPlacement,
          fontScale,
        });
      return;
    }
    const added = onAddToQueue(currentItem, templateId, qty, sequenceConfig, {
      theme,
      codeType,
      logoPlacement,
      fontScale,
    });
    // A refused add has already said why, so it gets no success message.
    if (added === false) return;
    showToast(`Added ${qty} sticker(s) of "${currentItem.name}" to print queue`);
  };

  const handleInstantPrint = () => {
    if (!hasItem) return;
    // Smart sizes and mixed sizes always go through the reviewed print queue, never straight to a printer.
    if (smartSize || mixed) {
      handleQueueStickers();
      return;
    }
    if (onDirectPrintItem) {
      // Synchronously reserve print window inside click gesture to prevent browser popup blocking
      const reservedWindow = reservePrintWindow();
      onDirectPrintItem(
        currentItem,
        templateId,
        qty,
        sequenceConfig,
        { theme, codeType, logoPlacement, fontScale },
        reservedWindow
      );
    } else {
      handleQueueStickers();
    }
  };

  return (
    <div className="studio-workspace" data-testid="designer-workspace">
      <aside className="studio-controls" data-testid="designer-controls" aria-label="Designer controls">
        <div className="studio-controls-scroll" data-testid="designer-controls-scroll">
          <section className="studio-section">
            <h2 className="studio-section-title">{manualMode ? "Manual label" : "Equipment"}</h2>
            <div
              role="group"
              aria-label="Label source"
              style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 8 }}
            >
              <button
                type="button"
                aria-pressed={!manualMode}
                onClick={() => setSource("equipment")}
                style={{ ...chip(!manualMode), ...phoneTouch }}
              >
                From Library
              </button>
              <button
                type="button"
                aria-pressed={manualMode}
                onClick={() => {
                  setSource("manual");
                  setSmartSize(false);
                }}
                style={{ ...chip(manualMode), ...phoneTouch }}
              >
                Manual label
              </button>
            </div>
            {manualMode && (
              <div data-testid="manual-label-form" style={{ display: "grid", gap: 8 }}>
                <p style={{ fontSize: 11, color: C.muted, margin: 0, lineHeight: 1.4 }}>
                  For racks, shelves, cases and places. Not added to the Library, and its code is never an equipment
                  code.
                </p>
                {[
                  {
                    key: "title",
                    label: "Label text",
                    placeholder: "Rack A, shelf 3",
                    max: MANUAL_LIMITS.titleChars,
                  },
                  {
                    key: "code",
                    label: "Code (in the QR or barcode)",
                    placeholder: "RACK-A-03",
                    max: MANUAL_LIMITS.codeChars,
                  },
                  {
                    key: "badge",
                    label: "Corner word (optional)",
                    placeholder: "RACK",
                    max: MANUAL_LIMITS.badgeChars,
                  },
                ].map((f) => (
                  <label key={f.key} style={{ display: "grid", gap: 4, fontSize: 12, color: C.muted }}>
                    {f.label}
                    <input
                      value={manualFields[f.key]}
                      maxLength={f.max}
                      placeholder={f.placeholder}
                      onChange={(e) => {
                        const value = e.target.value;
                        setManualFields((prev) => ({ ...prev, [f.key]: value }));
                      }}
                      style={{ ...control, minHeight: 36 }}
                    />
                  </label>
                ))}
                <p style={{ fontSize: 11, color: C.muted, margin: 0, lineHeight: 1.4 }}>
                  To number a series, end the code with zero-padded digits (BR-0007), set the quantity and tick Number
                  each copy.
                </p>
                {manualProblems.length > 0 && (
                  <ul
                    data-testid="manual-label-problems"
                    style={{ margin: 0, paddingLeft: 18, fontSize: 11, lineHeight: 1.4, color: C.yellow }}
                  >
                    {manualProblems.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                )}
                <SavedManualLabels
                  fields={manualFields}
                  templateId={templateId}
                  items={items}
                  onUse={(entry) => {
                    setManualFields({ title: entry.title, badge: entry.badge, code: entry.code });
                    // A saved label brings back the one approved size it was saved with.
                    if (entry.templateId) {
                      setMultiSize(false);
                      setPickedSizes([]);
                      setTemplateId(entry.templateId);
                    }
                  }}
                />
              </div>
            )}
            {!manualMode && batch.length > 1 && (
              <div
                role="group"
                aria-label="Items opened together from the Library"
                style={{ display: "grid", gap: 4, marginBottom: 8 }}
              >
                {batch.map((item) => {
                  const active = batchKey(item) === batchKey(currentItem);
                  return (
                    <button
                      key={batchKey(item)}
                      type="button"
                      aria-pressed={active}
                      onClick={() => chooseEquipment(item)}
                      style={{ ...chip(active), textAlign: "left", whiteSpace: "normal", minHeight: 40 }}
                    >
                      {item.name}
                      <span style={{ display: "block", fontSize: 11, opacity: 0.8 }}>{item.sku}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {!hasItem && (
              <p style={{ fontSize: 12, color: C.muted, margin: "4px 0 8px" }}>
                No equipment yet. Add items in the Library, or make a manual label.
              </p>
            )}
            {hasItem && !manualMode && (
              <>
                <div
                  data-testid="designer-equipment-name"
                  style={{ fontSize: 14, fontWeight: 700, overflowWrap: "anywhere" }}
                >
                  {currentItem.name}
                </div>
                <div style={{ fontSize: 12, color: C.muted, margin: "4px 0 8px" }}>
                  {currentItem.sku} ·{" "}
                  <CategoryTypeBadge category={currentItem.category} name={currentItem.name} compact />
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                  <button
                    type="button"
                    aria-label="Previous equipment record"
                    disabled={!previousRecord}
                    onClick={() => previousRecord && chooseEquipment(previousRecord)}
                    style={{ ...control, minHeight: 32, opacity: previousRecord ? 1 : 0.5 }}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    aria-label="Next equipment record"
                    disabled={!nextRecord}
                    onClick={() => nextRecord && chooseEquipment(nextRecord)}
                    style={{ ...control, minHeight: 32, opacity: nextRecord ? 1 : 0.5 }}
                  >
                    Next
                  </button>
                  {recordLabel && (
                    <span data-testid="record-position" style={{ fontSize: 11, color: C.muted }}>
                      {recordLabel}
                    </span>
                  )}
                </div>
                <details>
                  <summary style={{ fontSize: 12, color: C.blue, fontWeight: 650 }}>Change equipment</summary>
                  <div style={{ position: "relative", marginTop: 8 }}>
                    <Icon
                      as={CONCEPT_ICONS.search}
                      color={C.muted}
                      style={{ position: "absolute", left: 10, top: 12, pointerEvents: "none" }}
                    />
                    <input
                      aria-label="Search equipment"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search equipment..."
                      style={{ ...control, width: "100%", minHeight: 36, paddingLeft: 30 }}
                    />
                  </div>
                  <div style={{ maxHeight: 180, overflowY: "auto", marginTop: 6, display: "grid", gap: 4 }}>
                    {filteredItems.map((item) => (
                      <button
                        key={item.id || item.sku}
                        type="button"
                        aria-pressed={(item.id || item.sku) === (currentItem.id || currentItem.sku)}
                        onClick={() => chooseEquipment(item)}
                        style={{
                          ...chip((item.id || item.sku) === (currentItem.id || currentItem.sku)),
                          textAlign: "left",
                          whiteSpace: "normal",
                          minHeight: 40,
                        }}
                      >
                        {item.name}
                        <span style={{ display: "block", fontSize: 11, opacity: 0.8 }}>{item.sku}</span>
                      </button>
                    ))}
                    {!filteredItems.length && <p style={{ fontSize: 12, color: C.muted }}>No matching equipment.</p>}
                  </div>
                </details>
              </>
            )}
          </section>
          <section className="studio-section">
            <h2 className="studio-section-title">Sticker size & appearance</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, minWidth: 0 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                <input
                  type="checkbox"
                  checked={multiSize}
                  disabled={smartSize}
                  onChange={(e) => {
                    setMultiSize(e.target.checked);
                    setPickedSizes([templateId]);
                  }}
                />{" "}
                Select multiple sticker sizes
              </label>
              <div className="studio-size-grid">
                {SIZE_GROUPS.map((g) => {
                  const t = TEMPLATES[g.templateId];
                  const isSuggested = suggestedId === g.templateId;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => chooseSize(g.templateId)}
                      aria-pressed={chipSizes.includes(g.templateId)}
                      title={`${t.name}: ${t.desc}`}
                      style={chip(chipSizes.includes(g.templateId))}
                    >
                      {g.label} · {t.w}×{t.h} mm{isSuggested ? " ★" : ""}
                    </button>
                  );
                })}
                {!multiSize && (
                  <select
                    value={MORE_TEMPLATE_IDS.includes(templateId) ? templateId : ""}
                    onChange={(e) => {
                      if (e.target.value) setTemplateId(e.target.value);
                    }}
                    style={{
                      ...control,
                      borderColor: MORE_TEMPLATE_IDS.includes(templateId) ? C.red : C.border,
                    }}
                    aria-label="More sticker sizes"
                  >
                    <option value="">More sizes…</option>
                    {MORE_TEMPLATE_IDS.map((id) => (
                      <option key={id} value={id}>
                        {TEMPLATES[id].name} ({TEMPLATES[id].size})
                      </option>
                    ))}
                  </select>
                )}
                {multiSize &&
                  MORE_TEMPLATE_IDS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={selectedSizes.includes(id)}
                      style={chip(selectedSizes.includes(id))}
                      onClick={() => chooseSize(id)}
                    >
                      {TEMPLATES[id].name} · {TEMPLATES[id].w}×{TEMPLATES[id].h} mm
                    </button>
                  ))}
                <span style={{ fontSize: 11, color: C.muted }}>★ suggested for this item</span>
                {mixed && !smartSize && (
                  <span role="status" style={{ fontSize: 12, color: C.white }}>
                    {selectedSizes.length} sizes selected · {totalQty} stickers ({qty} per size). Preview includes all
                    selected sizes. Mixed sizes use the print queue; use A4/Letter or separate thermal stock.{" "}
                    {mixedBlocked ? "Turn off numbering and use at most 500 copies per size." : ""}
                  </span>
                )}
              </div>

              {/* Everyday choices: colour, code, and the advanced toggle */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <div role="group" aria-label="Sticker colour" style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                  {STICKER_COLOURS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={theme === c.id}
                      onClick={() => setTheme(c.id)}
                      style={{
                        ...chip(theme === c.id),
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        ...phoneTouch,
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: 3,
                          background: c.swatch,
                          border: "1px solid #888",
                        }}
                      />
                      {c.label}
                    </button>
                  ))}
                </div>
                <select
                  value={codeType}
                  onChange={(e) => setCodeType(e.target.value)}
                  style={{ ...control, ...phoneTouch }}
                  aria-label="Code type"
                >
                  <option value="qr">QR code</option>
                  <option value="barcode">Barcode</option>
                  <option value="none">Text only</option>
                </select>
                <button
                  type="button"
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  aria-expanded={showAdvanced}
                  style={{ ...chip(showAdvanced), ...phoneTouch }}
                >
                  Advanced {showAdvanced ? "▴" : "▾"}
                </button>
              </div>

              {showAdvanced && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <select
                    value={logoPlacement}
                    onChange={(e) => setLogoPlacement(e.target.value)}
                    style={control}
                    title="Logo position inside the sticker"
                  >
                    <option value="left">Logo: Left column</option>
                    <option value="header">Logo: Top bar</option>
                    <option value="hidden">Logo: Hidden</option>
                  </select>
                  <select
                    value={fontScale}
                    onChange={(e) => setFontScale(e.target.value)}
                    style={control}
                    title="Text size"
                  >
                    <option value="standard">Text: Standard</option>
                    <option value="large">Text: Large</option>
                    <option value="compact">Text: Compact</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowDielines(!showDielines)}
                    aria-pressed={showDielines}
                    title="Show bleed and safe-area guides"
                    style={{
                      ...control,
                      display: "flex",
                      alignItems: "center",
                      gap: 5,
                      cursor: "pointer",
                      background: showDielines ? "var(--tint-blue)" : "var(--control)",
                      borderColor: showDielines ? C.cyan : C.border,
                      color: showDielines ? C.cyan : C.muted,
                    }}
                  >
                    <Icon as={showDielines ? Eye : EyeOff} />
                    <span>Guides</span>
                  </button>
                </div>
              )}
            </div>
          </section>
          <section className="studio-section">
            <h2 className="studio-section-title">Quantity</h2>
            {!manualMode && (
              <button
                type="button"
                style={{ ...chip(false), marginBottom: 8 }}
                onClick={() => {
                  setQty(labelCountFor(currentItem));
                  setSequenceConfig((prev) => ({ ...prev, enabled: false }));
                }}
              >
                Use inventory quantity ({labelCountFor(currentItem)}) as copies
              </button>
            )}
            {/* Quantity & Sequencing */}
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: C.muted,
                    textTransform: "uppercase",
                  }}
                >
                  Quantity:
                </span>
                <div style={{ display: "flex", alignItems: "center" }}>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    style={{
                      padding: "6px 8px",
                      background: "var(--control)",
                      border: `1px solid ${C.border}`,
                      borderRight: "none",
                      borderRadius: "6px 0 0 6px",
                      color: C.white,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      ...phoneMinHeight,
                    }}
                    aria-label="Decrease quantity"
                    title="Decrease quantity"
                  >
                    <Icon as={Minus} />
                  </button>
                  <input
                    type="number"
                    aria-label="Sticker quantity"
                    min="1"
                    value={qtyDraft ?? qty}
                    onChange={(e) => {
                      // Keep the typed text as-is so a cleared field can be retyped; only valid numbers update qty.
                      setQtyDraft(e.target.value);
                      const n = parseInt(e.target.value, 10);
                      if (Number.isFinite(n)) setQty(Math.max(1, n));
                    }}
                    onBlur={() => setQtyDraft(null)}
                    style={{
                      width: 50,
                      textAlign: "center",
                      padding: "6px 0",
                      background: "var(--surface2)",
                      border: `1px solid ${C.border}`,
                      color: C.white,
                      fontWeight: 700,
                      fontSize: 13,
                      outline: "none",
                      ...phoneMinHeight,
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setQty((q) => q + 1)}
                    style={{
                      padding: "6px 8px",
                      background: "var(--control)",
                      border: `1px solid ${C.border}`,
                      borderLeft: "none",
                      borderRadius: "0 6px 6px 0",
                      color: C.white,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      ...phoneMinHeight,
                    }}
                    aria-label="Increase quantity"
                    title="Increase quantity"
                  >
                    <Icon as={Plus} />
                  </button>
                </div>
              </div>

              {serialRefusal && (
                <p
                  role="alert"
                  data-testid="serial-copies-note"
                  style={{ margin: 0, fontSize: 11, lineHeight: 1.4, color: C.yellow }}
                >
                  {serialRefusal} Tick Number each copy to print a series of units.
                </p>
              )}
              {/* Optional numbering for several copies */}
              {qty > 1 && (
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    fontSize: 12,
                    color: C.muted,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(sequenceConfig.enabled)}
                    disabled={smartSize}
                    onChange={(e) => setSequenceConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
                  />
                  <span>Number each copy</span>
                  {sequenceConfig.enabled && (
                    <span style={{ color: C.yellow, fontWeight: 700 }}>
                      {makeSequencedSku(currentItem.sku, sequenceConfig, 0)} →{" "}
                      {makeSequencedSku(currentItem.sku, sequenceConfig, qty - 1)}
                    </span>
                  )}
                </label>
              )}
            </div>
          </section>
          <section className="studio-section">
            <h2 className="studio-section-title">Optional smart sizes</h2>
            <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
              <input
                type="checkbox"
                checked={smartSize}
                disabled={!smartSize && smartUnavailable}
                onChange={(e) => {
                  setSmartSize(e.target.checked);
                  setReviewedSmart("");
                }}
              />{" "}
              Smart 7-step size distribution
            </label>
            <p style={{ fontSize: 11, color: C.muted, margin: "6px 0" }}>
              Off by default. This uses your total quantity: up to 7 at the starting size, 7 at the next smaller size,
              and the rest at the final supported size. Every copy keeps the same SKU. Choose a larger ordinary preset
              to enable it; numbered, multi-select and Rental OS units are excluded.
            </p>
            {smartSize && (
              <div data-testid="smart-size-breakdown" style={{ display: "grid", gap: 6, fontSize: 12 }}>
                {smartError ? (
                  <p role="alert" style={{ color: C.red }}>
                    {smartError}
                  </p>
                ) : (
                  <>
                    {smartRows.map((row) => (
                      <div
                        key={row.templateId}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: 6,
                          borderBottom: `1px solid ${C.border}`,
                          paddingBottom: 5,
                        }}
                      >
                        <span>
                          {TEMPLATES[row.templateId].name} · {row.w} × {row.h} mm
                        </span>
                        <strong>{row.qty} copies</strong>
                      </div>
                    ))}
                    <strong>{totalQty} total copies</strong>
                    <p style={{ fontSize: 11, color: C.muted, margin: 0 }}>
                      These are current presets, not the old app’s dimensions. Mixed thermal sizes need separate stock.
                      Nothing is sent directly to the printer.
                    </p>
                    <label style={{ display: "flex", alignItems: "start", gap: 6 }}>
                      <input
                        type="checkbox"
                        checked={smartReviewed}
                        onChange={(e) => setReviewedSmart(e.target.checked ? reviewKey : "")}
                      />{" "}
                      I reviewed the exact sizes and quantities
                    </label>
                  </>
                )}
              </div>
            )}
          </section>
          <section className="studio-section">
            <h2 className="studio-section-title">Preview controls</h2>
            <div className="studio-control-group">
              <button
                type="button"
                onClick={() => navigation.manualZoom((z) => z - 0.2)}
                style={{ ...chip(false), ...phoneMinHeight }}
                aria-label="Zoom out"
                title="Zoom out"
              >
                <Icon as={ZoomOut} />
              </button>
              <span data-testid="designer-zoom" style={{ fontSize: 12, fontWeight: 650 }}>
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => navigation.manualZoom((z) => z + 0.2)}
                style={{ ...chip(false), ...phoneMinHeight }}
                aria-label="Zoom in"
                title="Zoom in"
              >
                <Icon as={ZoomIn} />
              </button>
              <button type="button" onClick={navigation.reset} style={{ ...chip(false), ...phoneMinHeight }}>
                100%
              </button>
              <button type="button" onClick={navigation.fitNow} style={{ ...chip(false), ...phoneMinHeight }}>
                Fit preview
              </button>
              <label style={{ fontSize: 12 }}>
                <input
                  type="checkbox"
                  checked={navigation.autoFit}
                  onChange={(e) => navigation.setAutoFit(e.target.checked)}
                />{" "}
                Auto-fit preview
              </label>
              <label style={{ fontSize: 12 }}>
                <input type="checkbox" checked={showCutMarks} onChange={(e) => setShowCutMarks(e.target.checked)} /> Cut
                marks
              </label>
            </div>
            <p className="studio-preview-hint">Drag preview to pan. Focus canvas: + / −, F to fit, 0 to reset.</p>
          </section>
        </div>
        <div className="studio-action-bar" data-testid="designer-action-bar">
          <div style={{ fontSize: 12, color: C.muted, marginBottom: 8 }}>
            {selectedSizes.length} {selectedSizes.length === 1 ? "size" : "sizes"} · {totalQty}{" "}
            {totalQty === 1 ? "sticker" : "stickers"}
          </div>
          {/* Action Buttons */}
          <div style={{ display: "grid", gap: 8 }}>
            <div style={{ display: "grid", gap: 4 }}>
              <button
                type="button"
                onClick={handleInstantPrint}
                disabled={actionsDisabled}
                aria-describedby="designer-print-now-help"
                style={{
                  padding: "10px 16px",
                  background: "var(--tint-blue)",
                  border: `1px solid color-mix(in srgb, ${C.blue} 33%, transparent)`,
                  borderRadius: 8,
                  color: C.blue,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: actionsDisabled ? "not-allowed" : "pointer",
                  opacity: actionsDisabled ? 0.6 : 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  minHeight: 44,
                  gap: 6,
                }}
                title={
                  smartSize || mixed
                    ? "Add the reviewed labels to the print queue"
                    : "Print directly to roll label printer or single sheet without going to queue"
                }
              >
                <Icon as={CONCEPT_ICONS.printQueue} />{" "}
                {smartSize || mixed ? `Queue ${totalQty} for printing` : `Print Now (${qty})`}
              </button>
              <p id="designer-print-now-help" style={{ fontSize: 11, color: C.muted, margin: 0, textAlign: "center" }}>
                {smartSize || mixed ? "These sizes go to the queue for review" : "Prints now, skips the queue"}
              </p>
            </div>

            <div style={{ display: "grid", gap: 4 }}>
              <button
                type="button"
                onClick={handleQueueStickers}
                disabled={actionsDisabled}
                aria-describedby="designer-queue-help"
                style={{
                  padding: "10px 22px",
                  background: C.red,
                  border: "none",
                  borderRadius: 8,
                  color: "#FFFFFF",
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: actionsDisabled ? "not-allowed" : "pointer",
                  opacity: actionsDisabled ? 0.6 : 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  minHeight: 44,
                  gap: 6,
                  boxShadow: "none",
                }}
              >
                <Icon as={CONCEPT_ICONS.queue} /> Add {totalQty} to Print Queue
              </button>
              <p id="designer-queue-help" style={{ fontSize: 11, color: C.muted, margin: 0, textAlign: "center" }}>
                Saves for the Print page
              </p>
            </div>
          </div>
        </div>
      </aside>
      <section className="studio-preview" data-testid="designer-preview" aria-label="Sticker preview">
        <div className="studio-preview-head">
          <span>Live preview</span>
          <span>
            {selectedSizes.length} {selectedSizes.length === 1 ? "size" : "sizes"} ·{" "}
            {theme === "dark" ? "Black" : theme === "warning" ? "Yellow" : "White"}
          </span>
        </div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 8,
            padding: "6px 18px 0",
            fontSize: 11,
            color: C.muted,
          }}
        >
          <label style={{ display: manualMode ? "none" : "flex", alignItems: "center", gap: 6 }}>
            Sample text
            <select
              aria-label="Preview sample text"
              value={sample}
              onChange={(e) => setSample(e.target.value)}
              style={{ ...control, minHeight: 30, padding: "4px 8px", fontSize: 11 }}
            >
              {PREVIEW_SAMPLES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p
          data-testid="shortened-report"
          role="status"
          style={{
            margin: 0,
            padding: "4px 18px 6px",
            fontSize: 11,
            lineHeight: 1.4,
            color: shortened.length ? C.yellow : C.muted,
          }}
        >
          {cutShortReport(shortened)}
        </p>
        <div
          ref={previewViewport}
          className="studio-preview-scroll studio-pan-canvas"
          data-testid="designer-preview-canvas"
          {...navigation.panProps}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 12,
              alignItems: "center",
              justifyContent: "center",
              margin: "auto",
              flexShrink: 0,
              minWidth: 0,
            }}
          >
            {!hasItem && (
              <p style={{ fontSize: 13, color: C.muted, textAlign: "center" }}>
                No equipment yet. Add items in the Library.
              </p>
            )}
            {hasItem &&
              selectedSizes.map((id) => {
                const t = TEMPLATES[id] || TEMPLATES.t3;
                const copies = smartSize ? smartRows.find((row) => row.templateId === id)?.qty : undefined;
                return (
                  <div key={id} style={{ display: "grid", gap: 8, justifyItems: "center", flexShrink: 0 }}>
                    <div style={{ fontSize: 11, color: C.muted, fontWeight: 650 }}>
                      {t.name} · {t.w} × {t.h} mm{copies ? ` · ${copies} copies` : ""}
                    </div>
                    <div style={{ boxShadow: "0 4px 16px rgba(0,0,0,.14)" }}>
                      <StickerRender
                        templateId={id}
                        item={previewItem}
                        scale={3.78 * zoom * (isPhone ? 0.55 : 1)}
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
        </div>
      </section>
    </div>
  );
}

export default DesignerView;

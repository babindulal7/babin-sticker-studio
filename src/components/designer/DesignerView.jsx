import React, { useState, useEffect, useRef } from "react";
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
} from "../../config/tokens.js";
import { CategoryTypeBadge } from "../common/Icons.jsx";
import { StickerRender } from "../sticker/StickerRender.jsx";
import { reservePrintWindow } from "../../utils/printUtils.js";
import { batchKey } from "../../utils/designerBatch.js";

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
  onDirectPrintItem,
  showToast,
  isPhone,
  settings,
}) {
  const realItem = selectedItem || items[0] || null;
  const hasItem = Boolean(realItem);
  const currentItem = realItem || NO_ITEM;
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
  const [qty, setQty] = useState(1);
  // Raw text while the quantity field is being typed in; null when not editing.
  const [qtyDraft, setQtyDraft] = useState(null);
  const [multiSize, setMultiSize] = useState(false);
  const [pickedSizes, setPickedSizes] = useState([]);
  const selectedSizes = multiSize && pickedSizes.length ? pickedSizes : [templateId];
  const mixed = selectedSizes.length > 1;

  const [search, setSearch] = useState("");

  // Sequencing state
  const seed = parseSkuSeed(currentItem.sku);
  const [sequenceConfig, setSequenceConfig] = useState({
    enabled: false,
    prefix: seed?.prefix ?? (currentItem.sku ? `${currentItem.sku}-` : "SKU-"),
    start: seed?.start ?? 1,
    pad: seed?.pad ?? 2,
  });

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

  const tpl = TEMPLATES[templateId] || TEMPLATES.t3;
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
  const totalQty = qty * selectedSizes.length;
  const blocked = mixed && (Boolean(sequenceConfig.enabled) || qty > 500);
  const actionsDisabled = blocked || !hasItem;
  const handleQueueStickers = () => {
    if (!hasItem) return;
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
    onAddToQueue(currentItem, templateId, qty, sequenceConfig, {
      theme,
      codeType,
      logoPlacement,
      fontScale,
    });
    showToast(`Added ${qty} sticker(s) of "${currentItem.name}" to print queue`);
  };

  const handleInstantPrint = () => {
    if (!hasItem) return;
    if (mixed) {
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
            <h2 className="studio-section-title">Equipment</h2>
            {batch.length > 1 && (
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
                      onClick={() => setSelectedItem(item)}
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
                No equipment yet. Add items in the Library.
              </p>
            )}
            {hasItem && (
              <>
                <div style={{ fontSize: 14, fontWeight: 700, overflowWrap: "anywhere" }}>{currentItem.name}</div>
                <div style={{ fontSize: 12, color: C.muted, margin: "4px 0 8px" }}>
                  {currentItem.sku} ·{" "}
                  <CategoryTypeBadge category={currentItem.category} name={currentItem.name} compact />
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
                        onClick={() => {
                          setSelectedItem(item);
                          const newSeed = parseSkuSeed(item.sku);
                          if (newSeed)
                            setSequenceConfig((prev) => ({
                              ...prev,
                              prefix: newSeed.prefix,
                              start: newSeed.start,
                              pad: newSeed.pad,
                            }));
                        }}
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
                      aria-pressed={selectedSizes.includes(g.templateId)}
                      title={`${t.name}: ${t.desc}`}
                      style={chip(selectedSizes.includes(g.templateId))}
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
                {mixed && (
                  <span role="status" style={{ fontSize: 12, color: C.white }}>
                    {selectedSizes.length} sizes selected · {totalQty} stickers ({qty} per size). Preview: {tpl.size}.
                    Mixed sizes use the print queue; use A4/Letter or separate thermal stock.{" "}
                    {blocked ? "Turn off numbering and use at most 500 copies per size." : ""}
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
                    min="1"
                    aria-label="Quantity"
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
            <h2 className="studio-section-title">Preview controls</h2>
            <div className="studio-control-group">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))}
                style={{ ...chip(false), ...phoneMinHeight }}
                aria-label="Zoom out"
                title="Zoom out"
              >
                <Icon as={ZoomOut} />
              </button>
              <span style={{ fontSize: 12, fontWeight: 650 }}>{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, z + 0.2))}
                style={{ ...chip(false), ...phoneMinHeight }}
                aria-label="Zoom in"
                title="Zoom in"
              >
                <Icon as={ZoomIn} />
              </button>
              <button type="button" onClick={() => setZoom(1)} style={{ ...chip(false), ...phoneMinHeight }}>
                100%
              </button>
              <label style={{ fontSize: 12 }}>
                <input type="checkbox" checked={showCutMarks} onChange={(e) => setShowCutMarks(e.target.checked)} /> Cut
                marks
              </label>
            </div>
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
                title="Print directly to roll label printer or single sheet without going to queue"
              >
                <Icon as={CONCEPT_ICONS.printQueue} /> {mixed ? `Queue ${totalQty} for printing` : `Print Now (${qty})`}
              </button>
              <p id="designer-print-now-help" style={{ fontSize: 11, color: C.muted, margin: 0, textAlign: "center" }}>
                {mixed ? "Mixed sizes go to the queue" : "Prints now, skips the queue"}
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
        <div className="studio-preview-scroll">
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 24,
              alignItems: "center",
              justifyContent: "center",
              margin: "auto",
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
                return (
                  <div key={id} style={{ display: "grid", gap: 8, justifyItems: "center", flexShrink: 0 }}>
                    <div style={{ fontSize: 11, color: C.muted, fontWeight: 650 }}>
                      {t.name} · {t.w} × {t.h} mm
                    </div>
                    <div style={{ boxShadow: "0 4px 16px rgba(0,0,0,.14)" }}>
                      <StickerRender
                        templateId={id}
                        item={currentItem}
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

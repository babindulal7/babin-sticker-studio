import React, { useState, useEffect, useRef } from "react";
import {
  Search,
  ZoomIn,
  ZoomOut,
  Eye,
  EyeOff,
  Plus,
  Minus,
  Printer,
} from "lucide-react";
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

export function DesignerView({
  items = [],
  selectedItem,
  setSelectedItem,
  templateId,
  setTemplateId,
  onAddToQueue,
  onAddSizesToQueue,
  onDirectPrintItem,
  showToast,
  isMobile,
  isPhone,
  settings,
}) {
  const currentItem = selectedItem || items[0] || {
    id: "demo",
    name: "Sony FX3 Cinema Line Camera Kit",
    sku: "CAM-FX3-01",
    category: "Camera",
  };

  const [theme, setTheme] = useState(() => settings?.defaultTheme || "light");
  const [codeType, setCodeType] = useState(() => settings?.defaultCodeType || "qr");
  const [logoPlacement, setLogoPlacement] = useState(() => settings?.logoPlacement || "left");
  const [fontScale, setFontScale] = useState(() => settings?.fontScale || "standard");
  const [showDielines, setShowDielines] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showCutMarks, setShowCutMarks] = useState(false);
  const [zoom, setZoom] = useState(1.3);
  const [qty, setQty] = useState(1);
  const [multiSize,setMultiSize]=useState(false);
  const [pickedSizes,setPickedSizes]=useState([]);
  const selectedSizes=multiSize&&pickedSizes.length?pickedSizes:[templateId];
  const mixed=selectedSizes.length>1;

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

  const chooseSize=id=>{
    if(!multiSize){setTemplateId(id);return;}
    const next=selectedSizes.includes(id)?selectedSizes.filter(t=>t!==id):[...selectedSizes,id];
    if(!next.length)return;
    setPickedSizes(next);setTemplateId(next.includes(id)?id:next[next.length-1]);
  };
  const totalQty=qty*selectedSizes.length;
  const blocked=mixed&&(Boolean(sequenceConfig.enabled)||qty>500);
  const handleQueueStickers = () => {
    if(mixed){if(!blocked)onAddSizesToQueue?.(currentItem,selectedSizes,qty,{theme,codeType,logoPlacement,fontScale});return;}
    onAddToQueue(currentItem, templateId, qty, sequenceConfig, { theme, codeType, logoPlacement, fontScale });
    showToast(`Added ${qty} sticker(s) of "${currentItem.name}" to print queue`);
  };

  const handleInstantPrint = () => {
    if(mixed){handleQueueStickers();return;}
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
    <div style={{ flex: 1, display: "flex", overflow: "hidden", background: C.bg }}>
      {/* Left Item Selector Sidebar (Hidden on small phones unless toggled) */}
      {!isMobile && (
        <div
          style={{
            width: 280,
            borderRight: `1px solid ${C.border}`,
            background: "var(--surface)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            flexShrink: 0,
          }}
        >
          <div style={{ padding: 12, borderBottom: `1px solid ${C.border}`, position: "relative" }}>
            <Search
              size={14}
              color={C.muted}
              style={{ position: "absolute", left: 22, top: 22, pointerEvents: "none" }}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search equipment..."
              style={{
                width: "100%",
                padding: "8px 10px 8px 30px",
                background: "var(--control)",
                border: `1px solid ${C.border}`,
                borderRadius: 6,
                color: C.white,
                fontSize: 12,
                outline: "none",
                boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ flex: 1, overflowY: "auto", padding: 6 }}>
            {filteredItems.map((item) => {
              const active = (item.id || item.sku) === (currentItem.id || currentItem.sku);
              return (
                <div
                  key={item.id || item.sku}
                  onClick={() => {
                    setSelectedItem(item);
                    const newSeed = parseSkuSeed(item.sku);
                    if (newSeed) {
                      setSequenceConfig((prev) => ({
                        ...prev,
                        prefix: newSeed.prefix,
                        start: newSeed.start,
                        pad: newSeed.pad,
                      }));
                    }
                  }}
                  style={{
                    padding: "8px 10px",
                    borderRadius: 6,
                    marginBottom: 3,
                    background: active ? "rgba(215,25,32,0.15)" : "transparent",
                    border: `1px solid ${active ? C.red : "transparent"}`,
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    gap: 3,
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 600, color: C.white, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {item.name}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <span style={{ fontSize: 11, fontFamily: "'BR Inter', sans-serif", color: C.yellow }}>
                      {item.sku}
                    </span>
                    <CategoryTypeBadge category={item.category} name={item.name} compact />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Designer Canvas & Controls */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        {/* Template & Theme Controls Header */}
        <div
          style={{
            padding: "10px 16px",
            borderBottom: `1px solid ${C.border}`,
            background: "var(--surface)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          {/* Size groups: the five common sizes, the rest under "More sizes" */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, minWidth: 0 }}>
            <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12}}><input type="checkbox" checked={multiSize} onChange={e=>{setMultiSize(e.target.checked);setPickedSizes([templateId]);}}/> Select multiple sticker sizes</label>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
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
              {!multiSize&&<select
                value={MORE_TEMPLATE_IDS.includes(templateId) ? templateId : ""}
                onChange={(e) => {
                  if (e.target.value) setTemplateId(e.target.value);
                }}
                style={{ ...control, borderColor: MORE_TEMPLATE_IDS.includes(templateId) ? C.red : C.border }}
                aria-label="More sticker sizes"
              >
                <option value="">More sizes…</option>
                {MORE_TEMPLATE_IDS.map((id) => (
                  <option key={id} value={id}>
                    {TEMPLATES[id].name} ({TEMPLATES[id].size})
                  </option>
                ))}
              </select>}
              {multiSize&&MORE_TEMPLATE_IDS.map(id=><button key={id} type="button" aria-pressed={selectedSizes.includes(id)} style={chip(selectedSizes.includes(id))} onClick={()=>chooseSize(id)}>{TEMPLATES[id].name} · {TEMPLATES[id].w}×{TEMPLATES[id].h} mm</button>)}
              <span style={{ fontSize: 11, color: C.muted }}>★ suggested for this item</span>
              {mixed&&<span role="status" style={{fontSize:12,color:C.white}}>{selectedSizes.length} sizes selected · {totalQty} stickers ({qty} per size). Preview: {tpl.size}. Mixed sizes use the print queue; use A4/Letter or separate thermal stock. {blocked?"Turn off numbering and use at most 500 copies per size.":""}</span>}
            </div>

            {/* Everyday choices: colour, code, and the advanced toggle */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div role="radiogroup" aria-label="Sticker colour" style={{ display: "flex", gap: 4 }}>
                {STICKER_COLOURS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={theme === c.id}
                    onClick={() => setTheme(c.id)}
                    style={{ ...chip(theme === c.id), display: "inline-flex", alignItems: "center", gap: 6 }}
                  >
                    <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 3, background: c.swatch, border: "1px solid #888" }} />
                    {c.label}
                  </button>
                ))}
              </div>
              <select value={codeType} onChange={(e) => setCodeType(e.target.value)} style={control} aria-label="Code type">
                <option value="qr">QR code</option>
                <option value="barcode">Barcode</option>
                <option value="none">Text only</option>
              </select>
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                aria-expanded={showAdvanced}
                style={chip(showAdvanced)}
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
                <select value={fontScale} onChange={(e) => setFontScale(e.target.value)} style={control} title="Text size">
                  <option value="standard">Text: Standard</option>
                  <option value="large">Text: Large</option>
                  <option value="compact">Text: Compact</option>
                </select>
                <button
                  type="button"
                  onClick={() => setShowDielines(!showDielines)}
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
                  {showDielines ? <Eye size={13} /> : <EyeOff size={13} />}
                  <span>Guides</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Live Canvas Viewport */}
        <div
          style={{
            flex: 1,
            background: "var(--canvas)",
            backgroundImage: "radial-gradient(var(--dot) 1px, transparent 1px)",
            backgroundSize: "20px 20px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: 30,
            overflow: "auto",
            position: "relative",
          }}
        >
          {/* Sticker Preview Render with Smooth Scale */}
          <div
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: "center center",
              transition: "transform 0.15s ease-out",
              boxShadow: "0 25px 60px rgba(0,0,0,0.25)",
            }}
          >
            <StickerRender
              templateId={templateId}
              item={currentItem}
              scale={3.78}
              showDielines={showDielines}
              showCutMarks={showCutMarks}
              theme={theme}
              codeType={codeType}
              logoPlacement={logoPlacement}
              fontScale={fontScale}
              settings={settings}
            />
          </div>

          {/* Floating Zoom Bar */}
          <div
            style={{
              position: "absolute",
              bottom: 20,
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: "var(--surface)",
              backdropFilter: "blur(4px)",
              border: `1px solid ${C.border}`,
              padding: "4px 12px",
              borderRadius: 20,
            }}
          >
            <button
              onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))}
              style={{ background: "none", border: "none", color: C.white, cursor: "pointer", display: "flex", alignItems: "center" }}
              title="Zoom out"
            >
              <ZoomOut size={14} />
            </button>
            <span style={{ fontSize: 11, color: C.muted, minWidth: 40, textAlign: "center" }}>
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom((z) => Math.min(2.5, z + 0.2))}
              style={{ background: "none", border: "none", color: C.white, cursor: "pointer", display: "flex", alignItems: "center" }}
              title="Zoom in"
            >
              <ZoomIn size={14} />
            </button>
            <span style={{ color: C.border }}>|</span>
            <span style={{ fontSize: 11, color: C.white, fontWeight: 600 }}>
              {tpl.w} × {tpl.h} mm
            </span>
          </div>
        </div>

        {/* Bottom Sequencing & Action Bar */}
        <div
          style={{
            padding: "14px 20px",
            background: "var(--surface)",
            borderTop: `1px solid ${C.border}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 14,
          }}
        >
          {/* Quantity & Sequencing */}
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: C.muted, textTransform: "uppercase" }}>Quantity:</span>
              <div style={{ display: "flex", alignItems: "center" }}>
                <button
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
                  }}
                  title="Decrease quantity"
                >
                  <Minus size={14} />
                </button>
                <input
                  type="number"
                  min="1"
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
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
                  }}
                />
                <button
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
                  }}
                  title="Increase quantity"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            {/* Optional numbering for several copies */}
            {qty > 1 && (
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: C.muted, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={Boolean(sequenceConfig.enabled)}
                  onChange={(e) => setSequenceConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
                />
                <span>Number each copy</span>
                {sequenceConfig.enabled && (
                  <span style={{ color: C.yellow, fontWeight: 700 }}>
                    {makeSequencedSku(currentItem.sku, sequenceConfig, 0)} → {makeSequencedSku(currentItem.sku, sequenceConfig, qty - 1)}
                  </span>
                )}
              </label>
            )}
          </div>

          {/* Action Buttons */}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              onClick={handleInstantPrint}
              disabled={blocked}
              style={{
                padding: "10px 16px",
                background: "var(--tint-blue)",
                border: `1px solid color-mix(in srgb, ${C.blue} 33%, transparent)`,
                borderRadius: 8,
                color: C.blue,
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
              title="Print directly to roll label printer or single sheet without going to queue"
            >
              <Printer size={15} /> {mixed?`Queue ${totalQty} for printing`:`Print Now (${qty})`}
            </button>

            <button
              onClick={handleQueueStickers}
              disabled={blocked}
              style={{
                padding: "10px 22px",
                background: C.red,
                border: "none",
                borderRadius: 8,
                color: "#FFFFFF",
                fontSize: 13,
                fontWeight: 800,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 6,
                boxShadow: "0 4px 14px rgba(215,25,32,0.4)",
              }}
            >
              <Plus size={16} strokeWidth={2.5} /> Add {totalQty} to Print Queue
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default DesignerView;

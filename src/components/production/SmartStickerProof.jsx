import React, { useEffect, useRef, useState } from "react";
import { STICKER_LOGO } from "../../config/stickerLogo.js";
import { STICKER_FONT_FAMILY } from "../../config/fonts.js";
import { artworkTextFit } from "../../utils/layoutArtwork.js";
import { qrModuleCount } from "../../utils/codeGeometry.js";
import { brandingNumberAt, smartStickerLayout } from "../../utils/smartStickerLayout.js";
import { QrCodeSvg } from "../sticker/QrCodeSvg.jsx";
import {
  applySmartOverrides,
  deleteSmartPreset,
  exportSmartPresetsJson,
  importSmartPresetsJson,
  layerAdjustment,
  proofPresetList,
  saveSmartPreset,
  SMART_PROOF_STORE,
} from "../../utils/smartStickerEdits.js";
import { storeLoadChecked, storeSave } from "../../utils/storage.js";
import { SmartBatchProof } from "./SmartBatchProof.jsx";
import { smartProofArtwork, smartProofInset } from "../../utils/smartStickerPrintProof.js";

const designKey = (s) =>
  JSON.stringify([
    s.mode,
    s.shape,
    s.width,
    s.height,
    s.logo,
    Boolean(s.name.trim()),
    Boolean(s.sku.trim()),
    Boolean(s.qr.trim()),
    Boolean(s.text.trim()),
    Boolean(s.number.trim()),
  ]);

/** Isolated design proof: no queue writes, export, or print authorization. */
export function SmartStickerProof({ size, paper = "A4", rollDpi = null }) {
  const [mode, setMode] = useState("equipment");
  const [shape, setShape] = useState(size.shape);
  const [width, setWidth] = useState(String(size.w));
  const [height, setHeight] = useState(String(size.h));
  const [radius, setRadius] = useState(String(size.radius || 2));
  const [fontMm, setFontMm] = useState("5");
  const [logo, setLogo] = useState(true);
  const [name, setName] = useState("Sony FX5");
  const [sku, setSku] = useState("CAM-001");
  const [qr, setQr] = useState("CAM-001");
  const [text, setText] = useState("");
  const [number, setNumber] = useState("");
  const [sequence, setSequence] = useState(false);
  const [sequenceIndex, setSequenceIndex] = useState("0");
  const [manual, setManual] = useState({ key: "", overrides: {} });
  const [selected, setSelected] = useState("");
  const [editMessage, setEditMessage] = useState("");
  const [presetName, setPresetName] = useState("");
  const [loadedPreset, setLoadedPreset] = useState(null);
  const [presets, setPresets] = useState([]);
  const [importJson, setImportJson] = useState("");
  const [exportedJson, setExportedJson] = useState("");
  const [saving, setSaving] = useState(false);
  const [libraryReady, setLibraryReady] = useState(false);
  const drag = useRef(null);
  const settings = { mode, shape, width, height, radius, fontMm, logo, name, sku, qr, text, number, sequence };
  const key = designKey(settings);
  const overrides = manual.key === key ? manual.overrides : {};
  const insetFor = smartProofInset;
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = await storeLoadChecked(SMART_PROOF_STORE);
        if (!result.ok) throw Error(result.error);
        const list = proofPresetList(result.value);
        if (active) {
          setPresets(list);
          setLibraryReady(true);
        }
      } catch (e) {
        if (active) setEditMessage(e.message);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);
  let plan = null;
  let automatic = null;
  let error = "";
  try {
    const w = Number(width);
    const h = shape === "circle" ? w : Number(height);
    if (w < 10 || h < 8 || w > 120 || h > 100) throw Error("Proof range: 10–120 mm wide, 8–100 mm high.");
    const resolvedRadius = shape === "rounded" ? Number(radius) : 0;
    automatic = smartStickerLayout({
      w,
      h,
      shape,
      radius: resolvedRadius,
      inset: insetFor(h),
      logo,
      name,
      sku,
      qr,
      text,
      number: mode === "branding" && sequence ? brandingNumberAt(number, Number(sequenceIndex)) : number,
      mode,
    });
    plan = smartProofArtwork(
      {
        ...settings,
        number: mode === "branding" && sequence ? brandingNumberAt(number, Number(sequenceIndex)) : number,
      },
      overrides,
      { paper, rollDpi }
    );
  } catch (e) {
    error = e.message;
  }
  const scale = plan ? Math.min(5, 280 / plan.w, 220 / plan.h) : 1;
  const edit = (layer, patch, base = overrides) => {
    if (!automatic) return;
    try {
      const next = { ...base, [layer.id]: layerAdjustment(layer, patch) };
      applySmartOverrides(automatic, next, insetFor(automatic.h));
      setManual({ key, overrides: next });
      setEditMessage("");
    } catch (e) {
      setEditMessage(e.message);
    }
  };
  const savePreset = async (overwrite = false) => {
    if (!plan || !libraryReady || saving) return;
    setSaving(true);
    try {
      const read = await storeLoadChecked(SMART_PROOF_STORE);
      if (!read.ok) throw Error(read.error);
      const title = overwrite && loadedPreset ? loadedPreset.title : presetName.trim();
      const store = saveSmartPreset(read.value, {
        title,
        settings,
        overrides,
        overwrite,
        expectedVersion: overwrite && loadedPreset ? loadedPreset.version : null,
      });
      const result = await storeSave(SMART_PROOF_STORE, store);
      if (!result.ok) throw Error(result.error);
      setPresets(store.presets);
      const savedEntry = store.presets.find((p) => p.title.toLowerCase() === title.toLowerCase()) || null;
      setLoadedPreset(savedEntry ? { title: savedEntry.title, version: savedEntry.version } : null);
      if (!overwrite) setPresetName("");
      setEditMessage(overwrite ? `Updated "${title}" (v${savedEntry?.version ?? 1}).` : "Design preset saved.");
    } catch (e) {
      setEditMessage(e.message);
    } finally {
      setSaving(false);
    }
  };
  const removePreset = async (title) => {
    if (!libraryReady || saving || !title) return;
    setSaving(true);
    try {
      const read = await storeLoadChecked(SMART_PROOF_STORE);
      if (!read.ok) throw Error(read.error);
      const store = deleteSmartPreset(read.value, title);
      const result = await storeSave(SMART_PROOF_STORE, store);
      if (!result.ok) throw Error(result.error);
      setPresets(store.presets);
      if (loadedPreset?.title.toLowerCase() === title.toLowerCase()) setLoadedPreset(null);
      setEditMessage(`Deleted "${title}".`);
    } catch (e) {
      setEditMessage(e.message);
    } finally {
      setSaving(false);
    }
  };
  const importPresets = async (strategy = "skip") => {
    if (!libraryReady || saving) return;
    setSaving(true);
    try {
      const read = await storeLoadChecked(SMART_PROOF_STORE);
      if (!read.ok) throw Error(read.error);
      const { store, added, skipped } = importSmartPresetsJson(read.value, importJson, { strategy });
      const result = await storeSave(SMART_PROOF_STORE, store);
      if (!result.ok) throw Error(result.error);
      setPresets(store.presets);
      setImportJson("");
      setEditMessage(`Imported ${added} design(s), skipped ${skipped}.`);
    } catch (e) {
      setEditMessage(e.message);
    } finally {
      setSaving(false);
    }
  };
  const loadPreset = (title) => {
    const p = presets.find((entry) => entry.title === title);
    if (!p) return;
    const s = p.settings;
    setMode(s.mode);
    setShape(s.shape);
    setWidth(s.width);
    setHeight(s.height);
    setRadius(s.radius || "2");
    setFontMm(s.fontMm || "5");
    setLogo(s.logo);
    setName(s.name);
    setSku(s.sku);
    setQr(s.qr);
    setText(s.text);
    setNumber(s.number);
    setSequence(s.sequence);
    setSequenceIndex("0");
    setManual({ key: designKey(s), overrides: p.overrides });
    setLoadedPreset({ title: p.title, version: p.version ?? 1 });
    setSelected("");
    setEditMessage(`Loaded "${p.title}" (v${p.version ?? 1}).`);
  };
  const selectedLayer = plan?.layers.find((layer) => layer.id === selected);
  const minimum = paper === "Roll" ? (3 * 25.4) / (rollDpi > 0 ? rollDpi : 203) : 0.25;
  const warnings = [];
  const artwork = plan?.layers.map((layer) => {
    let child;
    if (layer.id === "logo") {
      child = (
        <img src={STICKER_LOGO} alt="Babin Rentals" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
      );
    } else if (layer.id === "qr") {
      const modules = qrModuleCount(layer.value, "M");
      if (!modules || layer.w / (modules + 8) < minimum) {
        warnings.push("QR is too dense for the selected media. Increase the size or shorten the payload.");
        child = "QR too small";
      } else {
        child = (
          <QrCodeSvg value={layer.value} size={layer.w * scale} margin={4} bgColor="#FFFFFF" errorCorrectionLevel="M" />
        );
      }
    } else {
      const targetFont = Number(fontMm);
      const fit = artworkTextFit(
        { ...layer, id: "caption", text: layer.value, fontMm: Number.isFinite(targetFont) ? targetFont : 5 },
        null
      );
      if (!fit.fits) warnings.push(layer.id + " does not fit. Increase the label size or shorten the text.");
      child = fit.fits ? (
        <span
          style={{
            fontSize: fit.size * scale,
            lineHeight: 1.12,
            whiteSpace: "pre",
            textAlign: "center",
            fontWeight: 700,
          }}
        >
          {fit.text}
        </span>
      ) : (
        <span style={{ fontSize: 10 }}>Text too long</span>
      );
    }
    return (
      <div
        key={layer.id}
        data-smart-layer={layer.id}
        role="button"
        tabIndex={0}
        aria-label={"Select " + layer.id + " layer"}
        aria-pressed={selected === layer.id}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setSelected(layer.id);
          }
          const step = e.shiftKey ? 2 : 0.5;
          const steps = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
          if (steps[e.key]) {
            e.preventDefault();
            edit(layer, { x: layer.x + steps[e.key][0], y: layer.y + steps[e.key][1] });
          }
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          setSelected(layer.id);
          drag.current = { pointer: e.pointerId, layer, x: e.clientX, y: e.clientY, scale, overrides };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.pointer !== e.pointerId || d.layer.id !== layer.id) return;
          edit(
            d.layer,
            { x: d.layer.x + (e.clientX - d.x) / d.scale, y: d.layer.y + (e.clientY - d.y) / d.scale },
            d.overrides
          );
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        style={{
          position: "absolute",
          left: layer.x * scale,
          top: layer.y * scale,
          width: layer.w * scale,
          height: layer.h * scale,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          cursor: "move",
          touchAction: "none",
          userSelect: "none",
          outline: selected === layer.id ? "1px dashed #5678b0" : "none",
          outlineOffset: -1,
        }}
      >
        {child}
      </div>
    );
  });
  return (
    <section className="prod-stack" aria-label="Smart sticker design proof">
      <h4 className="ui-card-title">Smart layout and branding proof</h4>
      <p className="prod-note">
        Design preview only. Save reusable local proof presets; custom printing is not enabled here.
      </p>
      <label>
        Smart design mode
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="equipment">Equipment</option>
          <option value="branding">Branding / Logo only</option>
        </select>
      </label>
      <label>
        Smart shape
        <select value={shape} onChange={(e) => setShape(e.target.value)}>
          <option value="rect">Rectangle / square</option>
          <option value="rounded">Rounded rectangle</option>
          <option value="circle">Circle</option>
          <option value="oval">Oval</option>
        </select>
      </label>
      {shape === "rounded" && (
        <label>
          Corner radius (mm)
          <input
            type="number"
            min="0.1"
            max="2"
            step="0.1"
            value={radius}
            onChange={(e) => setRadius(e.target.value)}
          />
        </label>
      )}
      <label>
        Font target (mm)
        <input type="number" min="2" max="12" step="0.5" value={fontMm} onChange={(e) => setFontMm(e.target.value)} />
      </label>
      <div className="prod-row" style={{ flexWrap: "wrap" }}>
        {[
          [20, 10],
          [40, 40],
          [50, 20],
          [100, 40],
        ].map(([w, h]) => (
          <button
            className="ui-btn ui-btn--secondary ui-btn--sm"
            key={w + "x" + h}
            type="button"
            onClick={() => {
              setShape("rect");
              setWidth(String(w));
              setHeight(String(h));
            }}
          >
            {w} × {h} mm
          </button>
        ))}
      </div>
      <label>
        {shape === "circle" ? "Proof D (mm)" : "Proof W (mm)"}
        <input type="number" min="10" max="120" step="0.1" value={width} onChange={(e) => setWidth(e.target.value)} />
      </label>
      {shape !== "circle" && (
        <label>
          Proof H (mm)
          <input
            type="number"
            min="8"
            max="100"
            step="0.1"
            value={height}
            onChange={(e) => setHeight(e.target.value)}
          />
        </label>
      )}
      <label>
        <input type="checkbox" checked={logo} onChange={(e) => setLogo(e.target.checked)} /> Show full Babin Rentals
        logo
      </label>
      {mode === "equipment" ? (
        <>
          <label>
            Equipment name
            <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            SKU
            <input value={sku} maxLength={80} onChange={(e) => setSku(e.target.value)} />
          </label>
          <label>
            QR sample payload
            <input value={qr} maxLength={250} onChange={(e) => setQr(e.target.value)} />
          </label>
          <p className="prod-note">
            Clear a field to remove it and reflow the remaining elements. Use synthetic values only.
          </p>
        </>
      ) : (
        <>
          <label>
            Optional text
            <input value={text} maxLength={120} onChange={(e) => setText(e.target.value)} />
          </label>
          <label>
            Optional number
            <input value={number} maxLength={80} onChange={(e) => setNumber(e.target.value)} />
          </label>
          <label>
            <input type="checkbox" checked={sequence} onChange={(e) => setSequence(e.target.checked)} /> Sequential
            numbering preview
          </label>
          {sequence && (
            <label>
              Sequence offset (0 = first label)
              <input
                type="number"
                min="0"
                max="499"
                step="1"
                value={sequenceIndex}
                onChange={(e) => setSequenceIndex(e.target.value)}
              />
            </label>
          )}
        </>
      )}
      {error && <p role="status">{error}</p>}
      {plan && (
        <div
          style={{
            position: "relative",
            width: plan.w * scale,
            height: plan.h * scale,
            background: "#fff",
            color: "#000",
            borderRadius: shape === "circle" || shape === "oval" ? "50%" : plan.radius * scale,
            boxShadow: "0 0 0 1px #777",
            fontFamily: STICKER_FONT_FAMILY,
            overflow: "hidden",
          }}
        >
          {artwork}
        </div>
      )}
      {plan && (
        <div className="prod-stack">
          <label>
            Selected layer
            <select value={selectedLayer?.id ?? ""} onChange={(e) => setSelected(e.target.value)}>
              <option value="">Choose a layer</option>
              {plan.layers.map((layer) => (
                <option key={layer.id} value={layer.id}>
                  {layer.id}
                </option>
              ))}
            </select>
          </label>
          {selectedLayer && (
            <div className="prod-fields">
              {["x", "y", "w", "h"].map((field) => (
                <label key={field}>
                  {{ x: "Left", y: "Top", w: "Width", h: "Height" }[field]} (mm)
                  <input
                    type="number"
                    step="0.1"
                    key={selectedLayer.id + field + selectedLayer[field]}
                    defaultValue={Number(selectedLayer[field].toFixed(2))}
                    onBlur={(e) => {
                      if (e.target.value.trim()) edit(selectedLayer, { [field]: Number(e.target.value) });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                  />
                </label>
              ))}
            </div>
          )}
          <button
            className="ui-btn ui-btn--secondary ui-btn--sm"
            type="button"
            onClick={() => {
              setManual({ key, overrides: {} });
              setEditMessage("");
            }}
          >
            Reset automatic layout
          </button>
          <p className="prod-note">
            Drag a layer or use the arrow keys to move it. Change its dimensions and press Enter to resize.
          </p>
        </div>
      )}
      <div className="prod-stack">
        <label>
          Saved proof designs
          <select value="" onChange={(e) => loadPreset(e.target.value)} disabled={!libraryReady || saving}>
            <option value="">Load a design</option>
            {presets.map((p) => (
              <option key={p.title} value={p.title}>
                {p.title} (v{p.version ?? 1})
              </option>
            ))}
          </select>
        </label>
        <label>
          New design name
          <input maxLength={80} value={presetName} onChange={(e) => setPresetName(e.target.value)} />
        </label>
        <div className="prod-row" style={{ flexWrap: "wrap" }}>
          <button
            className="ui-btn ui-btn--secondary ui-btn--sm"
            type="button"
            disabled={!plan || !libraryReady || saving || !presetName.trim()}
            onClick={() => savePreset(false)}
          >
            Save as new design
          </button>
          {loadedPreset && (
            <>
              <button
                className="ui-btn ui-btn--secondary ui-btn--sm"
                type="button"
                disabled={!plan || !libraryReady || saving}
                onClick={() => savePreset(true)}
              >
                Update {loadedPreset.title}
              </button>
              <button
                className="ui-btn ui-btn--secondary ui-btn--sm"
                type="button"
                disabled={!libraryReady || saving}
                onClick={() => removePreset(loadedPreset.title)}
              >
                Delete
              </button>
            </>
          )}
        </div>
        <div className="prod-row" style={{ flexWrap: "wrap" }}>
          <button
            className="ui-btn ui-btn--secondary ui-btn--sm"
            type="button"
            disabled={!libraryReady || !presets.length}
            onClick={() => {
              try {
                setExportedJson(exportSmartPresetsJson(presets));
                setEditMessage("Copied smart design JSON.");
              } catch (e) {
                setEditMessage(e.message);
              }
            }}
          >
            Backup designs JSON
          </button>
          <button
            className="ui-btn ui-btn--secondary ui-btn--sm"
            type="button"
            disabled={!libraryReady || saving || !importJson.trim()}
            onClick={() => importPresets("skip")}
          >
            Import (skip duplicates)
          </button>
          <button
            className="ui-btn ui-btn--secondary ui-btn--sm"
            type="button"
            disabled={!libraryReady || saving || !importJson.trim()}
            onClick={() => importPresets("rename")}
          >
            Import (rename duplicates)
          </button>
        </div>
        {exportedJson && (
          <label>
            Backup design library JSON
            <textarea style={{ width: "100%", boxSizing: "border-box" }} readOnly rows={4} value={exportedJson} />
          </label>
        )}
        <label>
          Import design library JSON
          <textarea
            style={{ width: "100%", boxSizing: "border-box" }}
            rows={3}
            value={importJson}
            onChange={(e) => setImportJson(e.target.value)}
            placeholder="Paste backed-up babin.smart-proof.v1 JSON"
          />
        </label>
        <p className="prod-note">
          Local preview presets only. Use synthetic equipment identifiers; corrupt storage is never silently
          overwritten.
        </p>
      </div>
      {editMessage && <p role="status">{editMessage}</p>}
      {warnings.length > 0 && <p role="status">{warnings.join(" ")}</p>}
      <SmartBatchProof
        settings={settings}
        overrides={overrides}
        canAdd={Boolean(plan)}
        paper={paper}
        rollDpi={rollDpi}
      />
    </section>
  );
}

import React, { useState } from "react";
import { STICKER_LOGO } from "../../config/stickerLogo.js";
import { STICKER_FONT_FAMILY } from "../../config/fonts.js";
import { artworkTextFit } from "../../utils/layoutArtwork.js";
import { qrModuleCount } from "../../utils/codeGeometry.js";
import { brandingNumberAt, smartStickerLayout } from "../../utils/smartStickerLayout.js";
import { QrCodeSvg } from "../sticker/QrCodeSvg.jsx";

/** Isolated design proof: no queue writes, export, or print authorization. */
export function SmartStickerProof({ size, paper = "A4", rollDpi = null }) {
  const [mode, setMode] = useState("equipment");
  const [shape, setShape] = useState(size.shape);
  const [width, setWidth] = useState(String(size.w));
  const [height, setHeight] = useState(String(size.h));
  const [logo, setLogo] = useState(true);
  const [name, setName] = useState("Sony FX5");
  const [sku, setSku] = useState("CAM-001");
  const [qr, setQr] = useState("CAM-001");
  const [text, setText] = useState("");
  const [number, setNumber] = useState("");
  const [sequence, setSequence] = useState(false);
  const [sequenceIndex, setSequenceIndex] = useState("0");
  let plan = null;
  let error = "";
  try {
    const w = Number(width);
    const h = shape === "circle" ? w : Number(height);
    if (w < 10 || h < 8 || w > 120 || h > 100) throw Error("Proof range: 10–120 mm wide, 8–100 mm high.");
    plan = smartStickerLayout({
      w,
      h,
      shape,
      radius: shape === "rounded" ? Math.min(2, w / 2, h / 2) : 0,
      inset: h <= 15 ? 1 : h <= 30 ? 2.5 : 4,
      logo,
      name,
      sku,
      qr,
      text,
      number: mode === "branding" && sequence ? brandingNumberAt(number, Number(sequenceIndex)) : number,
      mode,
    });
  } catch (e) {
    error = e.message;
  }
  const scale = plan ? Math.min(5, 280 / plan.w, 220 / plan.h) : 1;
  const minimum = paper === "Roll" ? (3 * 25.4) / (rollDpi > 0 ? rollDpi : 203) : 0.25;
  const warnings = [];
  const artwork = plan?.layers.map((layer) => {
    let child;
    if (layer.id === "logo") {
      child = <img src={STICKER_LOGO} alt="Babin Rentals" style={{ width: "100%", height: "100%", objectFit: "contain" }} />;
    } else if (layer.id === "qr") {
      const modules = qrModuleCount(layer.value, "M");
      if (!modules || layer.w / (modules + 8) < minimum) {
        warnings.push("QR is too dense for the selected media. Increase the size or shorten the payload.");
        child = "QR too small";
      } else {
        child = <QrCodeSvg value={layer.value} size={layer.w * scale} margin={4} bgColor="#FFFFFF" errorCorrectionLevel="M" />;
      }
    } else {
      const fit = artworkTextFit({ ...layer, id: "caption", text: layer.value, fontMm: 5 }, null);
      if (!fit.fits) warnings.push(layer.id + " does not fit. Increase the label size or shorten the text.");
      child = fit.fits ? (
        <span style={{ fontSize: fit.size * scale, lineHeight: 1.12, whiteSpace: "pre", textAlign: "center", fontWeight: 700 }}>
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
        }}
      >
        {child}
      </div>
    );
  });
  return (
    <section className="prod-stack" aria-label="Smart sticker design proof">
      <h4 className="ui-card-title">Smart layout and branding proof</h4>
      <p className="prod-note">Design preview only. Custom printing and saved designs are not enabled here.</p>
      <label>
        Design
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="equipment">Equipment</option>
          <option value="branding">Branding / Logo only</option>
        </select>
      </label>
      <label>
        Shape
        <select value={shape} onChange={(e) => setShape(e.target.value)}>
          <option value="rect">Rectangle / square</option>
          <option value="rounded">Rounded rectangle</option>
          <option value="circle">Circle</option>
          <option value="oval">Oval</option>
        </select>
      </label>
      <div>
        {[[20, 10], [40, 40], [50, 20], [100, 40]].map(([w, h]) => (
          <button key={w + "x" + h} type="button" onClick={() => {
            setShape("rect");
            setWidth(String(w));
            setHeight(String(h));
          }}>{w} × {h} mm</button>
        ))}
      </div>
      <label>
        {shape === "circle" ? "Diameter (mm)" : "Width (mm)"}
        <input type="number" min="10" max="120" step="0.1" value={width} onChange={(e) => setWidth(e.target.value)} />
      </label>
      {shape !== "circle" && (
        <label>
          Height (mm)
          <input type="number" min="8" max="100" step="0.1" value={height} onChange={(e) => setHeight(e.target.value)} />
        </label>
      )}
      <label>
        <input type="checkbox" checked={logo} onChange={(e) => setLogo(e.target.checked)} /> Show full Babin Rentals logo
      </label>
      {mode === "equipment" ? (
        <>
          <label>Equipment name<input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
          <label>SKU<input value={sku} maxLength={80} onChange={(e) => setSku(e.target.value)} /></label>
          <label>QR sample payload<input value={qr} maxLength={250} onChange={(e) => setQr(e.target.value)} /></label>
          <p className="prod-note">Clear a field to remove it and reflow the remaining elements. Use synthetic values only.</p>
        </>
      ) : (
        <>
          <label>Optional text<input value={text} maxLength={120} onChange={(e) => setText(e.target.value)} /></label>
          <label>Optional number<input value={number} maxLength={80} onChange={(e) => setNumber(e.target.value)} /></label>
          <label>
            <input type="checkbox" checked={sequence} onChange={(e) => setSequence(e.target.checked)} /> Sequential numbering preview
          </label>
          {sequence && (
            <label>
              Sequence offset (0 = first label)
              <input type="number" min="0" max="499" step="1" value={sequenceIndex} onChange={(e) => setSequenceIndex(e.target.value)} />
            </label>
          )}
        </>
      )}
      {error && <p role="status">{error}</p>}
      {plan && (
        <div style={{
          position: "relative",
          width: plan.w * scale,
          height: plan.h * scale,
          background: "#fff",
          color: "#000",
          borderRadius: shape === "circle" || shape === "oval" ? "50%" : plan.radius * scale,
          boxShadow: "0 0 0 1px #777",
          fontFamily: STICKER_FONT_FAMILY,
          overflow: "hidden",
        }}>
          {artwork}
        </div>
      )}
      {warnings.length > 0 && <p role="status">{warnings.join(" ")}</p>}
    </section>
  );
}

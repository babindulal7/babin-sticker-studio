import React, { useState } from "react";
import { C } from "../../config/tokens.js";
import { Modal } from "../common/Modal.jsx";
import { customGeometryFor, parseCustomTemplate } from "../../utils/customTemplate.js";

const SHAPES = [
  { id: "rect", label: "Rectangle" },
  { id: "square", label: "Square" },
  { id: "rounded", label: "Rounded rectangle" },
  { id: "circle", label: "Circle" },
  { id: "oval", label: "Oval" },
];

const fieldStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "6px 10px",
  background: "var(--surface2)",
  color: C.white,
  border: `1px solid ${C.border}`,
  borderRadius: 6,
  fontSize: 13,
};

const buttonStyle = {
  padding: "7px 14px",
  background: "none",
  border: `1px solid ${C.border}`,
  borderRadius: 6,
  color: C.white,
  cursor: "pointer",
  fontSize: 13,
};

// The starting values for an existing custom size, so editing it shows what it is.
function startingValues(initialId) {
  const geometry = parseCustomTemplate(initialId);
  if (!geometry) return { shape: "rect", a: "", b: "", r: "" };
  if (geometry.shape === "circle") return { shape: "circle", a: String(geometry.w), b: "", r: "" };
  if (geometry.shape === "rect" && geometry.w === geometry.h) {
    return { shape: "square", a: String(geometry.w), b: "", r: "" };
  }
  return { shape: geometry.shape, a: String(geometry.w), b: String(geometry.h), r: String(geometry.radius || "") };
}

/** A small dimensioned drawing of the size, to scale. */
function SizePreview({ shape, w, h, radius = 0 }) {
  const box = 160;
  const scale = Math.min(box / w, box / h);
  const drawW = w * scale;
  const drawH = h * scale;
  return (
    <svg
      role="img"
      aria-label={`Preview: ${w} by ${h} mm`}
      width={drawW + 10}
      height={drawH + 10}
      viewBox={`-5 -5 ${drawW + 10} ${drawH + 10}`}
      style={{ maxWidth: "100%", display: "block", margin: "0 auto" }}
    >
      {shape === "circle" && (
        <circle cx={drawW / 2} cy={drawH / 2} r={drawW / 2} fill="#FFFFFF" stroke="#333" strokeWidth={1} />
      )}
      {shape === "oval" && (
        <ellipse
          cx={drawW / 2}
          cy={drawH / 2}
          rx={drawW / 2}
          ry={drawH / 2}
          fill="#FFFFFF"
          stroke="#333"
          strokeWidth={1}
        />
      )}
      {shape === "rect" && (
        <rect x={0} y={0} width={drawW} height={drawH} fill="#FFFFFF" stroke="#333" strokeWidth={1} />
      )}
      {shape === "rounded" && (
        <rect
          x={0}
          y={0}
          width={drawW}
          height={drawH}
          rx={radius * scale}
          fill="#FFFFFF"
          stroke="#333"
          strokeWidth={1}
        />
      )}
    </svg>
  );
}

/**
 * Adds or edits one custom size. onSave receives the custom size's identifier, already checked. It is preview-only
 * until its output is approved, so the row can show it but not queue it.
 */
export function CustomSizeEditor({ initialId = null, onClose, onSave }) {
  const [values, setValues] = useState(() => startingValues(initialId));
  // onSave returns a message when the size cannot be kept (for example, it is already on the row). It shows here.
  const [saveError, setSaveError] = useState("");
  const { shape } = values;
  const set = (patch) => {
    setSaveError("");
    setValues((prev) => ({ ...prev, ...patch }));
  };

  const single = shape === "square" || shape === "circle";
  const geomShape = shape === "square" ? "rect" : shape;
  const result = customGeometryFor({
    shape: geomShape,
    w: values.a,
    h: single ? values.a : values.b,
    radius: shape === "rounded" ? values.r : 0,
  });
  const previewW = result.ok ? result.geometry.w : Number(values.a) || 0;
  const previewH = result.ok ? result.geometry.h : single ? Number(values.a) || 0 : Number(values.b) || 0;

  const save = () => {
    if (!result.ok) return;
    const message = onSave(result.id);
    if (message) setSaveError(message);
  };

  const label = (text) => (
    <span style={{ fontSize: 12, color: C.muted, display: "block", marginBottom: 4 }}>{text}</span>
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={initialId ? "Edit custom size" : "Add custom size"}
      description="Custom sizes are preview-only for now: you can see them on a row, but not queue them for printing."
      size="md"
      footer={
        <>
          <button type="button" onClick={onClose} style={buttonStyle}>
            Cancel
          </button>
          <button
            type="button"
            disabled={!result.ok}
            onClick={save}
            data-testid="save-custom-size"
            style={{
              ...buttonStyle,
              background: result.ok ? C.red || "var(--red)" : "var(--control)",
              borderColor: "transparent",
              fontWeight: 700,
              opacity: result.ok ? 1 : 0.6,
              cursor: result.ok ? "pointer" : "not-allowed",
            }}
          >
            {initialId ? "Save size" : "Add size"}
          </button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 12 }}>
        <div>
          {label("Shape")}
          <select
            aria-label="Custom shape"
            value={shape}
            onChange={(e) => set({ shape: e.target.value })}
            style={fieldStyle}
          >
            {SHAPES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            {label(shape === "circle" ? "Diameter (mm)" : shape === "square" ? "Side (mm)" : "Width (mm)")}
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              aria-label={shape === "circle" ? "Diameter in mm" : shape === "square" ? "Side in mm" : "Width in mm"}
              value={values.a}
              onChange={(e) => set({ a: e.target.value })}
              style={fieldStyle}
            />
          </div>
          {!single && (
            <div>
              {label("Height (mm)")}
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                aria-label="Height in mm"
                value={values.b}
                onChange={(e) => set({ b: e.target.value })}
                style={fieldStyle}
              />
            </div>
          )}
          {shape === "rounded" && (
            <div>
              {label("Corner radius (mm)")}
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                aria-label="Corner radius in mm"
                value={values.r}
                onChange={(e) => set({ r: e.target.value })}
                style={fieldStyle}
              />
            </div>
          )}
        </div>

        <div style={{ fontSize: 12, color: C.muted }}>Widths 45–120 mm, heights 25–100 mm, steps of 0.1 mm.</div>

        {result.ok ? (
          <div style={{ fontSize: 12, color: C.green }}>
            {result.geometry.size} · {result.geometry.shape}
          </div>
        ) : (
          values.a !== "" && (
            <ul role="alert" style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: C.red || "var(--red)" }}>
              {result.errors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )
        )}

        {saveError && (
          <p role="alert" style={{ margin: 0, fontSize: 12, color: C.red || "var(--red)" }}>
            {saveError}
          </p>
        )}

        {previewW > 0 && previewH > 0 && (
          <SizePreview
            shape={geomShape}
            w={previewW}
            h={previewH}
            radius={result.ok && result.geometry.shape === "rounded" ? result.geometry.radius : 0}
          />
        )}
      </div>
    </Modal>
  );
}

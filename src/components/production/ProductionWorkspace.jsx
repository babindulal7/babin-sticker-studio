import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { RowDensityControl, useRowDensity } from "../common/RowDensityControl.jsx";
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Lock,
  ListChecks,
  LayoutDashboard,
  MapPin,
  PackageSearch,
  PenTool,
  Printer,
  Redo2,
  RefreshCw,
  Ruler,
  ScanLine,
  Scissors,
  ShieldCheck,
  Undo2,
} from "lucide-react";
import { STICKER_LOGO } from "../../config/stickerLogo.js";
import { useJobHistory } from "../print/useJobHistory.js";
import { dashboardState, productionCounts } from "../../utils/productionCounts.js";
import { labelLifecycles, findByScan, scanRecordDrafts } from "../../utils/labelLifecycle.js";
import { buildAssetIndex } from "../../utils/assetIdentity.js";
import { CustomGeometryProof } from "./CustomGeometryProof.jsx";
import { LEGACY_PROOF_CANDIDATES } from "../../utils/legacyGeometryReference.js";
import { validateCustomSize, codeSizeCheck, safeAreaMm, geometryProofSupports } from "../../utils/customDimensions.js";
import { ASSUMED_ROLL_DPI } from "../../utils/jobPlanner.js";
import { estimateCost, formatNpr, lowStockWarnings } from "../../utils/costCalculator.js";
import { PlacementEditor } from "./PlacementEditor.jsx";
import { LayoutLibrary } from "./LayoutLibrary.jsx";
import { LayoutArtwork } from "./LayoutArtwork.jsx";
import { ARTWORK_TEMPLATE, artworkItemSupported, artworkPlan } from "../../utils/layoutArtwork.js";
import {
  DEFAULT_LAYOUT_DRAFT,
  DRAFT_SIZE,
  adjustDraftCode,
  boundDraftText,
  draftText,
  editDraftText,
  moveDraftElement,
  resizeDraftElement,
  setDraftLock,
} from "../../utils/layoutDraft.js";
import { Button, EmptyState, Field, InlineAlert, Skeleton, StatusChip } from "../common/index.js";

// Production workspace: one page, six tools. Errors are inline (InlineAlert, role="alert") and each tool
// keeps at most one alert, so the page's alerts never stack. Success notes stay role="status".
// The tool selection is remembered for the browser session only (sessionStorage), never in saved data.

const TOOLS = [
  ["overview", "Overview", LayoutDashboard],
  ["verify", "Verify / lookup", ScanLine],
  ["size", "Dimensions", Ruler],
  ["cost", "Costs", Calculator],
  ["placement", "Placement", MapPin],
  ["layout", "Layout draft", PenTool],
];
const TOOL_KEY = "bsa.ui.production";

function readStoredTool() {
  try {
    if (typeof window === "undefined") return "overview";
    const saved = window.sessionStorage.getItem(TOOL_KEY);
    return TOOLS.some(([id]) => id === saved) ? saved : "overview";
  } catch {
    return "overview";
  }
}

// Tile tone per recorded stage: failures red, reprints amber, verified and applied green, the rest grey.
const TILE = {
  queued: { label: "Recorded queued", tone: "gray", icon: ListChecks },
  failed: { label: "Print failed", tone: "red", icon: AlertTriangle },
  inPrint: { label: "In print", tone: "gray", icon: Printer },
  printed: { label: "Printed", tone: "gray", icon: Printer },
  cut: { label: "Cut confirmed", tone: "gray", icon: Scissors },
  verified: { label: "Verified", tone: "green", icon: CheckCircle2 },
  applied: { label: "Applied", tone: "green", icon: ShieldCheck },
  awaitingReprint: { label: "Awaiting reprint", tone: "amber", icon: RefreshCw },
};

// Tone for each label status in the Verify lookup. Status is shown as a chip: icon, word and tone.
const LABEL_TONE = {
  applied: "green",
  verified: "green",
  printed: "blue",
  cut: "blue",
  spoiled: "red",
  failed: "red",
};

const NOT_FOUND_TEXT = {
  clash: "More than one library item uses this asset tag. Resolve the duplicate in the Library first.",
  no_label: "This item is in the library, but no printed label uses this asset tag yet.",
  not_in_inventory: "No library item or printed label uses this asset tag.",
};

const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const numeric = (v) => (String(v).trim() === "" ? NaN : Number(v));
const filled = (v) => String(v).trim() !== "";

// `error` is a message for this one field (linked to the input by Field). `invalid` and `describedBy` link
// the field to a list alert shared by a whole tool.
function NumberField({ label, value, onChange, step = "1", invalid = false, describedBy, error }) {
  return (
    <Field label={label} error={error}>
      <input
        className="ui-input"
        type="number"
        step={step}
        value={value}
        aria-invalid={invalid ? "true" : undefined}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

// A list of problems in one inline alert (tone "error" is role="alert"; "warn" and "info" are status).
function Problems({ messages = [], id, tone = "error" }) {
  if (!messages.length) return null;
  return (
    <InlineAlert id={id} tone={tone}>
      <ul className="prod-list">
        {messages.map((m, i) => (
          <li key={i}>{m}</li>
        ))}
      </ul>
    </InlineAlert>
  );
}

function Dimensions({ rollDpi = null }) {
  const [w, W] = useState("70"),
    [h, H] = useState("30"),
    [shape, Shape] = useState("rect"),
    [radius, R] = useState("3"),
    [code, Code] = useState(""),
    [paper, Paper] = useState("A4");
  const [mixed, Mixed] = useState(true),
    [cut, Cut] = useState(false);
  const alertId = useId();
  const size = validateCustomSize({ w, h, shape, radius: shape === "rounded" ? radius : 0 });
  // A roll is checked at the resolution of the roll stock loaded now; a stock that sets none is checked at 203 dpi.
  const check =
    size.ok && code.trim()
      ? codeSizeCheck({
          ...size.size,
          text: code,
          paperSize: paper,
          dpi: paper === "Roll" ? (rollDpi ?? ASSUMED_ROLL_DPI) : null,
        })
      : null;
  const safe = size.ok ? safeAreaMm(size.size) : null;
  const errors = size.errors || [];
  const linked = errors.length > 0 ? alertId : undefined;
  const invalid = errors.length > 0;
  return (
    <section className="ui-card ui-card--pad prod-stack">
      <div className="prod-stack">
        <h3 className="ui-card-title">Custom size check</h3>
        <p className="prod-note">Draft preflight and geometry proof. Custom printing/export remains disabled.</p>
      </div>
      <div className="prod-split">
        <div className="prod-stack prod-split-controls" data-testid="dimensions-controls">
          <div className="prod-stack" data-testid="legacy-geometry-proofs">
            <h4 className="ui-card-title">Verified legacy size references</h4>
            <p className="prod-note">
              Load original dimensions into the read-only proof. Current rendering and safe-area rules apply; these are
              not enabled for production printing.
            </p>
            <div className="prod-row">
              {LEGACY_PROOF_CANDIDATES.map((t) => (
                <Button
                  key={t.oldId}
                  variant="secondary"
                  onClick={() => {
                    W(String(t.w));
                    H(String(t.h));
                    Shape("rect");
                    R("0");
                  }}
                >
                  {t.w} × {t.h} mm
                </Button>
              ))}
            </div>
          </div>
          <div className="prod-fields">
            <NumberField
              label="Width (mm)"
              value={w}
              onChange={W}
              step=".5"
              invalid={invalid}
              describedBy={linked}
              error={Number.isFinite(numeric(w)) ? undefined : "Enter a width in mm."}
            />
            <NumberField
              label="Height (mm)"
              value={h}
              onChange={H}
              step=".5"
              invalid={invalid}
              describedBy={linked}
              error={Number.isFinite(numeric(h)) ? undefined : "Enter a height in mm."}
            />
            <Field label="Shape">
              <select aria-label="Shape" className="ui-select" value={shape} onChange={(e) => Shape(e.target.value)}>
                <option value="rect">Rectangle</option>
                <option value="rounded">Rounded</option>
                <option value="cable">Cable flag</option>
              </select>
            </Field>
            {shape === "rounded" && (
              <NumberField
                label="Radius (mm)"
                value={radius}
                onChange={R}
                step=".5"
                invalid={invalid}
                describedBy={linked}
                error={Number.isFinite(numeric(radius)) ? undefined : "Enter a radius in mm."}
              />
            )}
            <Field label="Paper">
              <select aria-label="Paper" className="ui-select" value={paper} onChange={(e) => Paper(e.target.value)}>
                <option>A4</option>
                <option>A3</option>
                <option>Letter</option>
                <option>Roll</option>
              </select>
            </Field>
            <Field label="Actual asset tag">
              <input className="ui-input" value={code} onChange={(e) => Code(e.target.value)} maxLength={118} />
            </Field>
          </div>
          {paper !== "Roll" && (
            <div className="prod-stack">
              <label className="ui-check">
                <input type="checkbox" checked={mixed} onChange={(e) => Mixed(e.target.checked)} />
                <span>Mix with standard 51 × 25 mm label</span>
              </label>
              <label className="ui-check">
                <input type="checkbox" checked={cut} onChange={(e) => Cut(e.target.checked)} />
                <span>Reserve vinyl cutter marks</span>
              </label>
            </div>
          )}
        </div>
        <div className="prod-stack" data-testid="dimensions-preview">
          <Problems id={alertId} messages={errors} />
          {safe && (
            <p className="prod-result">
              Safe area: {safe.w.toFixed(1)} × {safe.h.toFixed(1)} mm
            </p>
          )}
          {check && (
            <div className="prod-row">
              <p className="prod-result">QR module: {check.moduleMm.toFixed(3)} mm</p>
              <StatusChip tone={check.ok ? "green" : "red"}>
                {check.ok ? "Size check passed" : "Size check failed"}
              </StatusChip>
            </div>
          )}
          {check && <Problems messages={check.warnings} tone="warn" />}
          {check && paper === "Roll" && (
            <p className="prod-note" data-testid="roll-check-basis">
              {rollDpi
                ? `Checked at ${rollDpi} dpi, the resolution of the loaded roll stock.`
                : `Checked at ${ASSUMED_ROLL_DPI} dpi, the default: no loaded roll stock sets a resolution.`}
            </p>
          )}
          {size.ok && geometryProofSupports(size.size.shape) && (
            <CustomGeometryProof size={size.size} paper={paper} mixed={mixed} cut={cut} rollDpi={rollDpi} />
          )}
          {size.ok && !geometryProofSupports(size.size.shape) && (
            <InlineAlert tone="info">
              Cable flag preview is not available yet. Only rectangles and rounded rectangles have a geometry proof.
            </InlineAlert>
          )}
        </div>
      </div>
    </section>
  );
}

function Costs() {
  const [labels, L] = useState(""),
    [per, P] = useState(""),
    [pack, Q] = useState(""),
    [price, S] = useState(""),
    [kind, K] = useState("sheet"),
    [stock, T] = useState(""),
    [reorder, R] = useState("");
  const alertId = useId();
  const estimate = estimateCost({
    labelsRequested: numeric(labels),
    media: {
      id: "session-estimate",
      name: "Entered label stock",
      kind,
      labelsPerUnit: numeric(per),
      unitsPerPack: numeric(pack),
      packPriceNpr: numeric(price),
    },
  });
  const stockValid = [stock, reorder].every((v) => v.trim() !== "" && Number.isInteger(Number(v)) && Number(v) >= 0);
  const warnings = stockValid
    ? lowStockWarnings([
        {
          id: "session-estimate",
          name: "Entered stock",
          kind,
          onHandUnits: Number(stock),
          reorderLevelUnits: Number(reorder),
        },
      ])
    : [];
  // Problems only appear once something has been typed: an untouched form is not an error.
  const touched = [labels, per, pack, price, stock, reorder].some(filled);
  const problems = touched && !estimate.ok ? estimate.errors || [] : [];
  const linked = problems.length > 0 ? alertId : undefined;
  const badValue = (v) => problems.length > 0 && filled(v) && !Number.isFinite(numeric(v));
  return (
    <section className="ui-card ui-card--pad prod-stack">
      <div className="prod-stack">
        <h3 className="ui-card-title">Cost and stock estimate</h3>
        <p className="prod-note">
          Entered stock only; no purchases, saved inventory or deductions. Default 5% failure allowance. Ink and
          lamination are excluded.
        </p>
      </div>
      <div className="prod-split">
        <div className="prod-fields prod-split-controls" data-testid="cost-controls">
          <NumberField
            label="Labels needed"
            value={labels}
            onChange={L}
            invalid={badValue(labels)}
            describedBy={linked}
          />
          <NumberField
            label="Labels per sheet / roll"
            value={per}
            onChange={P}
            invalid={badValue(per)}
            describedBy={linked}
          />
          <NumberField
            label="Sheets / rolls per pack"
            value={pack}
            onChange={Q}
            invalid={badValue(pack)}
            describedBy={linked}
          />
          <NumberField
            label="Pack price (NPR)"
            value={price}
            onChange={S}
            step=".01"
            invalid={badValue(price)}
            describedBy={linked}
          />
          <Field label="Stock type">
            <select className="ui-select" value={kind} onChange={(e) => K(e.target.value)}>
              <option value="sheet">Sheet</option>
              <option value="roll">Roll</option>
            </select>
          </Field>
          <NumberField
            label="Units on hand"
            value={stock}
            onChange={T}
            invalid={badValue(stock)}
            describedBy={linked}
          />
          <NumberField
            label="Reorder threshold"
            value={reorder}
            onChange={R}
            invalid={badValue(reorder)}
            describedBy={linked}
          />
        </div>
        <div className="prod-stack" data-testid="cost-preview">
          {!touched && (
            <EmptyState icon={Calculator} title="No estimate yet">
              Enter the labels you need, the pack details and your stock to see the cost.
            </EmptyState>
          )}
          {touched && estimate.ok && (
            <div className="prod-stack">
              <p className="prod-result">
                <strong>Estimated total: {formatNpr(estimate.totalNpr)}</strong>
              </p>
              <p className="prod-result">
                Estimated stock use: {estimate.stockUse.units} {kind}(s)
              </p>
              <p className="prod-result">Per printed label: {formatNpr(estimate.perPrintedLabel.totalNpr)}</p>
            </div>
          )}
          <Problems id={alertId} messages={problems} />
          {warnings.length > 0 && (
            <InlineAlert tone="warn">Low stock: entered quantity is at or below reorder threshold.</InlineAlert>
          )}
          {stockValid && estimate.ok && Number(stock) < estimate.stockUse.units && (
            <InlineAlert tone="warn">Not enough stock for this estimate.</InlineAlert>
          )}
        </div>
      </div>
    </section>
  );
}

const ELEMENT_NAMES = { logo: "Logo", name: "Name", sku: "SKU", caption: "Caption", code: "Code" };

function LayoutEditor({ items = [], onQueueArtwork, settings }) {
  const [previewKey, setPreviewKey] = useState("");
  const [artworkSize, setArtworkSize] = useState(ARTWORK_TEMPLATE);
  const itemKey = (item) => JSON.stringify([item.id ?? null, item.sku]);
  const previewItem = items.find((item) => itemKey(item) === previewKey) ?? null;
  const [state, Set] = useState({ past: [], present: DEFAULT_LAYOUT_DRAFT, future: [] });
  const [selected, Select] = useState("logo"),
    [notice, Notice] = useState({ tone: "ok", text: "" });
  const M = (text, tone = "ok") => Notice({ text, tone });
  const canvas = useRef(null),
    drag = useRef(null);
  const current = state.present.find((e) => e.id === selected);
  const editableText = ["name", "sku", "caption"].includes(selected);
  const identityBound = Boolean(previewItem && ["name", "sku"].includes(selected));
  const [textValue, setTextValue] = useState("");
  useEffect(() => {
    setTextValue(draftText(current));
  }, [current]);
  const change = (result) => {
    if (!result.ok) {
      M(
        "Adjustment refused: keep elements inside safe area, apart from each other and clear of the locked code zone.",
        "error"
      );
      return;
    }
    Set((s) => ({ past: [...s.past, s.present].slice(-50), present: result.elements, future: [] }));
    M("Draft updated.");
  };
  const move = (id, x, y) => change(moveDraftElement(state.present, id, x, y));
  const resize = (id, width, height) => change(resizeDraftElement(state.present, id, width, height));
  const undo = () =>
    Set((s) =>
      s.past.length
        ? {
            past: s.past.slice(0, -1),
            present: s.past[s.past.length - 1],
            future: [s.present, ...s.future],
          }
        : s
    );
  const redo = () =>
    Set((s) =>
      s.future.length ? { past: [...s.past, s.present], present: s.future[0], future: s.future.slice(1) } : s
    );
  return (
    <section className="ui-card ui-card--pad prod-stack">
      <div className="prod-stack">
        <h3 className="ui-card-title">Constrained layout draft</h3>
        <p className="prod-note">
          70 × 30 mm prototype. Select and drag text, SKU or logo, or use arrow keys. Edit sample text and save draft
          versions. Adjust the master layout below, then choose a supported output size.
        </p>
      </div>
      <Field label="Preview equipment (read only)">
        <select className="ui-select" value={previewKey} onChange={(e) => setPreviewKey(e.target.value)}>
          <option value="">Sample equipment</option>
          {items.map((item, i) => (
            <option key={i} value={itemKey(item)}>
              {item.name} · {item.sku}
            </option>
          ))}
        </select>
      </Field>
      <div className="studio-draft-split">
        <div className="prod-stage">
          <div ref={canvas} data-testid="draft-layout" className="prod-canvas" style={{ containerType: "inline-size" }}>
            {state.present.map((e) => (
              <button
                key={e.id}
                type="button"
                className="prod-canvas-el"
                aria-label={"Layout " + e.id}
                aria-pressed={selected === e.id}
                data-locked={e.locked ? "true" : undefined}
                onClick={() => Select(e.id)}
                onKeyDown={(ev) => {
                  const dirs = {
                    ArrowLeft: [-0.5, 0],
                    ArrowRight: [0.5, 0],
                    ArrowUp: [0, -0.5],
                    ArrowDown: [0, 0.5],
                  };
                  if (dirs[ev.key]) {
                    ev.preventDefault();
                    const [dx, dy] = dirs[ev.key];
                    move(e.id, e.x + dx, e.y + dy);
                  }
                }}
                onPointerDown={(ev) => {
                  Select(e.id);
                  if (e.locked) return;
                  drag.current = {
                    id: e.id,
                    startX: ev.clientX,
                    startY: ev.clientY,
                    x: e.x,
                    y: e.y,
                  };
                  ev.currentTarget.setPointerCapture(ev.pointerId);
                }}
                onPointerUp={(ev) => {
                  const d = drag.current;
                  drag.current = null;
                  const rect = canvas.current?.getBoundingClientRect();
                  if (
                    d?.id === e.id &&
                    rect?.width &&
                    rect?.height &&
                    (Math.abs(ev.clientX - d.startX) > 2 || Math.abs(ev.clientY - d.startY) > 2)
                  )
                    move(
                      e.id,
                      d.x + ((ev.clientX - d.startX) * DRAFT_SIZE.w) / rect.width,
                      d.y + ((ev.clientY - d.startY) * DRAFT_SIZE.h) / rect.height
                    );
                }}
                onPointerCancel={() => {
                  drag.current = null;
                }}
                style={{
                  left: (e.x / 70) * 100 + "%",
                  top: (e.y / 30) * 100 + "%",
                  width: (e.w / 70) * 100 + "%",
                  height: (e.h / 30) * 100 + "%",
                  cursor: e.locked ? "default" : "move",
                }}
              >
                {e.id === "logo" ? (
                  <img
                    src={STICKER_LOGO}
                    alt="Babin Rentals"
                    style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                  />
                ) : e.id === "code" ? (
                  "CODE RESERVED"
                ) : (
                  <span
                    style={{
                      width: "100%",
                      textAlign: e.align || "center",
                      fontSize: e.fontMm ? `${(e.fontMm / DRAFT_SIZE.w) * 100}cqw` : undefined,
                      overflowWrap: "anywhere",
                    }}
                  >
                    {boundDraftText(e, previewItem)}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
        <div data-testid="layout-draft-controls" className="prod-stack">
          <div className="prod-chips" role="group" aria-label="Layout elements">
            {state.present.map((e) => (
              <button
                key={e.id}
                type="button"
                className="ui-chip"
                aria-pressed={selected === e.id}
                aria-label={`Select ${ELEMENT_NAMES[e.id]}${e.locked ? ", locked" : ""}`}
                onClick={() => Select(e.id)}
              >
                {e.locked && <Lock size={13} aria-hidden="true" focusable="false" />}
                {ELEMENT_NAMES[e.id]}
              </button>
            ))}
          </div>
          <div className="prod-row">
            <Button variant="secondary" disabled={!state.past.length} onClick={undo} leftIcon={<Undo2 size={16} />}>
              Undo
            </Button>
            <Button variant="secondary" disabled={!state.future.length} onClick={redo} leftIcon={<Redo2 size={16} />}>
              Redo
            </Button>
            <Button
              variant="secondary"
              disabled={selected === "code"}
              onClick={() => change(setDraftLock(state.present, selected, !current.locked))}
              leftIcon={<Lock size={16} />}
            >
              {current.locked ? "Unlock" : "Lock"} selected
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                // Recorded as an undoable change, so one Undo restores the draft that was reset.
                Set((s) => ({ past: [...s.past, s.present].slice(-50), present: DEFAULT_LAYOUT_DRAFT, future: [] }));
                Select("logo");
                M("Reset draft. Use Undo to restore the previous draft.");
              }}
            >
              Reset draft
            </Button>
          </div>
          {selected === "code" && (
            <p className="prod-reason">
              Adjust the protected QR area using the position and size fields. It stays square and keeps its safe
              margin.
            </p>
          )}
          {editableText && (
            <div className="prod-stack">
              <Field label={selected === "sku" ? "Sample SKU text (draft only)" : "Layer text"}>
                <input
                  className="ui-input"
                  value={identityBound ? boundDraftText(current, previewItem) : textValue}
                  maxLength={80}
                  disabled={current.locked || identityBound}
                  onChange={(e) => setTextValue(e.target.value)}
                />
              </Field>
              <Button
                variant="secondary"
                disabled={current.locked || identityBound || textValue === draftText(current)}
                onClick={() => change(editDraftText(state.present, selected, { text: textValue }))}
              >
                Apply text
              </Button>
              <Field label="Text size (mm)">
                <select
                  className="ui-select"
                  aria-label="Draft text size"
                  value={current.fontMm ?? 2.5}
                  disabled={current.locked}
                  onChange={(e) => change(editDraftText(state.present, selected, { fontMm: Number(e.target.value) }))}
                >
                  {[1.8, 2, 2.5, 3, 3.5, 4, 5].map((size) => (
                    <option key={size} value={size}>
                      {size} mm
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Text alignment">
                <select
                  className="ui-select"
                  aria-label="Draft text alignment"
                  value={current.align || "center"}
                  disabled={current.locked}
                  onChange={(e) => change(editDraftText(state.present, selected, { align: e.target.value }))}
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </Field>
              <p className="prod-note">Sample text never edits inventory, printed SKU identity or QR tokens.</p>
            </div>
          )}
          <div className="prod-fields">
            <NumberField
              label="Selected X (mm)"
              value={String(current.x)}
              step=".5"
              onChange={(v) =>
                selected === "code"
                  ? change(adjustDraftCode(state.present, { x: numeric(v) }))
                  : move(selected, numeric(v), current.y)
              }
            />
            <NumberField
              label="Selected Y (mm)"
              value={String(current.y)}
              step=".5"
              onChange={(v) =>
                selected === "code"
                  ? change(adjustDraftCode(state.present, { y: numeric(v) }))
                  : move(selected, current.x, numeric(v))
              }
            />
          </div>
          <div className="prod-fields">
            <NumberField
              label="Selected width (mm)"
              value={String(current.w)}
              step=".5"
              onChange={(value) =>
                selected === "code"
                  ? change(adjustDraftCode(state.present, { side: numeric(value) }))
                  : resize(selected, numeric(value), current.h)
              }
            />
            <NumberField
              label="Selected height (mm)"
              value={String(current.h)}
              step=".5"
              onChange={(value) =>
                selected === "code"
                  ? change(adjustDraftCode(state.present, { side: numeric(value) }))
                  : resize(selected, current.w, numeric(value))
              }
            />
          </div>
          {notice.text &&
            (notice.tone === "error" ? (
              <InlineAlert>{notice.text}</InlineAlert>
            ) : (
              <p className="prod-note" role="status">
                {notice.text}
              </p>
            ))}
          {previewItem && (
            <div className="prod-stack">
              <Field label="Editable artwork output size">
                <select className="ui-select" value={artworkSize} onChange={(e) => setArtworkSize(e.target.value)}>
                  <option value="t3">70 × 30 mm</option>
                  <option value="t2m">62 × 29 mm</option>
                  <option value="t2x">51 × 25 mm</option>
                  <option value="t2l">45 × 25 mm</option>
                  <option value="tsq">40 × 40 mm</option>
                </select>
              </Field>
              <LayoutArtwork elements={state.present} item={previewItem} settings={settings} templateId={artworkSize} />
              {onQueueArtwork && artworkItemSupported(previewItem) && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    try {
                      const plan = artworkPlan(state.present, previewItem, settings, artworkSize);
                      if (!plan.payload || !plan.moduleMm || Object.values(plan.text).some((layer) => !layer.fits)) {
                        M("Review the text size and QR before queuing this artwork.", "error");
                        return;
                      }
                      const appearance = {
                        theme: "light",
                        codeType: "qr",
                        editableArtwork: plan.master,
                      };
                      const result = onQueueArtwork(previewItem, artworkSize, 1, { enabled: false }, appearance);
                      if (result !== false) M("Editable artwork added to the print queue.");
                    } catch (error) {
                      M(error.message || "Artwork could not be queued.", "error");
                    }
                  }}
                >
                  Queue editable artwork
                </Button>
              )}
              {!artworkItemSupported(previewItem) && (
                <p className="prod-note">Use standard layouts for serialized, numbered or special-purpose equipment.</p>
              )}
            </div>
          )}
        </div>
        <div className="prod-draft-library">
          <LayoutLibrary
            elements={state.present}
            onLoad={(elements) => {
              Set((s) => ({
                past: [...s.past, s.present].slice(-50),
                present: elements,
                future: [],
              }));
              M("Saved draft loaded.");
            }}
          />
        </div>
      </div>
    </section>
  );
}

function ScanObservation({ label, history }) {
  const [observed, Observe] = useState(""),
    [reason, Reason] = useState(""),
    [busy, Busy] = useState(false),
    [notice, Notice] = useState(null);
  const successId = useId(),
    failId = useId();
  const locked = busy || history.status !== "ready";
  const save = async (ok) => {
    Busy(true);
    Notice(null);
    try {
      const result = await history.recordAll((view) =>
        scanRecordDrafts(view, { key: label.key, printedAt: label.printedAt, ok, observed, reason })
      );
      if (result.ok) {
        Notice({ tone: "ok", text: "Scan observation saved locally." });
        Observe("");
        Reason("");
      } else Notice({ tone: "error", text: result.errors.join("; ") });
    } catch {
      Notice({ tone: "error", text: "Scan observation could not be saved." });
    } finally {
      Busy(false);
    }
  };
  if (!["printed", "cut", "verified", "applied"].includes(label.status)) return null;
  const wrongValue = !locked && observed !== label.sku;
  const needReason = !locked && !reason.trim();
  return (
    <div className="prod-scan">
      <p className="prod-note">{label.recordedScanCount} saved scan observations for this sticker</p>
      {label.lastGoodScanAt && <p className="prod-note">Last successful scan: {label.lastGoodScanAt}</p>}
      <div className="prod-fields">
        <Field label="Observed scanner value">
          <input
            className="ui-input"
            value={observed}
            maxLength={118}
            onChange={(e) => Observe(e.target.value)}
            disabled={locked}
          />
        </Field>
        <Field label="Failed scan reason">
          <input
            className="ui-input"
            value={reason}
            maxLength={200}
            onChange={(e) => Reason(e.target.value)}
            disabled={locked}
          />
        </Field>
      </div>
      <div className="prod-row">
        <Button
          variant="secondary"
          disabled={locked || observed !== label.sku}
          aria-describedby={successId}
          onClick={() => save(true)}
        >
          Record successful scan
        </Button>
        <Button
          variant="secondary"
          disabled={locked || !reason.trim()}
          aria-describedby={failId}
          onClick={() => save(false)}
        >
          Record failed scan
        </Button>
      </div>
      <p id={successId} className="prod-reason">
        {wrongValue ? `Scanner value must equal ${label.sku}.` : ""}
      </p>
      <p id={failId} className="prod-reason">
        {needReason ? "Enter a failed scan reason to record a failure." : ""}
      </p>
      {notice &&
        (notice.tone === "error" ? (
          <InlineAlert>{notice.text}</InlineAlert>
        ) : (
          <p className="prod-note" role="status">
            {notice.text}
          </p>
        ))}
    </div>
  );
}

export function ProductionWorkspace({ items = [], onOpenPrint, rollDpi = null, onQueueArtwork, settings }) {
  const [productionDensity, setProductionDensity] = useRowDensity("production");
  const history = useJobHistory();
  const [tab, Tab] = useState(readStoredTool),
    [scan, Scan] = useState(""),
    [looked, Look] = useState(""),
    [batchScan, setBatchScan] = useState(""),
    [batchLog, setBatchLog] = useState([]);
  useEffect(() => {
    try {
      window.sessionStorage.setItem(TOOL_KEY, tab);
    } catch {
      // Browsers that refuse storage simply do not remember the tool.
    }
  }, [tab]);
  const ready = history.status === "ready";
  const counts = useMemo(() => (ready ? productionCounts(history.events) : null), [ready, history.events]);
  const lifecycle = useMemo(() => (ready ? labelLifecycles(history.events) : null), [ready, history.events]);
  const dash = dashboardState(history, counts);
  const index = useMemo(() => buildAssetIndex(items), [items]);
  const found = looked && lifecycle ? findByScan(lifecycle.labels, looked, index) : null;
  const findReasonId = useId();
  const emptyHistory = ready && dash.kind === "empty";
  // On a phone the tool strip scrolls sideways. Its trailing fade shows that more tools lie beyond the edge, and it goes
  // once the strip is scrolled to its end: the CSS only masks the strip while data-more is "true".
  const toolStripRef = useRef(null);
  useEffect(() => {
    const strip = toolStripRef.current;
    if (!strip) return undefined;
    const update = () => {
      strip.dataset.more = strip.scrollWidth - strip.clientWidth - strip.scrollLeft > 1 ? "true" : "false";
    };
    update();
    strip.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
    observer?.observe(strip);
    return () => {
      strip.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, []);
  return (
    <div className="studio-production" data-testid="production-workspace">
      <aside
        className="studio-production-nav"
        data-testid="production-controls"
        aria-label="Production sections"
        ref={toolStripRef}
      >
        <p className="prod-nav-title">Production tools</p>
        {TOOLS.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            className="prod-tool"
            aria-current={tab === id ? "true" : undefined}
            onClick={() => Tab(id)}
          >
            <Icon size={18} strokeWidth={1.75} aria-hidden="true" focusable="false" />
            {label}
          </button>
        ))}
      </aside>
      <div className="studio-production-content" data-row-density={productionDensity}>
        <div className="ui-page-inner">
          <div className="prod-stack">
            <h2 className="prod-page-title">Production workspace</h2>
            <p className="prod-page-sub">Local history and draft tools. No changes to Rental OS.</p>
            <RowDensityControl workspace="Production" density={productionDensity} onChange={setProductionDensity} />
          </div>
          {tab === "overview" && (
            <section className="ui-card ui-card--pad prod-stack">
              <h3 className="ui-card-title">Recorded production totals</h3>
              <div className="prod-row">
                <Button variant={emptyHistory ? "primary" : "secondary"} onClick={onOpenPrint}>
                  Open print queue & job history
                </Button>
              </div>
              {!ready &&
                (dash.kind === "error" ? (
                  <InlineAlert>{dash.message}</InlineAlert>
                ) : (
                  <Skeleton height={44} count={2} />
                ))}
              {ready && (
                <>
                  <p className="prod-result prod-tnum">
                    {counts.jobs} jobs · {counts.labels.total} unique label keys in recorded history
                  </p>
                  {emptyHistory && (
                    <EmptyState icon={ListChecks} title="No print jobs recorded yet.">
                      Labels appear here once you print them from the Print Queue.
                    </EmptyState>
                  )}
                  {dash.kind === "mismatch" && <InlineAlert tone="warn">{dash.message}</InlineAlert>}
                  <div className="prod-tiles">
                    {Object.entries(counts.labels)
                      .filter(([key]) => key !== "total")
                      .map(([key, value]) => {
                        const tile = TILE[key];
                        if (!tile) return null;
                        const Glyph = tile.icon;
                        return (
                          <div key={key} className="ui-card prod-tile">
                            <StatusChip tone={tile.tone} icon={Glyph}>
                              {tile.label}
                            </StatusChip>
                            <strong className="prod-tile-count">{value}</strong>
                          </div>
                        );
                      })}
                  </div>
                  {!counts.reconciled && (
                    <Problems messages={counts.mismatches.map((x) => x.name + " count differs from history")} />
                  )}
                  <p className="prod-note">
                    Counts are not additive; failed labels may also be queued. Unsaved print queue items are not
                    included.
                  </p>
                </>
              )}
            </section>
          )}
          {tab === "verify" && (
            <section className="ui-card ui-card--pad prod-stack">
              <h3 className="ui-card-title">Label verification lookup</h3>
              <p className="prod-note">
                Lookup by existing bare SKU. Record an observed scan result against the specific printed copy. A scan is
                not automatic verification or application; those actions stay in job history.
              </p>
              {!ready &&
                (history.status === "error" ? <InlineAlert>{history.error}</InlineAlert> : <Skeleton height={44} />)}
              {ready && (
                <>
                  <form
                    className="prod-stack"
                    onSubmit={(e) => {
                      e.preventDefault();
                      Look(scan.trim());
                    }}
                  >
                    <div className="prod-find">
                      <div className="prod-field-w">
                        <Field label="Asset tag">
                          <input
                            className="ui-input"
                            value={scan}
                            maxLength={118}
                            onChange={(e) => Scan(e.target.value)}
                          />
                        </Field>
                      </div>
                      <Button
                        type="submit"
                        variant="primary"
                        tall
                        disabled={!scan.trim()}
                        aria-describedby={findReasonId}
                      >
                        Find label
                      </Button>
                    </div>
                    <p id={findReasonId} className="prod-reason">
                      {scan.trim() ? "" : "Type or scan an asset tag to look it up."}
                    </p>
                  </form>
                  {found && (
                    <div className="prod-stack">
                      <p className="prod-result" role="status">
                        Lookup: {found.status.replaceAll("_", " ")}
                      </p>
                      {found.asset && <p className="prod-result">{found.asset.name}</p>}
                      {found.labels.length === 0 && (
                        <EmptyState icon={PackageSearch} title="Not found">
                          {NOT_FOUND_TEXT[found.status] || NOT_FOUND_TEXT.not_in_inventory}
                        </EmptyState>
                      )}
                      {found.labels.map((label) => (
                        <div key={label.key} className="prod-label-card">
                          <div className="prod-row">
                            <code className="prod-mono">{label.key}</code>
                            <StatusChip tone={LABEL_TONE[label.status] || "gray"}>
                              {cap(label.status || "planned")}
                            </StatusChip>
                          </div>
                          <p className="prod-note">
                            Verified: {label.steps.verified || "Not recorded"} · Applied:{" "}
                            {label.steps.applied || "Not recorded"}
                          </p>
                          <Problems messages={label.discrepancies.map((d) => d.message)} tone="warn" />
                          {found.status !== "clash" && (
                            <ScanObservation key={label.key + "-" + label.printedAt} label={label} history={history} />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
              <div className="prod-row">
                <Button variant="secondary" onClick={onOpenPrint}>
                  Open print queue & job history
                </Button>
              </div>
              {ready && (
                <details className="dsg-disclosure" data-testid="batch-scan-verify">
                  <summary>Batch scan-to-verify</summary>
                  <div className="prod-stack">
                    <p className="prod-note">
                      Scan multiple printed stickers in sequence (press Enter after each scan) to check them against
                      recorded print history.
                    </p>
                    <form
                      className="prod-find"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const code = batchScan.trim();
                        if (!code || !lifecycle) return;
                        const res = findByScan(lifecycle.labels, code, index);
                        const ok = res.labels.length > 0 && res.status !== "clash";
                        setBatchLog((prev) => [{ code, ok, status: res.status }, ...prev].slice(0, 100));
                        setBatchScan("");
                      }}
                    >
                      <div className="prod-field-w">
                        <Field label="Batch scan input">
                          <input
                            className="ui-input"
                            value={batchScan}
                            maxLength={118}
                            placeholder="Scan next sticker..."
                            onChange={(e) => setBatchScan(e.target.value)}
                          />
                        </Field>
                      </div>
                      <Button type="submit" variant="secondary" disabled={!batchScan.trim()}>
                        Check
                      </Button>
                      {batchLog.length > 0 && (
                        <Button type="button" variant="secondary" onClick={() => setBatchLog([])}>
                          Clear
                        </Button>
                      )}
                    </form>
                    {batchLog.length > 0 && (
                      <div className="prod-stack">
                        <p className="prod-result" role="status">
                          {batchLog.filter((x) => x.ok).length} matched · {batchLog.filter((x) => !x.ok).length}{" "}
                          unmatched
                        </p>
                        {batchLog.slice(0, 10).map((entry, idx) => (
                          <div key={`${entry.code}-${idx}`} className="prod-row">
                            <code className="prod-mono">{entry.code}</code>
                            <StatusChip tone={entry.ok ? "green" : "amber"}>
                              {entry.ok ? "Matched" : entry.status.replaceAll("_", " ")}
                            </StatusChip>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </details>
              )}
            </section>
          )}
          {tab === "size" && <Dimensions rollDpi={rollDpi} />}
          {tab === "cost" && <Costs />}
          {tab === "placement" && <PlacementEditor items={items} history={history} />}
          {tab === "layout" && <LayoutEditor items={items} onQueueArtwork={onQueueArtwork} settings={settings} />}
        </div>
      </div>
    </div>
  );
}

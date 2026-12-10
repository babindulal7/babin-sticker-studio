import React, { useMemo, useRef, useState } from "react";
import { C } from "../../config/tokens.js";
import { STICKER_LOGO } from "../../config/stickerLogo.js";
import { useJobHistory } from "../print/useJobHistory.js";
import { productionCounts } from "../../utils/productionCounts.js";
import { labelLifecycles, findByScan, scanRecordDrafts } from "../../utils/labelLifecycle.js";
import { buildAssetIndex } from "../../utils/assetIdentity.js";
import { CustomGeometryProof } from "./CustomGeometryProof.jsx";
import { validateCustomSize, codeSizeCheck, safeAreaMm } from "../../utils/customDimensions.js";
import { estimateCost, formatNpr, lowStockWarnings } from "../../utils/costCalculator.js";
import { PlacementEditor } from "./PlacementEditor.jsx";
import { LayoutLibrary } from "./LayoutLibrary.jsx";
import { DEFAULT_LAYOUT_DRAFT, DRAFT_SIZE, moveDraftElement, setDraftLock } from "../../utils/layoutDraft.js";
const panel = {
  padding: 16,
  border: "1px solid " + C.border,
  borderRadius: 8,
  background: C.card,
  minWidth: 0,
};
const control = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  minHeight: 44,
  marginTop: 4,
};
const button = { minHeight: 44, padding: "8px 12px", cursor: "pointer" };
const fields = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))",
  gap: 12,
};
const numeric = (v) => (String(v).trim() === "" ? NaN : Number(v));
// A labelled field whose error or hint text is linked to the input (aria-describedby, aria-invalid).
// It keeps the local control style; the shared Input primitive would replace that style entirely.
function Entry({ label, value, onChange, error, hint, type = "text", ...rest }) {
  const id = React.useId();
  const messageId = error || hint ? id + "-message" : undefined;
  return (
    <div>
      <label htmlFor={id} style={{ display: "block" }}>
        {label}
      </label>
      <input
        id={id}
        style={control}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? "true" : "false"}
        aria-describedby={messageId}
        {...rest}
      />
      {messageId && (
        <p id={messageId} style={{ margin: "4px 0 0", fontSize: 11, color: error ? C.red : C.muted }}>
          {error || hint}
        </p>
      )}
    </div>
  );
}
function NumberField({ label, value, onChange, step = "1", error }) {
  return <Entry label={label} type="number" step={step} value={value} onChange={onChange} error={error} />;
}
// Summary of validation messages. The wrapper is always present so the live region exists before messages
// appear. The list keeps role="alert" (tests/e2e rely on it for dimension errors).
function Problems({ messages }) {
  return (
    <div role="status">
      {messages?.length > 0 && (
        <ul role="alert">
          {messages.map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
function Dimensions() {
  const [w, W] = useState("70"),
    [h, H] = useState("30"),
    [shape, Shape] = useState("rect"),
    [radius, R] = useState("3"),
    [code, Code] = useState(""),
    [paper, Paper] = useState("A4");
  const size = validateCustomSize({ w, h, shape, radius: shape === "rounded" ? radius : 0 });
  const check = size.ok && code.trim() ? codeSizeCheck({ ...size.size, text: code, paperSize: paper }) : null;
  const safe = size.ok ? safeAreaMm(size.size) : null;
  return (
    <section style={panel}>
      <h2>Custom size check</h2>
      <p>Draft preflight and geometry proof. Custom printing/export remains disabled.</p>
      <div style={fields}>
        <NumberField
          label="Width (mm)"
          value={w}
          onChange={W}
          step=".5"
          error={Number.isFinite(numeric(w)) ? undefined : "Enter a width in mm."}
        />
        <NumberField
          label="Height (mm)"
          value={h}
          onChange={H}
          step=".5"
          error={Number.isFinite(numeric(h)) ? undefined : "Enter a height in mm."}
        />
        <label>
          Shape
          <select aria-label="Shape" style={control} value={shape} onChange={(e) => Shape(e.target.value)}>
            <option value="rect">Rectangle</option>
            <option value="rounded">Rounded</option>
            <option value="cable">Cable flag</option>
          </select>
        </label>
        {shape === "rounded" && (
          <NumberField
            label="Radius (mm)"
            value={radius}
            onChange={R}
            step=".5"
            error={Number.isFinite(numeric(radius)) ? undefined : "Enter a radius in mm."}
          />
        )}
        <label>
          Paper
          <select aria-label="Paper" style={control} value={paper} onChange={(e) => Paper(e.target.value)}>
            <option>A4</option>
            <option>Roll</option>
          </select>
        </label>
        <Entry label="Actual asset tag" value={code} onChange={Code} maxLength={118} />
      </div>
      <Problems messages={size.errors} />
      {safe && (
        <p>
          Safe area: {safe.w.toFixed(1)} × {safe.h.toFixed(1)} mm
        </p>
      )}
      {check && (
        <>
          <p>
            QR module: {check.moduleMm.toFixed(3)} mm · {check.ok ? "Size check passed" : "Size check failed"}
          </p>
          <Problems messages={check.warnings} />
        </>
      )}
      {size.ok && <CustomGeometryProof size={size.size} paper={paper} />}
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
  return (
    <section style={panel}>
      <h2>Cost and stock estimate</h2>
      <p>
        Entered stock only; no purchases, saved inventory or deductions. Default 5% failure allowance. Ink and
        lamination are excluded.
      </p>
      <div style={fields}>
        <NumberField label="Labels needed" value={labels} onChange={L} />
        <NumberField label="Labels per sheet / roll" value={per} onChange={P} />
        <NumberField label="Sheets / rolls per pack" value={pack} onChange={Q} />
        <NumberField label="Pack price (NPR)" value={price} onChange={S} step=".01" />
        <label>
          Stock type
          <select style={control} value={kind} onChange={(e) => K(e.target.value)}>
            <option value="sheet">Sheet</option>
            <option value="roll">Roll</option>
          </select>
        </label>
        <NumberField label="Units on hand" value={stock} onChange={T} />
        <NumberField label="Reorder threshold" value={reorder} onChange={R} />
      </div>
      {estimate.ok ? (
        <>
          <p>
            <strong>Estimated total: {formatNpr(estimate.totalNpr)}</strong>
          </p>
          <p>
            Estimated stock use: {estimate.stockUse.units} {kind}(s)
          </p>
          <p>Per printed label: {formatNpr(estimate.perPrintedLabel.totalNpr)}</p>
        </>
      ) : (
        <Problems messages={estimate.errors} />
      )}
      {warnings.length > 0 && <p role="status">Low stock: entered quantity is at or below reorder threshold.</p>}
      {stockValid && estimate.ok && Number(stock) < estimate.stockUse.units && (
        <p role="status">Not enough stock for this estimate.</p>
      )}
    </section>
  );
}
function LayoutEditor() {
  const [state, Set] = useState({ past: [], present: DEFAULT_LAYOUT_DRAFT, future: [] });
  const [selected, Select] = useState("logo"),
    [message, M] = useState(""),
    [refused, Refused] = useState(false);
  const canvas = useRef(null),
    drag = useRef(null);
  const current = state.present.find((e) => e.id === selected);
  const change = (result) => {
    if (!result.ok) {
      Refused(true);
      M("Move refused: keep elements inside safe area, apart from each other and clear of the locked code zone.");
      return;
    }
    Refused(false);
    Set((s) => ({ past: [...s.past, s.present].slice(-50), present: result.elements, future: [] }));
    M("Draft updated.");
  };
  const move = (id, x, y) => change(moveDraftElement(state.present, id, x, y));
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
    <section style={panel}>
      <h2>Constrained layout draft</h2>
      <p>
        70 × 30 mm prototype. Drag elements or use arrow keys. Code footprint is locked and deliberately non-scannable;
        saved designs are draft-only, not production templates.
      </p>
      <div className="studio-draft-split">
        <div data-testid="layout-draft-controls">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button style={button} onClick={undo} disabled={!state.past.length}>
              Undo
            </button>
            <button style={button} onClick={redo} disabled={!state.future.length}>
              Redo
            </button>
            <button
              style={button}
              disabled={selected === "code"}
              onClick={() => change(setDraftLock(state.present, selected, !current.locked))}
            >
              {current.locked ? "Unlock" : "Lock"} selected
            </button>
            <button
              style={button}
              onClick={() => {
                // Recorded as an undoable change, so one Undo restores the draft that was reset.
                Set((s) => ({ past: [...s.past, s.present].slice(-50), present: DEFAULT_LAYOUT_DRAFT, future: [] }));
                Select("logo");
                Refused(false);
                M("Reset draft. Use Undo to restore the previous draft.");
              }}
            >
              Reset draft
            </button>
          </div>
          <div style={fields}>
            <NumberField
              label="Selected X (mm)"
              value={String(current.x)}
              step=".5"
              onChange={(v) => move(selected, numeric(v), current.y)}
            />
            <NumberField
              label="Selected Y (mm)"
              value={String(current.y)}
              step=".5"
              onChange={(v) => move(selected, current.x, numeric(v))}
            />
          </div>
          <p role="status">{refused ? "" : message}</p>
          {refused && <p role="alert">{message}</p>}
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
        <div style={{ background: "var(--canvas)", padding: 16, minWidth: 0, borderRadius: 8 }}>
          {" "}
          <div
            ref={canvas}
            data-testid="draft-layout"
            style={{
              position: "relative",
              width: "100%",
              maxWidth: 560,
              aspectRatio: "70/30",
              background: "#fff",
              color: "#111",
              border: "1px solid #888",
              overflow: "hidden",
              marginBottom: 12,
            }}
          >
            {state.present.map((e) => (
              <button
                key={e.id}
                type="button"
                aria-label={"Layout " + e.id}
                aria-pressed={selected === e.id}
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
                  position: "absolute",
                  left: (e.x / 70) * 100 + "%",
                  top: (e.y / 30) * 100 + "%",
                  width: (e.w / 70) * 100 + "%",
                  height: (e.h / 30) * 100 + "%",
                  border: selected === e.id ? "2px solid #c22" : "1px dashed #555",
                  background: e.id === "code" ? "#eee" : "white",
                  color: "#111",
                  padding: 1,
                  minHeight: 32,
                  fontSize: "clamp(9px,1.5vw,12px)",
                  overflow: "hidden",
                  touchAction: "none",
                  cursor: e.locked ? "default" : "move",
                }}
              >
                {e.id === "logo" ? (
                  <img
                    src={STICKER_LOGO}
                    alt="Babin Rentals"
                    style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                  />
                ) : (
                  {
                    name: "Equipment name",
                    sku: "ASSET-01",
                    caption: "Property of Babin Rentals",
                    code: "CODE RESERVED",
                  }[e.id]
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
function ScanObservation({ label, history }) {
  const [observed, Observe] = useState(""),
    [reason, Reason] = useState(""),
    [busy, Busy] = useState(false),
    [message, Message] = useState("");
  const locked = busy || history.status !== "ready";
  const save = async (ok) => {
    Busy(true);
    Message("");
    try {
      const result = await history.recordAll((view) =>
        scanRecordDrafts(view, { key: label.key, printedAt: label.printedAt, ok, observed, reason })
      );
      if (result.ok) {
        Message("Scan observation saved locally.");
        Observe("");
        Reason("");
      } else Message(result.errors.join("; "));
    } catch {
      Message("Scan observation could not be saved.");
    } finally {
      Busy(false);
    }
  };
  if (!["printed", "cut", "verified", "applied"].includes(label.status)) return null;
  return (
    <div style={{ borderTop: "1px solid " + C.border, paddingTop: 8 }}>
      <p>{label.recordedScanCount} saved scan observations for this sticker</p>
      {label.lastGoodScanAt && <p>Last successful scan: {label.lastGoodScanAt}</p>}
      <Entry
        label="Observed scanner value"
        value={observed}
        onChange={Observe}
        maxLength={118}
        disabled={locked}
        hint="Type the SKU exactly as scanned to record success."
      />
      <Entry
        label="Failed scan reason"
        value={reason}
        onChange={Reason}
        maxLength={200}
        disabled={locked}
        hint="Enter a reason to enable Record failed scan."
      />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
        <button style={button} disabled={locked || observed !== label.sku} onClick={() => save(true)}>
          Record successful scan
        </button>
        <button style={button} disabled={locked || !reason.trim()} onClick={() => save(false)}>
          Record failed scan
        </button>
      </div>
      <p role="status">{message}</p>
    </div>
  );
}
export function ProductionWorkspace({ items = [], onOpenPrint }) {
  const history = useJobHistory();
  const [tab, Tab] = useState("overview"),
    [scan, Scan] = useState(""),
    [looked, Look] = useState("");
  const ready = history.status === "ready";
  const counts = useMemo(() => (ready ? productionCounts(history.events) : null), [ready, history.events]);
  const lifecycle = useMemo(() => (ready ? labelLifecycles(history.events) : null), [ready, history.events]);
  const index = useMemo(() => buildAssetIndex(items), [items]);
  const found = looked && lifecycle ? findByScan(lifecycle.labels, looked, index) : null;
  const tabs = [
    ["overview", "Overview"],
    ["verify", "Verify / lookup"],
    ["size", "Dimensions"],
    ["cost", "Costs"],
    ["placement", "Placement"],
    ["layout", "Layout draft"],
  ];
  return (
    <div className="studio-production" data-testid="production-workspace">
      <aside className="studio-production-nav" data-testid="production-controls" aria-label="Production sections">
        <strong style={{ fontSize: 12, color: C.muted }}>Production tools</strong>
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            style={{ ...button, fontWeight: tab === id ? 700 : 400, textAlign: "left" }}
            aria-pressed={tab === id}
            onClick={() => Tab(id)}
          >
            {label}
          </button>
        ))}
      </aside>
      <div className="studio-production-content">
        <h1 style={{ fontSize: 20, marginTop: 0 }}>Production workspace</h1>
        <p style={{ color: C.muted }}>Local history and draft tools. No changes to Rental OS.</p>
        {tab === "overview" && (
          <section style={panel}>
            <h2>Recorded production totals</h2>
            {!ready ? (
              <p role="status">{history.status === "error" ? history.error : "Loading job history…"}</p>
            ) : (
              <>
                <p>
                  {counts.jobs} jobs · {counts.labels.total} unique label keys in recorded history
                </p>
                <div style={fields}>
                  {Object.entries(counts.labels)
                    .filter(([key]) => key !== "total")
                    .map(([key, value]) => (
                      <div key={key} style={panel}>
                        <span>
                          {
                            {
                              queued: "Recorded queued",
                              failed: "Print failed",
                              inPrint: "In print",
                              printed: "Printed",
                              cut: "Cut confirmed",
                              verified: "Verified",
                              applied: "Applied",
                              awaitingReprint: "Awaiting reprint",
                            }[key]
                          }
                        </span>
                        <strong style={{ display: "block", fontSize: 24 }}>{value}</strong>
                      </div>
                    ))}
                </div>
                {!counts.reconciled && (
                  <Problems messages={counts.mismatches.map((x) => x.name + " count differs from history")} />
                )}
                <p>
                  Counts are not additive; failed labels may also be queued. Unsaved print queue items are not included.
                </p>
              </>
            )}
            <button style={button} onClick={onOpenPrint}>
              Open print queue & job history
            </button>
          </section>
        )}
        {tab === "verify" && (
          <section style={panel}>
            <h2>Label verification lookup</h2>
            <p>
              Lookup by existing bare SKU. Record an observed scan result against the specific printed copy. A scan is
              not automatic verification or application; those actions stay in job history.
            </p>
            {!ready ? (
              <p role="status">{history.status === "error" ? history.error : "Loading job history…"}</p>
            ) : (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    Look(scan.trim());
                  }}
                >
                  <Entry label="Asset tag" value={scan} onChange={Scan} maxLength={118} />
                  <button style={button} type="submit" disabled={!scan.trim()}>
                    Find label
                  </button>
                </form>
                {found && (
                  <>
                    <p role="status">Lookup: {found.status.replaceAll("_", " ")}</p>
                    {found.asset && <p>{found.asset.name}</p>}
                    {found.labels.map((label) => (
                      <div key={label.key} style={{ ...panel, marginTop: 8 }}>
                        <strong>{label.key}</strong>
                        <p>Status: {label.status || "planned"}</p>
                        <p>
                          Verified: {label.steps.verified || "Not recorded"} · Applied:{" "}
                          {label.steps.applied || "Not recorded"}
                        </p>
                        <Problems messages={label.discrepancies.map((d) => d.message)} />
                        {found.status !== "clash" && (
                          <ScanObservation key={label.key + "-" + label.printedAt} label={label} history={history} />
                        )}
                      </div>
                    ))}
                  </>
                )}
              </>
            )}
            <button style={button} onClick={onOpenPrint}>
              Open print queue & job history
            </button>
          </section>
        )}
        {tab === "size" && <Dimensions />}
        {tab === "cost" && <Costs />}
        {tab === "placement" && <PlacementEditor items={items} history={history} />}
        {tab === "layout" && <LayoutEditor />}
      </div>
    </div>
  );
}

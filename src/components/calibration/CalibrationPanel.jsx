import React, { useEffect, useMemo, useState } from "react";
import { Download, RotateCcw, Save } from "lucide-react";
import { C, TEMPLATES, TEMPLATE_IDS } from "../../config/tokens.js";
import {
  PRINTER_KINDS,
  defaultPrinterProfile,
  kindForPaperSize,
  computePrinterCorrection,
  readPrintableBounds,
  applyCorrection,
  resetPrinterProfile,
  applyProfileToRect,
  loadPrinterProfiles,
  savePrinterProfiles,
  upsertPrinterProfile,
} from "../../utils/calibration.js";
import { buildCalibrationSheetHtml, calibrationSheetLayout } from "../../utils/calibrationSheet.js";
import { executePrintHtml, reservePrintWindow, getPaperDimensions } from "../../utils/printUtils.js";
import { downloadTextFile } from "../../utils/cutterUtils.js";
import { announceCalibrationChange } from "./useCalibrationProfiles.js";
import { CONCEPT_ICONS, Icon } from "../common/Icon.jsx";

// Printer calibration wizard (ST-04): choose a printer profile, print the test sheet, type in
// what the ruler measured, check the corrected geometry, then save or reset.

const STEPS = ["Printer profile", "Print test sheet", "Measurements", "Preview", "Save or reset"];
const KIND_LABEL = {
  a4: "A4 sheet printer",
  a3: "A3-capable sheet printer",
  letter: "US Letter sheet printer",
  thermal: "Thermal roll printer",
};
const PAPER_FOR_KIND = { a4: "A4", a3: "A3", letter: "Letter", thermal: "Roll" };
const EMPTY_MEASUREMENTS = { rulerX: "", rulerY: "", edgeX: "", edgeY: "" };
const EMPTY_BOUNDS = { top: "", right: "", bottom: "", left: "" };

const box = {
  background: "var(--control)",
  border: `1px solid ${C.border}`,
  borderRadius: 5,
  color: C.white,
  fontSize: 12,
  padding: "6px 8px",
  outline: "none",
};
const label = {
  fontSize: 10,
  fontWeight: 700,
  color: C.muted,
  textTransform: "uppercase",
  letterSpacing: 0.4,
};
const button = {
  ...box,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  fontWeight: 700,
};
const note = { fontSize: 11, lineHeight: 1.5, color: C.muted };

function Field({ id, title, hint, value, onChange, width = 110, invalid = false }) {
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div style={{ display: "grid", gap: 4 }}>
      <label htmlFor={id} style={label}>
        {title}
      </label>
      <input
        id={id}
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={hintId}
        aria-invalid={invalid ? "true" : undefined}
        style={{ ...box, width }}
      />
      {hint && (
        <span id={hintId} style={{ ...note, fontSize: 10 }}>
          {hint}
        </span>
      )}
    </div>
  );
}

function Problems({ errors = [], warnings = [] }) {
  if (!errors.length && !warnings.length) return null;
  return (
    <div role="alert" style={{ display: "grid", gap: 4 }}>
      {errors.map((e) => (
        <div key={e} style={{ ...note, color: C.red, display: "flex", gap: 6 }}>
          <Icon as={CONCEPT_ICONS.error} size="sm" style={{ marginTop: 2 }} /> {e}
        </div>
      ))}
      {warnings.map((w) => (
        <div key={w} style={{ ...note, color: C.orange, display: "flex", gap: 6 }}>
          <Icon as={CONCEPT_ICONS.warning} size="sm" style={{ marginTop: 2 }} /> {w}
        </div>
      ))}
    </div>
  );
}

const DRIVER_WARNING = (
  <div style={{ ...note, color: C.orange, display: "flex", gap: 6 }}>
    <Icon as={CONCEPT_ICONS.warning} size="sm" style={{ marginTop: 2 }} />
    <span>
      In the print dialog choose <strong>100% / Actual size</strong>. Turn <strong>off</strong> "Fit to page", "Shrink
      to fit", "Scale to fit" and borderless printing, in both the browser dialog and the printer driver. Driver scaling
      makes every measurement wrong.
    </span>
  </div>
);

/** Nominal page drawn small, with the corrected page over it. Differences drawn 10 times bigger. */
function CorrectionDiagram({ pageW, pageH, correction }) {
  const k = 150 / Math.max(pageW, pageH);
  const boost = 10;
  const exaggerated = {
    scaleX: 1 + (correction.scaleX - 1) * boost,
    scaleY: 1 + (correction.scaleY - 1) * boost,
    offsetX: correction.offsetX * boost,
    offsetY: correction.offsetY * boost,
  };
  const r = applyProfileToRect(exaggerated, { x: 0, y: 0, w: pageW, h: pageH });
  const pad = 20;
  return (
    <svg
      width={pageW * k + pad * 2}
      height={pageH * k + pad * 2}
      role="img"
      aria-label="Corrected page compared with the plain page"
    >
      <g transform={`translate(${pad},${pad})`}>
        <rect x={0} y={0} width={pageW * k} height={pageH * k} fill="none" stroke={C.muted} strokeDasharray="4 3" />
        <rect x={r.x * k} y={r.y * k} width={r.w * k} height={r.h * k} fill="none" stroke={C.cyan} strokeWidth={1.5} />
      </g>
    </svg>
  );
}

export function CalibrationPanel({ settings, showToast = () => {}, paperSize = "A4" }) {
  const [step, setStep] = useState(0);
  const [store, setStore] = useState(null);
  const [kind, setKind] = useState(() => kindForPaperSize(paperSize || settings?.paperSize));
  const [profileId, setProfileId] = useState("");
  const [draft, setDraft] = useState(() => defaultPrinterProfile(kindForPaperSize(paperSize || settings?.paperSize)));
  const [dirty, setDirty] = useState(false);
  const [pendingChange, setPendingChange] = useState(null);
  const [rollTemplate, setRollTemplate] = useState("t2x");
  const [m, setM] = useState(EMPTY_MEASUREMENTS);
  const [bounds, setBounds] = useState(EMPTY_BOUNDS);

  useEffect(() => {
    let live = true;
    loadPrinterProfiles().then((s) => live && setStore(s));
    return () => {
      live = false;
    };
  }, []);

  // pick the active profile for the chosen printer kind, or a fresh one
  useEffect(() => {
    if (!store) return;
    const active = store.profiles.find((p) => p.id === store.active[kind]);
    const p = active || defaultPrinterProfile(kind);
    setProfileId(active ? active.id : "");
    setDraft(p);
    setDirty(false);
  }, [store, kind]);

  const paperDims = useMemo(() => {
    if (kind === "thermal") return getPaperDimensions("Roll", rollTemplate);
    return getPaperDimensions(PAPER_FOR_KIND[kind]);
  }, [kind, rollTemplate]);
  const layout = calibrationSheetLayout(paperDims, kind);

  const result = useMemo(
    () =>
      computePrinterCorrection(
        {
          ...m,
          nominalX: layout.rulerX || 100,
          nominalY: layout.rulerY || 100,
          rulerY: layout.rulerY ? m.rulerY : String(layout.rulerY || 100),
          expectedEdge: layout.expectedEdge,
        },
        draft
      ),
    [m, draft, layout.rulerX, layout.rulerY, layout.expectedEdge]
  );
  const boundsResult = readPrintableBounds(bounds);
  const canSave = Boolean(result.correction) && result.ok && boundsResult.ok;
  const saveBlockers = [...(result.ok ? [] : result.errors), ...boundsResult.errors];
  const hasResultError = (text) => result.errors.some((e) => e.includes(text));

  const profilesOfKind = (store?.profiles || []).filter((p) => p.kind === kind);
  const hasUnsaved = dirty || Object.values(m).some(Boolean) || Object.values(bounds).some(Boolean);

  const editDraft = (next) => {
    setDraft(next);
    setDirty(true);
  };

  // Switching profile or printer type replaces the draft, so measurements taken for one
  // profile are cleared rather than applied to another.
  const applyProfileChange = (change) => {
    setPendingChange(null);
    setM(EMPTY_MEASUREMENTS);
    setBounds(EMPTY_BOUNDS);
    if (change.kind) {
      setKind(change.kind); // the effect above loads that kind's profile and clears dirty
      return;
    }
    const p = profilesOfKind.find((x) => x.id === change.profileId);
    setProfileId(p ? p.id : "");
    setDraft(p || defaultPrinterProfile(kind));
    setDirty(false);
  };

  const requestProfileChange = (change) => {
    const same = change.kind ? change.kind === kind : change.profileId === profileId;
    if (same) return;
    if (hasUnsaved) {
      setPendingChange(change);
      return;
    }
    applyProfileChange(change);
  };

  const sheetHtml = (forDesktop) =>
    buildCalibrationSheetHtml(
      profileId ? draft : null,
      { w: paperDims.w, h: paperDims.h },
      { kind, suppressWindowPrint: forDesktop }
    );

  const printSheet = async () => {
    const win = reservePrintWindow();
    const isElectron = Boolean(typeof window !== "undefined" && window.desktopPrint?.isElectron);
    const res = await executePrintHtml(sheetHtml(isElectron), "Printer calibration sheet", win);
    if (!res.ok) showToast(res.error || "Could not open the print dialog", "error");
  };

  const persist = async (profile, message) => {
    try {
      const next = await savePrinterProfiles(upsertPrinterProfile(store, profile));
      setStore(next);
      setProfileId(profile.id);
      setDraft(profile);
      setDirty(false);
      announceCalibrationChange();
      showToast(message);
    } catch (err) {
      showToast(`Not saved: ${err.message}`, "error");
    }
  };

  const save = () => {
    if (!result.ok || !boundsResult.ok) {
      showToast("Fix the measurements first.", "error");
      return;
    }
    const pageExtra = {
      kind,
      pageW: paperDims.w,
      pageH: paperDims.h,
      printableBounds: boundsResult.bounds,
    };
    try {
      const next = applyCorrection(draft, result.correction, pageExtra);
      persist(next, `Saved ${next.name}, version ${next.version}`);
    } catch (err) {
      showToast(`Not saved: ${err.message}`, "error");
    }
  };

  const reset = () => {
    if (!profileId) {
      showToast("This profile has never been saved, so there is nothing to reset.");
      return;
    }
    if (
      typeof window !== "undefined" &&
      window.confirm &&
      !window.confirm(`Reset "${draft.name}" to no correction (100%, no shift)?`)
    )
      return;
    persist(resetPrinterProfile(draft), `${draft.name} reset to no correction`);
  };

  const c = result.correction;

  return (
    <section aria-label="Printer calibration" style={{ display: "grid", gap: 14, color: C.white, fontSize: 12 }}>
      <ol
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 6,
          listStyle: "none",
          margin: 0,
          padding: 0,
        }}
      >
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              onClick={() => setStep(i)}
              aria-current={step === i ? "step" : undefined}
              style={{
                ...button,
                background: step === i ? "var(--tint-blue)" : "var(--control)",
                borderColor: step === i ? C.cyan : C.border,
                color: step === i ? C.cyan : C.white,
              }}
            >
              {i + 1}. {s}
            </button>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div style={{ display: "grid", gap: 10 }}>
          <label style={{ display: "grid", gap: 4 }}>
            <span style={label}>Printer type</span>
            <select value={kind} onChange={(e) => requestProfileChange({ kind: e.target.value })} style={box}>
              {PRINTER_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: "grid", gap: 4 }}>
            <span style={label}>Profile</span>
            <select value={profileId} onChange={(e) => requestProfileChange({ profileId: e.target.value })} style={box}>
              <option value="">New profile (not saved yet)</option>
              {profilesOfKind.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (version {p.version}){store?.active[kind] === p.id ? ", in use" : ""}
                </option>
              ))}
            </select>
          </label>
          {pendingChange && (
            <div
              role="alert"
              style={{ ...note, color: C.orange, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
            >
              <Icon as={CONCEPT_ICONS.warning} size="sm" />
              <span>Discard unsaved changes?</span>
              <button onClick={() => applyProfileChange(pendingChange)} style={button}>
                Discard changes
              </button>
              <button onClick={() => setPendingChange(null)} style={button}>
                Keep editing
              </button>
            </div>
          )}
          <label style={{ display: "grid", gap: 4 }}>
            <span style={label}>Profile name</span>
            <input value={draft.name} onChange={(e) => editDraft({ ...draft, name: e.target.value })} style={box} />
          </label>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Field
              id="cal-dpi"
              title="Printer dpi"
              value={String(draft.dpi ?? "")}
              onChange={(v) => editDraft({ ...draft, dpi: Number(v) || null })}
              width={80}
            />
            {kind === "thermal" && (
              <>
                <label style={{ display: "grid", gap: 4 }}>
                  <span style={label}>Label on the roll</span>
                  <select value={rollTemplate} onChange={(e) => setRollTemplate(e.target.value)} style={box}>
                    {TEMPLATE_IDS.map((id) => (
                      <option key={id} value={id}>
                        {TEMPLATES[id].name} ({TEMPLATES[id].size})
                      </option>
                    ))}
                  </select>
                </label>
                <Field
                  id="cal-gap"
                  title="Gap between labels (mm)"
                  value={String(draft.gapMm ?? "")}
                  onChange={(v) => editDraft({ ...draft, gapMm: Number(v) || 0 })}
                  width={80}
                />
              </>
            )}
          </div>
          <label style={{ display: "grid", gap: 4 }}>
            <span style={label}>Notes (paper, driver settings, media)</span>
            <textarea
              value={draft.notes}
              onChange={(e) => editDraft({ ...draft, notes: e.target.value })}
              rows={2}
              style={{ ...box, resize: "vertical" }}
            />
          </label>
          <div style={note}>
            Current correction: across ×{draft.scaleX}, down ×{draft.scaleY}, shift {draft.offsetX} mm across and{" "}
            {draft.offsetY} mm down.
            {kind === "thermal" &&
              " Thermal printers: set the label size and gap in the printer driver to match the roll; this app does not change driver settings."}
          </div>
        </div>
      )}

      {step === 1 && (
        <div style={{ display: "grid", gap: 10 }}>
          {DRIVER_WARNING}
          <div style={note}>
            Paper: {paperDims.name} ({paperDims.w} × {paperDims.h} mm).{" "}
            {profileId
              ? `The sheet prints through "${draft.name}" version ${draft.version}, so a well-calibrated printer gives exact rulers.`
              : "The sheet prints with no correction, so it shows the printer's own error."}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button onClick={printSheet} style={button}>
              <Icon as={CONCEPT_ICONS.printQueue} size="sm" /> Print test sheet
            </button>
            <button
              onClick={() => downloadTextFile(`babin-printer-calibration-${kind}.html`, sheetHtml(true), "text/html")}
              style={button}
            >
              <Icon as={Download} size="sm" /> Save test sheet (.html)
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div style={{ display: "grid", gap: 12 }}>
          <div style={note}>
            Measure with a steel ruler, to half a millimetre.{" "}
            {kind === "thermal"
              ? `The short rulers should be ${layout.rulerX} mm and ${layout.rulerY || "–"} mm; the ruler start lines should be ${layout.expectedEdge} mm from the left and top label edges.`
              : "Ruler A and B should measure 100 mm; lines C and D should be 10 mm from the paper edges."}
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Field
              id="cal-rx"
              title={`A: across ruler (mm)`}
              hint={`should be ${layout.rulerX}`}
              value={m.rulerX}
              onChange={(v) => setM({ ...m, rulerX: v })}
              invalid={m.rulerX !== "" && hasResultError("across (X)")}
            />
            {layout.rulerY ? (
              <Field
                id="cal-ry"
                title="B: down ruler (mm)"
                hint={`should be ${layout.rulerY}`}
                value={m.rulerY}
                onChange={(v) => setM({ ...m, rulerY: v })}
                invalid={m.rulerY !== "" && hasResultError("down (Y)")}
              />
            ) : null}
            <Field
              id="cal-ex"
              title="C: left edge to line (mm)"
              hint={`should be ${layout.expectedEdge}; blank keeps the shift`}
              value={m.edgeX}
              onChange={(v) => setM({ ...m, edgeX: v })}
            />
            <Field
              id="cal-ey"
              title="D: top edge to line (mm)"
              hint={`should be ${layout.expectedEdge}; blank keeps the shift`}
              value={m.edgeY}
              onChange={(v) => setM({ ...m, edgeY: v })}
            />
          </div>
          {kind !== "thermal" && (
            <>
              <div style={note}>
                Unprintable margins: for each edge, the smallest box number that printed completely (blank = 0).
              </div>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                {["top", "right", "bottom", "left"].map((side) => (
                  <Field
                    key={side}
                    id={`cal-b-${side}`}
                    title={`${side} (mm)`}
                    value={bounds[side]}
                    onChange={(v) => setBounds({ ...bounds, [side]: v })}
                    width={70}
                    invalid={boundsResult.errors.some((e) => e.includes(`Unprintable ${side} margin`))}
                  />
                ))}
              </div>
            </>
          )}
          <Problems
            errors={[...(m.rulerX || m.rulerY ? result.errors : []), ...boundsResult.errors]}
            warnings={result.warnings}
          />
        </div>
      )}

      {step === 3 && (
        <div style={{ display: "grid", gap: 10 }}>
          {c ? (
            <>
              <table style={{ borderCollapse: "collapse", fontSize: 12 }}>
                <thead>
                  <tr>
                    {["", "Now", "New"].map((h) => (
                      <th key={h} style={{ ...label, textAlign: "left", padding: "4px 10px 4px 0" }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["Across scale", draft.scaleX, c.scaleX, ""],
                    ["Down scale", draft.scaleY, c.scaleY, ""],
                    ["Across shift", draft.offsetX, c.offsetX, " mm"],
                    ["Down shift", draft.offsetY, c.offsetY, " mm"],
                  ].map(([name, a, b, unit]) => (
                    <tr key={name}>
                      <th
                        scope="row"
                        style={{ padding: "3px 10px 3px 0", color: C.muted, fontWeight: 400, textAlign: "left" }}
                      >
                        {name}
                      </th>
                      <td style={{ padding: "3px 10px 3px 0" }}>
                        {a}
                        {unit}
                      </td>
                      <td style={{ padding: "3px 10px 3px 0", fontWeight: 700 }}>
                        {b}
                        {unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={note}>
                A 100 mm line drawn across will be sent as {(100 * c.scaleX).toFixed(2)} mm, so it prints at 100 mm.
                Dashed: the page as drawn. Blue: the corrected page, with the difference drawn 10 times bigger so you
                can see it.
              </div>
              <CorrectionDiagram pageW={paperDims.w} pageH={paperDims.h} correction={c} />
              <Problems errors={boundsResult.errors} warnings={result.warnings} />
            </>
          ) : (
            <Problems
              errors={[
                ...(result.errors.length ? result.errors : ["Type the measurements first."]),
                ...boundsResult.errors,
              ]}
            />
          )}
        </div>
      )}

      {step === 4 && (
        <div style={{ display: "grid", gap: 10 }}>
          <div style={note}>
            Save stores this correction as a new version of the profile and uses it for every {PAPER_FOR_KIND[kind]}{" "}
            print. Then print the test sheet again: both rulers should measure within ±0.5 mm of their length. Reset
            sets the profile back to 100% with no shift.
          </div>
          {!canSave && <Problems errors={saveBlockers} />}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button onClick={save} disabled={!canSave} style={{ ...button, opacity: canSave ? 1 : 0.5 }}>
              <Icon as={Save} size="sm" /> Save correction
            </button>
            <button onClick={reset} style={button}>
              <Icon as={RotateCcw} size="sm" /> Reset to no correction
            </button>
          </div>
          {profileId && (
            <div style={{ ...note, display: "flex", gap: 6 }}>
              <Icon as={CONCEPT_ICONS.success} size="sm" style={{ marginTop: 2 }} /> In use for {PAPER_FOR_KIND[kind]}:{" "}
              {draft.name}, version {draft.version}
              {draft.updatedAt ? `, saved ${new Date(draft.updatedAt).toLocaleString()}` : ""}.
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default CalibrationPanel;

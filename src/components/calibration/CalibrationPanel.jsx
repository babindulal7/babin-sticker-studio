import React, { useEffect, useId, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Save,
} from "lucide-react";
import { TEMPLATES, TEMPLATE_IDS, STORE_KEYS } from "../../config/tokens.js";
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
import { announceCalibrationChange, readSavedCalibration } from "./useCalibrationProfiles.js";
import { Button, ConfirmDialog, Field, IconButton, InlineAlert, Skeleton, StatusChip } from "../common/index.js";

// Printer calibration wizard (ST-04): choose a printer profile, print the test sheet, type in
// what the ruler measured, check the corrected geometry, then save or reset.
// Errors are inline alerts beside the action that failed. Success is a toast (showToast, from Settings).
// Nothing is saved until the saved profiles have loaded, so a save can never overwrite them with a blank.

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

// A millimetre measurement: decimal keypad on phones, and 44 px buttons that move it by 0.1 mm.
function MeasureField({ id, title, hint, value, onChange, invalid = false }) {
  const nudge = (delta) => {
    const base = Number(String(value).replace(",", "."));
    const start = String(value).trim() !== "" && Number.isFinite(base) ? base : 0;
    onChange(String(Math.round((start + delta) * 10) / 10));
  };
  return (
    <Field id={id} label={title} help={hint} className="prod-field-w">
      {(ids) => (
        <div className="prod-nudge">
          <IconButton ariaLabel={`Decrease ${title} by 0.1`} onClick={() => nudge(-0.1)}>
            <Minus size={16} aria-hidden="true" focusable="false" />
          </IconButton>
          <input
            {...ids}
            className="ui-input"
            inputMode="decimal"
            value={value}
            aria-invalid={invalid ? "true" : undefined}
            onChange={(e) => onChange(e.target.value)}
          />
          <IconButton ariaLabel={`Increase ${title} by 0.1`} onClick={() => nudge(0.1)}>
            <Plus size={16} aria-hidden="true" focusable="false" />
          </IconButton>
        </div>
      )}
    </Field>
  );
}

// Validation results: errors (role alert) and warnings (status) each in one inline block.
function Problems({ errors = [], warnings = [] }) {
  return (
    <>
      {errors.length > 0 && (
        <InlineAlert tone="error">
          <ul className="prod-list">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </InlineAlert>
      )}
      {warnings.length > 0 && (
        <InlineAlert tone="warn">
          <ul className="prod-list">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </InlineAlert>
      )}
    </>
  );
}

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
      className="prod-diagram"
      width={pageW * k + pad * 2}
      height={pageH * k + pad * 2}
      role="img"
      aria-label="Corrected page compared with the plain page"
    >
      <g transform={`translate(${pad},${pad})`}>
        <rect
          className="prod-diagram-plain"
          x={0}
          y={0}
          width={pageW * k}
          height={pageH * k}
          fill="none"
          strokeDasharray="4 3"
        />
        <rect
          className="prod-diagram-corrected"
          x={r.x * k}
          y={r.y * k}
          width={r.w * k}
          height={r.h * k}
          fill="none"
          strokeWidth={1.5}
        />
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
  const [alert, setAlert] = useState(null); // { tone: "error" | "info", text }
  const [confirmReset, setConfirmReset] = useState(false);
  const [loadError, setLoadError] = useState(null); // set when the saved profiles could not be read
  const [dropNote, setDropNote] = useState(null); // set when a saved profile is not valid and was not loaded
  const saveReasonId = useId();
  const loaded = store !== null;

  // A saved value that cannot be read is an error, not "no profiles saved": Save would overwrite it.
  useEffect(() => {
    let live = true;
    readSavedCalibration(STORE_KEYS.printerCalibration, loadPrinterProfiles).then((r) => {
      if (!live) return;
      if (r.ok) {
        setStore(r.value);
        if (r.dropped) setDropNote("A saved printer profile is not valid, so it was not loaded. Saving removes it.");
      } else {
        setLoadError(r.error);
      }
    });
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
  // Save needs loaded profiles, a correction, and in-range measurements and margins.
  const c = result.correction;
  const canSave = loaded && Boolean(c) && result.ok && boundsResult.ok;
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

  const go = (i) => {
    setAlert(null);
    setStep(i);
  };

  const printSheet = async () => {
    setAlert(null);
    const win = reservePrintWindow();
    const isElectron = Boolean(typeof window !== "undefined" && window.desktopPrint?.isElectron);
    const res = await executePrintHtml(sheetHtml(isElectron), "Printer calibration sheet", win);
    if (!res.ok) setAlert({ tone: "error", text: res.error || "Could not open the print dialog" });
  };

  const persist = async (profile, message) => {
    try {
      // Write onto the store as it is now. A backup restore can change it while the panel is open, and writing
      // the copy from mount would drop the restored profiles.
      const current = await readSavedCalibration(STORE_KEYS.printerCalibration, loadPrinterProfiles);
      if (!current.ok) throw new Error(current.error);
      const next = await savePrinterProfiles(upsertPrinterProfile(current.value, profile));
      setStore(next);
      setProfileId(profile.id);
      setDraft(profile);
      setDirty(false);
      // Save and Reset both end here. The typed measurements have been applied, so clear them, as
      // CutterCalibration.store does, so that a second Save cannot apply them again.
      setM(EMPTY_MEASUREMENTS);
      announceCalibrationChange();
      setAlert(null);
      showToast(message);
    } catch (err) {
      setAlert({ tone: "error", text: `Not saved: ${err.message}` });
    }
  };

  const save = () => {
    if (!store) return;
    if (!result.ok || !boundsResult.ok) {
      setAlert({ tone: "error", text: "Fix the measurements first." });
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
      setAlert({ tone: "error", text: `Not saved: ${err.message}` });
    }
  };

  const resetNow = () => {
    if (!store) return;
    persist(resetPrinterProfile(draft), `${draft.name} reset to no correction`);
  };

  const askReset = () => {
    if (!profileId) {
      setAlert({ tone: "info", text: "This profile has never been saved, so there is nothing to reset." });
      return;
    }
    setConfirmReset(true);
  };

  const loadingReason = loadError ? "Saved profiles could not be read." : "Saved profiles are still loading.";
  const saveReason = !loaded
    ? loadingReason
    : !c
      ? "Type the measurements first (step 3)."
      : !result.ok
        ? "Fix the measurements first (step 3)."
        : !boundsResult.ok
          ? "Fix the unprintable margins first."
          : "";
  const saveBlocked = !canSave;
  const notice = alert && (
    <InlineAlert tone={alert.tone} onDismiss={() => setAlert(null)}>
      {alert.text}
    </InlineAlert>
  );

  return (
    <section aria-label="Printer calibration" className="prod-cal">
      <div className="prod-row prod-chip-wrap">
        {loadError ? null : !loaded ? (
          <Skeleton height={32} />
        ) : profileId ? (
          <StatusChip tone="green" icon={CheckCircle2}>
            {`In use for ${PAPER_FOR_KIND[kind]}: ${draft.name}, version ${draft.version}${
              draft.updatedAt ? `, saved ${new Date(draft.updatedAt).toLocaleString()}` : ""
            }`}
          </StatusChip>
        ) : (
          <StatusChip tone="gray">Not calibrated</StatusChip>
        )}
      </div>

      {loadError && (
        <InlineAlert tone="error" role="alert">
          {`${loadError} Calibration is paused so the saved printer profiles are not overwritten. Reopen this screen to try again.`}
        </InlineAlert>
      )}

      {dropNote && (
        <InlineAlert tone="warn" title="A saved profile is not valid" onDismiss={() => setDropNote(null)}>
          {dropNote}
        </InlineAlert>
      )}

      <ol className="ui-steps prod-cal-steps" aria-label="Calibration steps">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={step === i ? "step" : undefined} data-done={i < step ? "true" : undefined}>
            <button type="button" className="prod-cal-step" disabled={!loaded} onClick={() => go(i)}>
              <span className="ui-step-n" aria-hidden="true">
                {i < step ? <Check size={14} aria-hidden="true" focusable="false" /> : i + 1}
              </span>
              {s}
            </button>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="prod-cal-body">
          <Field label="Printer type">
            <select className="ui-select" value={kind} onChange={(e) => requestProfileChange({ kind: e.target.value })}>
              {PRINTER_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Profile">
            <select
              className="ui-select"
              value={profileId}
              disabled={!loaded}
              onChange={(e) => requestProfileChange({ profileId: e.target.value })}
            >
              <option value="">New profile (not saved yet)</option>
              {profilesOfKind.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (version {p.version}){store?.active[kind] === p.id ? ", in use" : ""}
                </option>
              ))}
            </select>
          </Field>
          {pendingChange && (
            <InlineAlert
              tone="warn"
              role="alert"
              actions={
                <>
                  <Button variant="secondary" onClick={() => applyProfileChange(pendingChange)}>
                    Discard changes
                  </Button>
                  <Button variant="secondary" onClick={() => setPendingChange(null)}>
                    Keep editing
                  </Button>
                </>
              }
            >
              Discard unsaved changes?
            </InlineAlert>
          )}
          <Field label="Profile name">
            <input
              className="ui-input"
              value={draft.name}
              onChange={(e) => editDraft({ ...draft, name: e.target.value })}
            />
          </Field>
          <div className="prod-fields">
            <Field id="cal-dpi" label="Printer dpi">
              <input
                className="ui-input"
                inputMode="decimal"
                value={String(draft.dpi ?? "")}
                onChange={(e) => editDraft({ ...draft, dpi: Number(e.target.value) || null })}
              />
            </Field>
            {kind === "thermal" && (
              <>
                <Field label="Label on the roll">
                  <select className="ui-select" value={rollTemplate} onChange={(e) => setRollTemplate(e.target.value)}>
                    {TEMPLATE_IDS.map((id) => (
                      <option key={id} value={id}>
                        {TEMPLATES[id].name} ({TEMPLATES[id].size})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field id="cal-gap" label="Gap between labels (mm)">
                  <input
                    className="ui-input"
                    inputMode="decimal"
                    value={String(draft.gapMm ?? "")}
                    onChange={(e) => editDraft({ ...draft, gapMm: Number(e.target.value) || 0 })}
                  />
                </Field>
              </>
            )}
          </div>
          <Field label="Notes (paper, driver settings, media)">
            <textarea
              className="ui-textarea"
              value={draft.notes}
              onChange={(e) => editDraft({ ...draft, notes: e.target.value })}
              rows={2}
            />
          </Field>
          <p className="prod-note">
            Current correction: across ×{draft.scaleX}, down ×{draft.scaleY}, shift {draft.offsetX} mm across and{" "}
            {draft.offsetY} mm down.
            {kind === "thermal" &&
              " Thermal printers: set the label size and gap in the printer driver to match the roll; this app does not change driver settings."}
          </p>
        </div>
      )}

      {step === 1 && (
        <div className="prod-cal-body">
          <InlineAlert tone="warn">
            In the print dialog choose <strong>100% / Actual size</strong>. Turn <strong>off</strong> "Fit to page",
            "Shrink to fit", "Scale to fit" and borderless printing, in both the browser dialog and the printer driver.
            Driver scaling makes every measurement wrong.
          </InlineAlert>
          <p className="prod-note">
            Paper: {paperDims.name} ({paperDims.w} × {paperDims.h} mm).{" "}
            {profileId
              ? `The sheet prints through "${draft.name}" version ${draft.version}, so a well-calibrated printer gives exact rulers.`
              : "The sheet prints with no correction, so it shows the printer's own error."}
          </p>
          <div className="prod-row">
            <Button variant="secondary" leftIcon={<Printer size={16} />} onClick={printSheet}>
              Print test sheet
            </Button>
            <Button
              variant="secondary"
              leftIcon={<Download size={16} />}
              onClick={() => downloadTextFile(`babin-printer-calibration-${kind}.html`, sheetHtml(true), "text/html")}
            >
              Save test sheet (.html)
            </Button>
          </div>
          {notice}
        </div>
      )}

      {step === 2 && (
        <div className="prod-cal-body">
          <p className="prod-note">
            Measure with a steel ruler, to half a millimetre.{" "}
            {kind === "thermal"
              ? `The short rulers should be ${layout.rulerX} mm and ${layout.rulerY || "–"} mm; the ruler start lines should be ${layout.expectedEdge} mm from the left and top label edges.`
              : "Ruler A and B should measure 100 mm; lines C and D should be 10 mm from the paper edges."}
          </p>
          <div className="prod-fields">
            <MeasureField
              id="cal-rx"
              title="A: across ruler (mm)"
              hint={`should be ${layout.rulerX}`}
              value={m.rulerX}
              onChange={(v) => setM({ ...m, rulerX: v })}
              invalid={m.rulerX !== "" && hasResultError("across (X)")}
            />
            {layout.rulerY ? (
              <MeasureField
                id="cal-ry"
                title="B: down ruler (mm)"
                hint={`should be ${layout.rulerY}`}
                value={m.rulerY}
                onChange={(v) => setM({ ...m, rulerY: v })}
                invalid={m.rulerY !== "" && hasResultError("down (Y)")}
              />
            ) : null}
            <MeasureField
              id="cal-ex"
              title="C: left edge to line (mm)"
              hint={`should be ${layout.expectedEdge}; blank keeps the shift`}
              value={m.edgeX}
              onChange={(v) => setM({ ...m, edgeX: v })}
            />
            <MeasureField
              id="cal-ey"
              title="D: top edge to line (mm)"
              hint={`should be ${layout.expectedEdge}; blank keeps the shift`}
              value={m.edgeY}
              onChange={(v) => setM({ ...m, edgeY: v })}
            />
          </div>
          {kind !== "thermal" && (
            <>
              <p className="prod-note">
                Unprintable margins: for each edge, the smallest box number that printed completely (blank = 0).
              </p>
              <div className="prod-fields">
                {["top", "right", "bottom", "left"].map((side) => (
                  <Field key={side} id={`cal-b-${side}`} label={`${side} (mm)`}>
                    <input
                      className="ui-input"
                      inputMode="decimal"
                      value={bounds[side]}
                      aria-invalid={
                        boundsResult.errors.some((e) => e.includes(`Unprintable ${side} margin`)) ? "true" : undefined
                      }
                      onChange={(e) => setBounds({ ...bounds, [side]: e.target.value })}
                    />
                  </Field>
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
        <div className="prod-cal-body">
          {c ? (
            <>
              <div className="ui-table-wrap">
                <table className="ui-table" data-density="compact">
                  <thead>
                    <tr>
                      <th scope="col" />
                      <th scope="col">Now</th>
                      <th scope="col">New</th>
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
                        <th scope="row">{name}</th>
                        <td className="num">
                          {a}
                          {unit}
                        </td>
                        <td className="num">
                          <strong>
                            {b}
                            {unit}
                          </strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="prod-note">
                A 100 mm line drawn across will be sent as {(100 * c.scaleX).toFixed(2)} mm, so it prints at 100 mm.
                Dashed: the page as drawn. Blue: the corrected page, with the difference drawn 10 times bigger so you
                can see it.
              </p>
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
        <div className="prod-cal-body">
          <p className="prod-note">
            Save stores this correction as a new version of the profile and uses it for every {PAPER_FOR_KIND[kind]}{" "}
            print. Then print the test sheet again: both rulers should measure within ±0.5 mm of their length. Reset
            sets the profile back to 100% with no shift.
          </p>
          {!canSave && loaded && <Problems errors={saveBlockers} />}
          <div className="prod-row">
            <Button
              variant="primary"
              tall
              leftIcon={<Save size={16} />}
              disabled={saveBlocked}
              aria-describedby={saveReasonId}
              onClick={save}
            >
              Save correction
            </Button>
            <Button variant="danger" leftIcon={<RotateCcw size={16} />} disabled={!loaded} onClick={askReset}>
              Reset to no correction
            </Button>
          </div>
          <p id={saveReasonId} className="prod-reason">
            {saveBlocked ? saveReason : ""}
          </p>
          {notice}
        </div>
      )}

      <div className="prod-cal-footer">
        <div className="prod-cal-footer-group">
          <Button
            variant="secondary"
            disabled={step === 0}
            onClick={() => go(step - 1)}
            leftIcon={<ChevronLeft size={16} />}
          >
            Back
          </Button>
        </div>
        {step < STEPS.length - 1 && (
          <div className="prod-cal-footer-group">
            <Button
              variant="secondary"
              disabled={!loaded}
              onClick={() => go(step + 1)}
              rightIcon={<ChevronRight size={16} />}
            >
              {`Next: ${STEPS[step + 1]}`}
            </Button>
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false);
          resetNow();
        }}
        title="Reset to no correction?"
        message={`Reset "${draft.name}" to no correction (100%, no shift)?`}
        confirmText="Reset to no correction"
        cancelText="Keep it"
        variant="danger"
      />
    </section>
  );
}

export default CalibrationPanel;

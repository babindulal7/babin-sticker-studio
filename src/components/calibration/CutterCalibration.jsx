import React, { useEffect, useId, useMemo, useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, Check, Download, Minus, Plus, RotateCcw, Save } from "lucide-react";
import {
  DEFAULT_CUTTER_PROFILE,
  ORIGIN_CORNERS,
  MAX_OVERCUT_MM,
  validateCutterProfile,
  computeCutterCorrection,
  resetCutterProfile,
  buildAlignmentTestHpgl,
  buildMeasureTestHpgl,
  downloadTextFile,
} from "../../utils/cutterUtils.js";
import { loadCutterProfile, saveCutterProfile } from "../../utils/calibration.js";
import { STORE_KEYS } from "../../config/tokens.js";
import { announceCalibrationChange, readSavedCalibration } from "./useCalibrationProfiles.js";
import { Button, ConfirmDialog, Field, IconButton, InlineAlert, Skeleton, StatusChip } from "../common/index.js";

// Vinyl cutter calibration wizard (ST-05). The app only makes files: the operator sends them to the
// cutter. Blade depth, force and speed are set on the cutter itself and are shown here as notes.
// Errors are inline alerts beside the action that failed. Success is a toast (showToast, from Settings).
// Nothing is saved until the saved profile has loaded, so a save can never overwrite it with defaults.

const STEPS = ["Cutter profile", "Test files", "Measurements", "Save or reset"];

const num = (v) => {
  const n = Number(String(v).replace(",", "."));
  return String(v).trim() === "" || !Number.isFinite(n) ? NaN : n;
};

// A millimetre measurement: decimal keypad on phones, and 44 px buttons that move it by 0.1 mm.
function MeasureField({ id, title, hint, value, onChange }) {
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

// Validation results: errors and warnings each in one inline block. Errors are announced assertively only after
// a save attempt; while the operator is still typing they are polite (role="status").
function Problems({ errors = [], warnings = [], assertive = false }) {
  return (
    <>
      {errors.length > 0 && (
        <InlineAlert tone="error" role={assertive ? "alert" : "status"}>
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

export function CutterCalibration({
  showToast = () => {},
  onProfileChange = () => {},
  isPhone = false,
  isMobile = false,
}) {
  // Touch-size floor (44 px) on phones and small screens: set on the root, styled in production.js.
  const touch = isPhone || isMobile ? "true" : undefined;
  const [step, setStep] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(null); // null = nothing saved, the default is in use
  const [draft, setDraft] = useState({ ...DEFAULT_CUTTER_PROFILE });
  const [form, setForm] = useState({ unitsPerMm: "40", overcutMm: "1" });
  const [m, setM] = useState({
    lineX: "",
    lineY: "",
    diagonal: "",
    originErrorX: "",
    originErrorY: "",
  });
  const [alert, setAlert] = useState(null); // { tone: "error" | "info", text }
  const [confirmReset, setConfirmReset] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [loadError, setLoadError] = useState(null); // set when the saved profile could not be read
  const [dropNote, setDropNote] = useState(null); // set when the saved profile is not valid and was not loaded
  const saveReasonId = useId();

  // A saved value that cannot be read is an error, not "no profile saved": Save would overwrite it with defaults.
  useEffect(() => {
    let live = true;
    readSavedCalibration(STORE_KEYS.cutterCalibration, loadCutterProfile).then((r) => {
      if (!live) return;
      if (!r.ok) {
        setLoadError(r.error);
        return;
      }
      if (r.dropped) setDropNote("The saved cutter profile is not valid, so it was not loaded. Saving replaces it.");
      const p = r.value;
      setSaved(p);
      const base = p || { ...DEFAULT_CUTTER_PROFILE };
      setDraft(base);
      setForm({ unitsPerMm: String(base.unitsPerMm), overcutMm: String(base.overcutMm) });
      setLoaded(true);
    });
    return () => {
      live = false;
    };
  }, []);

  // the profile with the typed units and overcut, checked
  const editing = useMemo(
    () => ({ ...draft, unitsPerMm: num(form.unitsPerMm), overcutMm: num(form.overcutMm) }),
    [draft, form]
  );
  const profileErrors = validateCutterProfile(editing);
  const profileInvalid = profileErrors.length > 0;
  const anyMeasured = Object.values(m).some((v) => String(v).trim() !== "");
  const result = useMemo(() => {
    if (profileErrors.length) return { ok: false, errors: [], warnings: [], profile: null };
    return computeCutterCorrection(m, editing);
  }, [m, editing, profileErrors.length]);

  const go = (i) => {
    setAlert(null);
    setStep(i);
  };

  const download = (name, make) => {
    if (profileErrors.length) {
      setAlert({ tone: "error", text: "Fix the cutter profile first." });
      return;
    }
    setAlert(null);
    downloadTextFile(name, make(editing), "application/octet-stream");
  };

  const store = async (profile, message) => {
    if (!loaded) return; // nothing is written until the saved profile has loaded
    try {
      const clean = await saveCutterProfile(profile);
      setSaved(clean);
      setDraft(clean);
      setM({ lineX: "", lineY: "", diagonal: "", originErrorX: "", originErrorY: "" });
      announceCalibrationChange();
      onProfileChange(clean);
      setAlert(null);
      showToast(message);
    } catch (err) {
      setAlert({ tone: "error", text: `Not saved: ${err.message}` });
    }
  };

  const save = () => {
    setAttempted(true);
    if (profileErrors.length || !result.ok) {
      setAlert({ tone: "error", text: "Fix the profile or measurements first." });
      return;
    }
    store(result.profile, `Cutter profile saved, version ${result.profile.version}`);
  };

  const resetNow = () => {
    store(resetCutterProfile(editing), "Cutter correction reset to 100%, no shift");
  };

  const saveBlocked = !loaded || !result.ok;
  const saveReason = !loaded
    ? loadError
      ? "Saved profile could not be read."
      : "Saved profile is still loading."
    : !result.ok
      ? "Fix the profile or measurements first."
      : "";
  const notice = alert && (
    <InlineAlert tone={alert.tone} onDismiss={() => setAlert(null)}>
      {alert.text}
    </InlineAlert>
  );

  return (
    <section aria-label="Vinyl cutter calibration" className="prod-cal" data-touch={touch}>
      <div className="prod-row prod-chip-wrap">
        {loadError ? null : !loaded ? (
          <Skeleton height={32} />
        ) : saved ? (
          <StatusChip tone="green" icon={CheckCircle2}>
            {`In use: ${saved.name}, version ${saved.version}`}
          </StatusChip>
        ) : (
          <StatusChip tone="gray">Not calibrated: the default is in use (40 units per mm, no correction)</StatusChip>
        )}
      </div>

      {loadError && (
        <InlineAlert tone="error" role="alert">
          {`${loadError} Calibration is paused so the saved cutter profile is not overwritten. Reopen this screen to try again.`}
        </InlineAlert>
      )}

      {dropNote && (
        <InlineAlert tone="warn" title="A saved profile is not valid" onDismiss={() => setDropNote(null)}>
          {dropNote}
        </InlineAlert>
      )}

      <ol className="ui-steps prod-cal-steps" aria-label="Cutter calibration steps">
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
          <Field label="Profile name">
            <input
              className="ui-input"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </Field>
          <div className="prod-fields">
            <Field id="cut-upm" label="HP-GL units per mm" help="40 for most cutters">
              <input
                className="ui-input"
                inputMode="decimal"
                value={form.unitsPerMm}
                onChange={(e) => setForm({ ...form, unitsPerMm: e.target.value })}
              />
            </Field>
            <Field id="cut-over" label="Overcut (mm)" help={`0 to ${MAX_OVERCUT_MM}; closes each cut`}>
              <input
                className="ui-input"
                inputMode="decimal"
                value={form.overcutMm}
                onChange={(e) => setForm({ ...form, overcutMm: e.target.value })}
              />
            </Field>
            <Field label="Origin mark">
              <select
                className="ui-select"
                value={draft.corner}
                onChange={(e) => setDraft({ ...draft, corner: e.target.value })}
              >
                {Object.entries(ORIGIN_CORNERS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Notes: blade, force, speed, material">
            <textarea
              className="ui-textarea"
              value={draft.notes || ""}
              onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              rows={2}
            />
          </Field>
          <p className="prod-note">
            Blade depth, force and speed are set on the cutter (Setup and Test keys), not by this app; write what works
            in the notes. Leave the cutter's own X/Y Scale in its Setup menu at 10000 (that means 100%) and correct
            here, so there is one place to look. The origin mark chosen in Print for each job is what the cut file uses.
          </p>
          {!loadError && (
            <p className="prod-note">
              Now in use:{" "}
              {saved
                ? `${saved.name}, version ${saved.version}: X ×${saved.scaleX}, Y ×${saved.scaleY}, origin shift ${saved.offsetX} / ${saved.offsetY} mm`
                : "the default (40 units per mm, no correction)"}
              .
            </p>
          )}
          <Problems errors={profileErrors} />
        </div>
      )}

      {step === 1 && (
        <div className="prod-cal-body">
          <ol className="prod-cal-numbers">
            <li>
              <strong>Pen first.</strong> Fit a pen (or the blade retracted with very low force) and plain paper. Never
              start on real stock.
            </li>
            <li>
              Measure test: set the origin anywhere on the paper, send the file. It draws one 100 mm line along the
              cutter's X and one along its Y, nothing else.
            </li>
            <li>
              Alignment test: print a cutter sheet from Print (vinyl cutter marks ON), load it, set the origin on the
              centre of the ORIGIN mark, send the file. Its two 5 mm lines should sit on the printed X and Y arms.
            </li>
            <li>
              <strong>Then scrap.</strong> Repeat both on scrap sticker material with the blade, force low enough to cut
              the vinyl but not the backing (use the Test key on a spare corner).
            </li>
            <li>
              <strong>Then one real A4 sheet</strong> from Print, once the numbers are saved.
            </li>
          </ol>
          {profileInvalid && (
            <p className="prod-reason">
              Fix the cutter profile on step 1 first. The test files stay off until it is valid.
            </p>
          )}
          <Problems errors={profileErrors} assertive={attempted} />
          <div className="prod-row">
            <Button
              variant="secondary"
              disabled={profileInvalid}
              leftIcon={<Download size={16} />}
              onClick={() => download("babin-cutter-measure-test.plt", (p) => buildMeasureTestHpgl(p))}
            >
              Measure test (.plt)
            </Button>
            <Button
              variant="secondary"
              disabled={profileInvalid}
              leftIcon={<Download size={16} />}
              onClick={() => download("babin-cutter-alignment-test.plt", (p) => buildAlignmentTestHpgl(p))}
            >
              Alignment test (.plt)
            </Button>
          </div>
          <p className="prod-note">
            Both files use the profile as it is now. After saving a correction, run them again to check.
          </p>
          {notice}
        </div>
      )}

      {step === 2 && (
        <div className="prod-cal-body">
          <p className="prod-note">From the measure test (blank keeps the current value):</p>
          <div className="prod-fields">
            <MeasureField
              id="cut-lx"
              title="X line (mm)"
              hint="should be 100"
              value={m.lineX}
              onChange={(v) => setM({ ...m, lineX: v })}
            />
            <MeasureField
              id="cut-ly"
              title="Y line (mm)"
              hint="should be 100"
              value={m.lineY}
              onChange={(v) => setM({ ...m, lineY: v })}
            />
            <MeasureField
              id="cut-diag"
              title="End to end (mm)"
              hint="optional, square check: about 141.4"
              value={m.diagonal}
              onChange={(v) => setM({ ...m, diagonal: v })}
            />
          </div>
          <p className="prod-note">
            From the alignment test: how far the corner where the two cuts meet is from the centre of the ORIGIN mark,
            measured along the printed X arm and along the Y arm. Positive if the corner is past the centre in the arm's
            direction, negative if it is short of it.
          </p>
          <div className="prod-fields">
            <MeasureField
              id="cut-ox"
              title="Origin error along X (mm)"
              value={m.originErrorX}
              onChange={(v) => setM({ ...m, originErrorX: v })}
            />
            <MeasureField
              id="cut-oy"
              title="Origin error along Y (mm)"
              value={m.originErrorY}
              onChange={(v) => setM({ ...m, originErrorY: v })}
            />
          </div>
          <p className="prod-note">
            Skew is only checked, never corrected: if the lines are not square, reload the sheet straight.
          </p>
          {profileInvalid && (
            <p className="prod-reason">The test files stay off until the cutter profile is valid. Fix it on step 1.</p>
          )}
          <Problems errors={profileErrors} assertive={attempted} />
          <Problems errors={anyMeasured ? result.errors : []} warnings={result.warnings} assertive={attempted} />
        </div>
      )}

      {step === 3 && (
        <div className="prod-cal-body">
          {result.ok && result.profile ? (
            <p className="prod-note">
              New correction: X ×{result.profile.scaleX}, Y ×{result.profile.scaleY}, origin shift{" "}
              {result.profile.offsetX} mm along X and {result.profile.offsetY} mm along Y, {result.profile.unitsPerMm}{" "}
              units per mm, overcut {result.profile.overcutMm} mm. Saved as version {result.profile.version}.
            </p>
          ) : (
            <Problems
              assertive={attempted}
              errors={
                result.errors.length
                  ? result.errors
                  : profileErrors.length
                    ? profileErrors
                    : ["Check the profile and measurements."]
              }
            />
          )}
          <div className="prod-row">
            <Button
              variant="primary"
              tall
              leftIcon={<Save size={16} />}
              disabled={saveBlocked}
              aria-describedby={saveReasonId}
              onClick={save}
            >
              Save cutter profile
            </Button>
            <Button
              variant="danger"
              leftIcon={<RotateCcw size={16} />}
              disabled={!loaded}
              onClick={() => setConfirmReset(true)}
            >
              Reset to no correction
            </Button>
          </div>
          <p id={saveReasonId} className="prod-reason">
            {saveBlocked ? saveReason : ""}
          </p>
          {saved && (
            <p className="prod-note">
              Cut files from Print use {saved.name}, version {saved.version}.
            </p>
          )}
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
        message="Reset the cutter correction to 100% with no origin shift?"
        confirmText="Reset to no correction"
        cancelText="Keep it"
        variant="danger"
      />
    </section>
  );
}

export default CutterCalibration;

import React, { useEffect, useMemo, useState } from "react";
import { Download, RotateCcw, Save } from "lucide-react";
import { C } from "../../config/tokens.js";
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
import { announceCalibrationChange } from "./useCalibrationProfiles.js";
import { Icon, CONCEPT_ICONS } from "../common/Icon.jsx";
import { Button } from "../common/Button.jsx";

// Vinyl cutter calibration wizard (ST-05). The app only makes files: the operator sends them to the
// cutter. Blade depth, force and speed are set on the cutter itself and are shown here as notes.

const STEPS = ["Cutter profile", "Test files", "Measurements", "Save or reset"];
// No outline override here: the global focus-visible outline must reach every control.
const box = {
  background: "var(--control)",
  border: `1px solid ${C.border}`,
  borderRadius: 5,
  color: C.white,
  fontSize: 12,
  padding: "6px 8px",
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

function Field({ id, title, hint, value, onChange, width = 110, touch = {} }) {
  return (
    <label htmlFor={id} style={{ display: "grid", gap: 4 }}>
      <span style={label}>{title}</span>
      <input
        id={id}
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{ ...box, width, ...touch }}
      />
      {hint && <span style={{ ...note, fontSize: 10 }}>{hint}</span>}
    </label>
  );
}

// Errors are announced assertively only after a save attempt; warnings and live typing stay polite.
function Messages({ errors = [], warnings = [], assertive = false }) {
  if (!errors.length && !warnings.length) return null;
  return (
    <div style={{ display: "grid", gap: 4 }}>
      {errors.length > 0 && (
        <div role={assertive ? "alert" : "status"} style={{ display: "grid", gap: 4 }}>
          {errors.map((e) => (
            <div key={e} style={{ ...note, color: C.red, display: "flex", gap: 6 }}>
              <Icon as={CONCEPT_ICONS.error} size="xs" style={{ marginTop: 2 }} /> {e}
            </div>
          ))}
        </div>
      )}
      {warnings.length > 0 && (
        <div role="status" style={{ display: "grid", gap: 4 }}>
          {warnings.map((w) => (
            <div key={w} style={{ ...note, color: C.orange, display: "flex", gap: 6 }}>
              <Icon as={CONCEPT_ICONS.warning} size="xs" style={{ marginTop: 2 }} /> {w}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const num = (v) => {
  const n = Number(String(v).replace(",", "."));
  return String(v).trim() === "" || !Number.isFinite(n) ? NaN : n;
};

export function CutterCalibration({
  showToast = () => {},
  onProfileChange = () => {},
  isPhone = false,
  isMobile = false,
}) {
  const [step, setStep] = useState(0);
  const [saved, setSaved] = useState(null); // null = nothing saved, the default is in use
  const [draft, setDraft] = useState({ ...DEFAULT_CUTTER_PROFILE });
  const [form, setForm] = useState({ unitsPerMm: "40", overcutMm: "1" });
  const [attempted, setAttempted] = useState(false);
  const [m, setM] = useState({
    lineX: "",
    lineY: "",
    diagonal: "",
    originErrorX: "",
    originErrorY: "",
  });

  // Touch-size floor (44px) on phones and small screens.
  const touch = isPhone || isMobile ? { minHeight: 44 } : {};

  useEffect(() => {
    let live = true;
    loadCutterProfile().then((p) => {
      if (!live) return;
      setSaved(p);
      const base = p || { ...DEFAULT_CUTTER_PROFILE };
      setDraft(base);
      setForm({ unitsPerMm: String(base.unitsPerMm), overcutMm: String(base.overcutMm) });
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

  const download = (name, make) => {
    if (profileErrors.length) {
      showToast("Fix the cutter profile first.", "error");
      return;
    }
    downloadTextFile(name, make(editing), "application/octet-stream");
  };

  const store = async (profile, message) => {
    try {
      const clean = await saveCutterProfile(profile);
      setSaved(clean);
      setDraft(clean);
      setM({ lineX: "", lineY: "", diagonal: "", originErrorX: "", originErrorY: "" });
      announceCalibrationChange();
      onProfileChange(clean);
      showToast(message);
    } catch (err) {
      showToast(`Not saved: ${err.message}`, "error");
    }
  };

  const save = () => {
    setAttempted(true);
    if (profileErrors.length || !result.ok) {
      showToast("Fix the profile or measurements first.", "error");
      return;
    }
    store(result.profile, `Cutter profile saved, version ${result.profile.version}`);
  };

  const reset = () => {
    if (
      typeof window !== "undefined" &&
      window.confirm &&
      !window.confirm("Reset the cutter correction to 100% with no origin shift?")
    )
      return;
    store(resetCutterProfile(editing), "Cutter correction reset to 100%, no shift");
  };

  return (
    <section aria-label="Vinyl cutter calibration" style={{ display: "grid", gap: 14, color: C.white, fontSize: 12 }}>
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
                ...touch,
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
            <span style={label}>Profile name</span>
            <input
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              style={{ ...box, ...touch }}
            />
          </label>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Field
              id="cut-upm"
              title="HP-GL units per mm"
              hint="40 for most cutters"
              value={form.unitsPerMm}
              onChange={(v) => setForm({ ...form, unitsPerMm: v })}
              width={80}
              touch={touch}
            />
            <Field
              id="cut-over"
              title="Overcut (mm)"
              hint={`0 to ${MAX_OVERCUT_MM}; closes each cut`}
              value={form.overcutMm}
              onChange={(v) => setForm({ ...form, overcutMm: v })}
              width={80}
              touch={touch}
            />
            <label style={{ display: "grid", gap: 4 }}>
              <span style={label}>Origin mark</span>
              <select
                value={draft.corner}
                onChange={(e) => setDraft({ ...draft, corner: e.target.value })}
                style={{ ...box, ...touch }}
              >
                {Object.entries(ORIGIN_CORNERS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label style={{ display: "grid", gap: 4 }}>
            <span style={label}>Notes: blade, force, speed, material</span>
            <textarea
              value={draft.notes || ""}
              onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              rows={2}
              style={{ ...box, resize: "vertical", ...touch }}
            />
          </label>
          <div style={note}>
            Blade depth, force and speed are set on the cutter (Setup and Test keys), not by this app; write what works
            in the notes. Leave the cutter's own X/Y Scale in its Setup menu at 10000 (that means 100%) and correct
            here, so there is one place to look. The origin mark chosen in Print for each job is what the cut file uses.
          </div>
          <div style={note}>
            Now in use:{" "}
            {saved
              ? `${saved.name}, version ${saved.version}: X ×${saved.scaleX}, Y ×${saved.scaleY}, origin shift ${saved.offsetX} / ${saved.offsetY} mm`
              : "the default (40 units per mm, no correction)"}
            .
          </div>
          <Messages errors={profileErrors} />
        </div>
      )}

      {step === 1 && (
        <div style={{ display: "grid", gap: 10 }}>
          <ol style={{ ...note, margin: 0, paddingLeft: 18 }}>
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
          {profileInvalid && <div style={{ ...note, color: C.red }}>Fix the cutter profile on step 1 first.</div>}
          <Messages errors={profileErrors} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              onClick={() => download("babin-cutter-measure-test.plt", (p) => buildMeasureTestHpgl(p))}
              disabled={profileInvalid}
              aria-disabled={profileInvalid ? "true" : undefined}
              style={{
                ...button,
                ...touch,
                opacity: profileInvalid ? 0.5 : 1,
                cursor: profileInvalid ? "not-allowed" : "pointer",
              }}
            >
              <Icon as={Download} /> Measure test (.plt)
            </button>
            <button
              onClick={() => download("babin-cutter-alignment-test.plt", (p) => buildAlignmentTestHpgl(p))}
              disabled={profileInvalid}
              aria-disabled={profileInvalid ? "true" : undefined}
              style={{
                ...button,
                ...touch,
                opacity: profileInvalid ? 0.5 : 1,
                cursor: profileInvalid ? "not-allowed" : "pointer",
              }}
            >
              <Icon as={Download} /> Alignment test (.plt)
            </button>
          </div>
          <div style={note}>
            Both files use the profile as it is now. After saving a correction, run them again to check.
          </div>
        </div>
      )}

      {step === 2 && (
        <div style={{ display: "grid", gap: 12 }}>
          <div style={note}>From the measure test (blank keeps the current value):</div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Field
              id="cut-lx"
              title="X line (mm)"
              hint="should be 100"
              value={m.lineX}
              onChange={(v) => setM({ ...m, lineX: v })}
              touch={touch}
            />
            <Field
              id="cut-ly"
              title="Y line (mm)"
              hint="should be 100"
              value={m.lineY}
              onChange={(v) => setM({ ...m, lineY: v })}
              touch={touch}
            />
            <Field
              id="cut-diag"
              title="End to end (mm)"
              hint="optional, square check: about 141.4"
              value={m.diagonal}
              onChange={(v) => setM({ ...m, diagonal: v })}
              touch={touch}
            />
          </div>
          <div style={note}>
            From the alignment test: how far the corner where the two cuts meet is from the centre of the ORIGIN mark,
            measured along the printed X arm and along the Y arm. Positive if the corner is past the centre in the arm's
            direction, negative if it is short of it.
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Field
              id="cut-ox"
              title="Origin error along X (mm)"
              value={m.originErrorX}
              onChange={(v) => setM({ ...m, originErrorX: v })}
              touch={touch}
            />
            <Field
              id="cut-oy"
              title="Origin error along Y (mm)"
              value={m.originErrorY}
              onChange={(v) => setM({ ...m, originErrorY: v })}
              touch={touch}
            />
          </div>
          <div style={note}>
            Skew is only checked, never corrected: if the lines are not square, reload the sheet straight.
          </div>
          {profileInvalid && (
            <div style={{ ...note, color: C.red }}>
              The test files stay off until the cutter profile is valid. Fix the cutter profile on step 1 first.
            </div>
          )}
          <Messages errors={profileErrors} />
          <Messages errors={anyMeasured ? result.errors : []} warnings={result.warnings} assertive={attempted} />
        </div>
      )}

      {step === 3 && (
        <div style={{ display: "grid", gap: 10 }}>
          {result.ok && result.profile ? (
            <div style={note}>
              New correction: X ×{result.profile.scaleX}, Y ×{result.profile.scaleY}, origin shift{" "}
              {result.profile.offsetX} mm along X and {result.profile.offsetY} mm along Y, {result.profile.unitsPerMm}{" "}
              units per mm, overcut {result.profile.overcutMm} mm. Saved as version {result.profile.version}.
            </div>
          ) : (
            <Messages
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
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Button
              variant="primary"
              size="md"
              onClick={save}
              aria-disabled={!result.ok ? "true" : undefined}
              leftIcon={<Icon as={Save} />}
              style={!result.ok ? { ...touch, opacity: 0.5, cursor: "not-allowed" } : touch}
            >
              Save cutter profile
            </Button>
            <Button variant="secondary" size="md" onClick={reset} leftIcon={<Icon as={RotateCcw} />} style={touch}>
              Reset to no correction
            </Button>
          </div>
          {saved && (
            <div style={{ ...note, display: "flex", gap: 6 }}>
              <Icon as={CONCEPT_ICONS.success} size="xs" style={{ marginTop: 2 }} /> Cut files from Print use{" "}
              {saved.name}, version {saved.version}.
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default CutterCalibration;

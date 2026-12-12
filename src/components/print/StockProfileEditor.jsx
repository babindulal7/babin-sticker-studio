// The stock profile in use for this paper, a choice between the saved profiles for it, and a form to
// change it. "Save changes" makes the next version of the same profile; "Save as new stock" keeps the
// old one and adds a copy under the name given. Unsaved edits are kept for each profile, so choosing
// another profile and then coming back restores them.
import React, { useCallback, useEffect, useState } from "react";
import { C } from "../../config/tokens.js";
import { readNumber } from "../../utils/calibration.js";
import {
  SHEET_DEFAULT_GAP_MM,
  SHEET_DEFAULT_MARGIN_MM,
  describeMedia,
  duplicateMediaProfile,
  newVersionOf,
  validateMediaProfile,
} from "../../utils/mediaProfiles.js";

// Touch targets are at least 32px tall.
const labelStyle = {
  display: "block",
  fontSize: 10,
  fontWeight: 700,
  color: C.muted,
  textTransform: "uppercase",
  marginBottom: 3,
};
const fieldStyle = {
  width: "100%",
  minHeight: 32,
  padding: "6px 8px",
  background: "var(--control)",
  border: `1px solid ${C.border}`,
  borderRadius: 5,
  color: C.white,
  fontSize: 11,
  boxSizing: "border-box",
};
const invalidFieldStyle = { ...fieldStyle, border: `1px solid ${C.red}` };
const buttonStyle = {
  minHeight: 32,
  padding: "7px 8px",
  background: "var(--control)",
  border: `1px solid ${C.border}`,
  borderRadius: 5,
  color: C.white,
  fontSize: 11,
  fontWeight: 700,
  cursor: "pointer",
};
const summaryStyle = { cursor: "pointer", color: C.white, fontWeight: 700, minHeight: 32, lineHeight: "32px" };
const twoColumns = { display: "grid", gap: 6, gridTemplateColumns: "1fr 1fr" };

// A blank box means "not set": the profile then uses its default, or Settings.
const blankOr = (text) => (String(text).trim() === "" ? null : readNumber(String(text)));
const shown = (value) => (value == null ? "" : String(value));

// The form field that each validation message is about, so the message can name it and mark its input.
const PROBLEM_FIELDS = [
  [/name/i, "name"],
  [/margin/i, "marginMm"],
  [/gap/i, "gapMm"],
  [/bleed/i, "bleedMm"],
  [/label length/i, "labelLengthMm"],
  [/label width|roll width/i, "rollWidthMm"],
  [/continuous or die-cut/i, "geometry"],
];
const FIELD_LABELS = {
  name: "Name",
  geometry: "Labels on the roll",
  marginMm: "Margin",
  gapMm: "Gap",
  bleedMm: "Bleed",
  rollWidthMm: "Roll or label width",
  labelLengthMm: "Label length",
};
function problemFor(message) {
  const hit = PROBLEM_FIELDS.find(([pattern]) => pattern.test(message));
  return { field: hit ? hit[1] : null, message };
}

function NumberField({ id, text, value, placeholder, invalid, onChange }) {
  return (
    <div>
      <label htmlFor={id} style={labelStyle}>
        {text}
      </label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        aria-invalid={invalid ? "true" : undefined}
        onChange={(e) => onChange(e.target.value)}
        style={invalid ? invalidFieldStyle : fieldStyle}
      />
    </div>
  );
}

function StockEditForm({ media, kept, onDraftChange, onSave }) {
  const idFor = (key) => `stock-${media.id}-${key}`;
  const [name, setName] = useState(kept ? kept.name : media.name);
  const [notes, setNotes] = useState(kept ? kept.notes : media.notes || "");
  const [geometry, setGeometry] = useState(kept ? kept.geometry : media.geometry || "continuous");
  const [text, setText] = useState(
    kept
      ? kept.text
      : {
          marginMm: shown(media.marginMm),
          gapMm: shown(media.gapMm),
          bleedMm: shown(media.bleedMm),
          rollWidthMm: shown(media.rollWidthMm),
          labelLengthMm: shown(media.labelLengthMm),
          dpi: shown(media.dpi),
        }
  );
  const [problems, setProblems] = useState([]);
  const invalid = (key) => problems.some((p) => p.field === key);

  // Keep the unsaved edits for this profile, so switching away and back does not lose them.
  useEffect(() => {
    onDraftChange(media.id, { version: media.version, name, notes, geometry, text });
  }, [media.id, media.version, name, notes, geometry, text, onDraftChange]);

  // Any edit clears the old problems; the next save checks the form again.
  const setField = (key) => (value) => {
    setText((t) => ({ ...t, [key]: value }));
    setProblems([]);
  };

  const draft = () => ({
    ...media,
    name: name.trim(),
    notes: notes.trim(),
    geometry: media.family === "thermal" ? geometry : null,
    marginMm: blankOr(text.marginMm),
    gapMm: blankOr(text.gapMm),
    bleedMm: blankOr(text.bleedMm),
    rollWidthMm: blankOr(text.rollWidthMm),
    labelLengthMm: blankOr(text.labelLengthMm),
    dpi: media.family === "thermal" ? blankOr(text.dpi) : null,
  });

  const submit = (asNew) => {
    const next = draft();
    const found = validateMediaProfile(next).map(problemFor);
    setProblems(found);
    if (found.length) return;
    const now = new Date();
    onSave(asNew ? duplicateMediaProfile(next, `${next.name} (copy)`, now) : newVersionOf(next, now));
  };

  const thermal = media.family === "thermal";
  const dieCut = thermal && geometry === "die_cut";

  return (
    <div style={{ display: "grid", gap: 8, paddingTop: 8 }}>
      <div>
        <label htmlFor={idFor("name")} style={labelStyle}>
          Name
        </label>
        <input
          id={idFor("name")}
          type="text"
          value={name}
          aria-invalid={invalid("name") ? "true" : undefined}
          onChange={(e) => {
            setName(e.target.value);
            setProblems([]);
          }}
          style={invalid("name") ? invalidFieldStyle : fieldStyle}
        />
      </div>

      {thermal ? (
        <>
          <div>
            <label htmlFor={idFor("geometry")} style={labelStyle}>
              Labels on the roll
            </label>
            <select
              id={idFor("geometry")}
              value={geometry}
              aria-invalid={invalid("geometry") ? "true" : undefined}
              onChange={(e) => {
                setGeometry(e.target.value);
                setProblems([]);
              }}
              style={invalid("geometry") ? invalidFieldStyle : fieldStyle}
            >
              <option value="continuous">Continuous: cut to each label</option>
              <option value="die_cut">Die-cut: pre-cut labels of one size</option>
            </select>
          </div>
          <div style={twoColumns}>
            <NumberField
              id={idFor("rollWidthMm")}
              text={dieCut ? "Label width, mm" : "Roll width, mm"}
              value={text.rollWidthMm}
              placeholder={dieCut ? "62" : "any"}
              invalid={invalid("rollWidthMm")}
              onChange={setField("rollWidthMm")}
            />
            {dieCut && (
              <NumberField
                id={idFor("labelLengthMm")}
                text="Label length, mm"
                value={text.labelLengthMm}
                placeholder="29"
                invalid={invalid("labelLengthMm")}
                onChange={setField("labelLengthMm")}
              />
            )}
            <NumberField
              id={idFor("gapMm")}
              text="Gap, mm"
              value={text.gapMm}
              placeholder="not set"
              invalid={invalid("gapMm")}
              onChange={setField("gapMm")}
            />
            <NumberField
              id={idFor("dpi")}
              text="Print resolution, dpi"
              value={text.dpi}
              placeholder="not known"
              onChange={setField("dpi")}
            />
          </div>
        </>
      ) : media.family === "vinyl" ? (
        <div style={twoColumns}>
          <NumberField
            id={idFor("bleedMm")}
            text="Bleed, mm"
            value={text.bleedMm}
            placeholder="Settings"
            invalid={invalid("bleedMm")}
            onChange={setField("bleedMm")}
          />
          <NumberField
            id={idFor("gapMm")}
            text="Gap, mm"
            value={text.gapMm}
            placeholder="Settings"
            invalid={invalid("gapMm")}
            onChange={setField("gapMm")}
          />
        </div>
      ) : (
        <div style={twoColumns}>
          <NumberField
            id={idFor("marginMm")}
            text="Margin, mm"
            value={text.marginMm}
            placeholder={String(SHEET_DEFAULT_MARGIN_MM)}
            invalid={invalid("marginMm")}
            onChange={setField("marginMm")}
          />
          <NumberField
            id={idFor("gapMm")}
            text="Gap, mm"
            value={text.gapMm}
            placeholder={String(SHEET_DEFAULT_GAP_MM)}
            invalid={invalid("gapMm")}
            onChange={setField("gapMm")}
          />
        </div>
      )}

      <div>
        <label htmlFor={idFor("notes")} style={labelStyle}>
          Notes
        </label>
        <textarea
          id={idFor("notes")}
          rows={2}
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            setProblems([]);
          }}
          style={{ ...fieldStyle, resize: "vertical" }}
        />
      </div>

      {problems.length > 0 && (
        <div role="alert" style={{ fontSize: 11, lineHeight: 1.4, color: C.red }}>
          {problems.map((p) => (
            <div key={p.message}>
              • {p.field && <strong>{FIELD_LABELS[p.field]}: </strong>}
              {p.message}
            </div>
          ))}
        </div>
      )}

      <div style={twoColumns}>
        <button type="button" onClick={() => submit(false)} style={buttonStyle}>
          Save changes
        </button>
        <button type="button" onClick={() => submit(true)} style={buttonStyle}>
          Save as new stock
        </button>
      </div>
    </div>
  );
}

export function StockProfileEditor({ media, profiles, onChoose, onSave }) {
  // Unsaved edits, by profile id. Choosing another profile remounts the form, which reads its entry here.
  // An entry is used only while the profile is still the version it was typed against, so after a save
  // the form shows the saved profile instead of the old edits. A failed save keeps the edits.
  const [drafts, setDrafts] = useState({});
  const keepDraft = useCallback((id, value) => setDrafts((d) => ({ ...d, [id]: value })), []);

  if (!media) return <div style={{ fontSize: 11, color: C.muted }}>Loading stock profiles...</div>;
  const savedDraft = drafts[media.id];
  const kept = savedDraft && savedDraft.version === media.version ? savedDraft : null;
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div>
        <label htmlFor="stock-profile" style={labelStyle}>
          Stock profile
        </label>
        <select id="stock-profile" value={media.id} onChange={(e) => onChoose(e.target.value)} style={fieldStyle}>
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <div style={{ fontSize: 10, lineHeight: 1.4, color: C.muted, marginTop: 3 }}>{describeMedia(media)}</div>
      </div>
      <details style={{ fontSize: 11, color: C.muted }}>
        <summary style={summaryStyle}>Edit this stock profile</summary>
        <StockEditForm
          key={`${media.id}-${media.version}`}
          media={media}
          kept={kept}
          onDraftChange={keepDraft}
          onSave={onSave}
        />
      </details>
    </div>
  );
}

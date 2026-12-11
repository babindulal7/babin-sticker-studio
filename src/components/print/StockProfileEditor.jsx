// The stock profile in use for this paper, a choice between the saved profiles for it, and a form to
// change it. "Save changes" makes the next version of the same profile; "Save as new stock" keeps the
// old one and adds a copy under the name given.
import React, { useState } from "react";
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
  padding: "6px 8px",
  background: "var(--control)",
  border: `1px solid ${C.border}`,
  borderRadius: 5,
  color: C.white,
  fontSize: 11,
  outline: "none",
  boxSizing: "border-box",
};
const buttonStyle = {
  padding: "7px 8px",
  background: "var(--control)",
  border: `1px solid ${C.border}`,
  borderRadius: 5,
  color: C.white,
  fontSize: 11,
  fontWeight: 700,
  cursor: "pointer",
};
const twoColumns = { display: "grid", gap: 6, gridTemplateColumns: "1fr 1fr" };

// A blank box means "not set": the profile then uses its default, or Settings.
const blankOr = (text) => (String(text).trim() === "" ? null : readNumber(String(text)));
const shown = (value) => (value == null ? "" : String(value));

function NumberField({ id, text, value, placeholder, onChange }) {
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
        onChange={(e) => onChange(e.target.value)}
        style={fieldStyle}
      />
    </div>
  );
}

function StockEditForm({ media, onSave }) {
  const idFor = (key) => `stock-${media.id}-${key}`;
  const [name, setName] = useState(media.name);
  const [notes, setNotes] = useState(media.notes || "");
  const [geometry, setGeometry] = useState(media.geometry || "continuous");
  const [text, setText] = useState({
    marginMm: shown(media.marginMm),
    gapMm: shown(media.gapMm),
    bleedMm: shown(media.bleedMm),
    rollWidthMm: shown(media.rollWidthMm),
    labelLengthMm: shown(media.labelLengthMm),
    dpi: shown(media.dpi),
  });
  const [problems, setProblems] = useState([]);
  const setField = (key) => (value) => setText((t) => ({ ...t, [key]: value }));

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
    const found = validateMediaProfile(next);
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
          onChange={(e) => setName(e.target.value)}
          style={fieldStyle}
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
              onChange={(e) => setGeometry(e.target.value)}
              style={fieldStyle}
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
              onChange={setField("rollWidthMm")}
            />
            {dieCut && (
              <NumberField
                id={idFor("labelLengthMm")}
                text="Label length, mm"
                value={text.labelLengthMm}
                placeholder="29"
                onChange={setField("labelLengthMm")}
              />
            )}
            <NumberField
              id={idFor("gapMm")}
              text="Gap, mm"
              value={text.gapMm}
              placeholder="not set"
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
            onChange={setField("bleedMm")}
          />
          <NumberField
            id={idFor("gapMm")}
            text="Gap, mm"
            value={text.gapMm}
            placeholder="Settings"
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
            onChange={setField("marginMm")}
          />
          <NumberField
            id={idFor("gapMm")}
            text="Gap, mm"
            value={text.gapMm}
            placeholder={String(SHEET_DEFAULT_GAP_MM)}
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
          onChange={(e) => setNotes(e.target.value)}
          style={{ ...fieldStyle, resize: "vertical" }}
        />
      </div>

      {problems.length > 0 && (
        <div role="alert" style={{ fontSize: 11, lineHeight: 1.4, color: C.red }}>
          {problems.map((p) => (
            <div key={p}>• {p}</div>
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
  if (!media) return <div style={{ fontSize: 11, color: C.muted }}>Loading stock profiles...</div>;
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
        <summary style={{ cursor: "pointer", color: C.white, fontWeight: 700 }}>Edit this stock profile</summary>
        <StockEditForm key={`${media.id}-${media.version}`} media={media} onSave={onSave} />
      </details>
    </div>
  );
}

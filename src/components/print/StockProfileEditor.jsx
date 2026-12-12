// The stock profile in use for this paper, a choice between the saved profiles for it, and a form to
// change it. "Save changes" makes the next version of the same profile; "Save as new stock" keeps the
// old one and adds a copy under the name given.
import React, { useState } from "react";
import { readNumber } from "../../utils/calibration.js";
import {
  SHEET_DEFAULT_GAP_MM,
  SHEET_DEFAULT_MARGIN_MM,
  describeMedia,
  duplicateMediaProfile,
  newVersionOf,
  validateMediaProfile,
} from "../../utils/mediaProfiles.js";
import { Button, Input, Select, Textarea, InlineAlert, Skeleton } from "../common/index.js";

// A blank box means "not set": the profile then uses its default, or Settings.
const blankOr = (text) => (String(text).trim() === "" ? null : readNumber(String(text)));
const shown = (value) => (value == null ? "" : String(value));

function NumberField({ id, text, value, placeholder, onChange }) {
  return (
    <Input
      id={id}
      label={text}
      type="text"
      inputMode="decimal"
      value={value}
      placeholder={placeholder}
      onChange={onChange}
    />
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
    <div className="prt-stock-fields">
      <Input id={idFor("name")} label="Name" value={name} onChange={setName} />

      {thermal ? (
        <>
          <Select
            id={idFor("geometry")}
            label="Labels on the roll"
            value={geometry}
            onChange={setGeometry}
            options={[
              { value: "continuous", label: "Continuous: cut to each label" },
              { value: "die_cut", label: "Die-cut: pre-cut labels of one size" },
            ]}
          />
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
        </>
      ) : media.family === "vinyl" ? (
        <>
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
        </>
      ) : (
        <>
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
        </>
      )}

      <Textarea id={idFor("notes")} label="Notes" rows={2} value={notes} onChange={setNotes} />

      {problems.length > 0 && (
        <InlineAlert tone="error" title="Fix these before saving">
          <ul className="prt-problems">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </InlineAlert>
      )}

      <div className="prt-stock-actions">
        <div className="prt-stock-action">
          <Button variant="selector" onClick={() => submit(false)}>
            Save changes
          </Button>
          <p className="ui-help">
            Saves a new version of this stock profile. The earlier version stays in its history.
          </p>
        </div>
        <div className="prt-stock-action">
          <Button variant="secondary" onClick={() => submit(true)}>
            Save as new stock
          </Button>
          <p className="ui-help">
            Keeps this profile and adds a copy under the name &quot;{name.trim() || media.name} (copy)&quot;.
          </p>
        </div>
      </div>
    </div>
  );
}

export function StockProfileEditor({ media, profiles, onChoose, onSave }) {
  if (!media) {
    return (
      <div className="prt-stock">
        <Skeleton height={44} />
        <p className="ui-help">Loading stock profiles...</p>
      </div>
    );
  }
  return (
    <div className="prt-stock">
      <Select
        id="stock-profile"
        label="Stock profile"
        value={media.id}
        onChange={onChoose}
        options={profiles.map((p) => ({ value: p.id, label: p.name }))}
      />
      <p className="ui-help">{describeMedia(media)}</p>
      <details className="prt-subdisclosure">
        <summary>Edit this stock profile</summary>
        <div className="prt-disclosure-body">
          <StockEditForm key={`${media.id}-${media.version}`} media={media} onSave={onSave} />
        </div>
      </details>
    </div>
  );
}

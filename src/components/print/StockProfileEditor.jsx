// The stock profile in use for this paper, a choice between the saved profiles for it, and a form to
// change it. "Save changes" makes the next version of the same profile; "Save as new stock" keeps the
// old one and adds a copy under the name given. Unsaved edits are kept for each profile, so choosing
// another profile and then coming back restores them.
import React, { useCallback, useEffect, useState } from "react";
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

// The form field that each validation message is about, so the message can name it and mark its input.
const PROBLEM_FIELDS = [
  [/labels across the roll|mm row, wider/i, "lanes"],
  [/side by side, give the gap/i, "laneGapMm"],
  [/name/i, "name"],
  [/margin/i, "marginMm"],
  [/gap/i, "gapMm"],
  [/bleed/i, "bleedMm"],
  [/label length/i, "labelLengthMm"],
  [/label width|roll width/i, "rollWidthMm"],
  [/continuous or die-cut/i, "geometry"],
  [/print resolution/i, "dpi"],
];
const FIELD_LABELS = {
  name: "Name",
  geometry: "Labels on the roll",
  marginMm: "Margin",
  gapMm: "Gap",
  bleedMm: "Bleed",
  rollWidthMm: "Roll or label width",
  labelLengthMm: "Label length",
  lanes: "Labels across",
  laneGapMm: "Gap between labels across",
  dpi: "Print resolution",
};
function problemFor(message) {
  const hit = PROBLEM_FIELDS.find(([pattern]) => pattern.test(message));
  return { field: hit ? hit[1] : null, message };
}

function NumberField({ id, text, value, placeholder, error, onChange }) {
  return (
    <Input
      id={id}
      label={text}
      type="text"
      inputMode="decimal"
      value={value}
      placeholder={placeholder}
      error={error}
      onChange={onChange}
    />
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
          lanes: media.lanes > 1 ? String(media.lanes) : "",
          laneGapMm: shown(media.laneGapMm),
          dpi: shown(media.dpi),
        }
  );
  const [problems, setProblems] = useState([]);
  // The message for one field, shown on its own input.
  const errorFor = (key) => problems.find((p) => p.field === key)?.message;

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
    // Older drafts kept before ST-R03 have no lane fields: blank means one label across.
    lanes: blankOr(text.lanes ?? ""),
    laneGapMm: blankOr(text.laneGapMm ?? ""),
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
    <div className="prt-stock-fields">
      <Input
        id={idFor("name")}
        label="Name"
        value={name}
        error={errorFor("name")}
        onChange={(value) => {
          setName(value);
          setProblems([]);
        }}
      />

      {thermal ? (
        <>
          <Select
            id={idFor("geometry")}
            label="Labels on the roll"
            value={geometry}
            error={errorFor("geometry")}
            onChange={(value) => {
              setGeometry(value);
              setProblems([]);
            }}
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
            error={errorFor("rollWidthMm")}
            onChange={setField("rollWidthMm")}
          />
          {dieCut && (
            <NumberField
              id={idFor("labelLengthMm")}
              text="Label length, mm"
              value={text.labelLengthMm}
              placeholder="29"
              error={errorFor("labelLengthMm")}
              onChange={setField("labelLengthMm")}
            />
          )}
          {dieCut && (
            <NumberField
              id={idFor("lanes")}
              text="Labels across the roll"
              value={text.lanes ?? ""}
              placeholder="1"
              error={errorFor("lanes")}
              onChange={setField("lanes")}
            />
          )}
          {dieCut && Number(text.lanes) > 1 && (
            <NumberField
              id={idFor("laneGapMm")}
              text="Gap between labels across, mm"
              value={text.laneGapMm ?? ""}
              placeholder="2"
              error={errorFor("laneGapMm")}
              onChange={setField("laneGapMm")}
            />
          )}
          <NumberField
            id={idFor("gapMm")}
            text="Gap, mm"
            value={text.gapMm}
            placeholder="not set"
            error={errorFor("gapMm")}
            onChange={setField("gapMm")}
          />
          <NumberField
            id={idFor("dpi")}
            text="Print resolution, dpi"
            value={text.dpi}
            placeholder="not known"
            error={errorFor("dpi")}
            onChange={setField("dpi")}
          />
        </>
      ) : media.family === "vinyl" ? (
        <>
          <NumberField
            id={idFor("bleedMm")}
            text="Bleed, mm"
            value={text.bleedMm}
            placeholder="Settings"
            error={errorFor("bleedMm")}
            onChange={setField("bleedMm")}
          />
          <NumberField
            id={idFor("gapMm")}
            text="Gap, mm"
            value={text.gapMm}
            placeholder="Settings"
            error={errorFor("gapMm")}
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
            error={errorFor("marginMm")}
            onChange={setField("marginMm")}
          />
          <NumberField
            id={idFor("gapMm")}
            text="Gap, mm"
            value={text.gapMm}
            placeholder={String(SHEET_DEFAULT_GAP_MM)}
            error={errorFor("gapMm")}
            onChange={setField("gapMm")}
          />
        </>
      )}

      <Textarea
        id={idFor("notes")}
        label="Notes"
        rows={2}
        value={notes}
        onChange={(value) => {
          setNotes(value);
          setProblems([]);
        }}
      />

      {problems.length > 0 && (
        <InlineAlert tone="error" title="Fix these before saving">
          <ul className="prt-problems">
            {problems.map((p) => (
              <li key={p.message}>
                {p.field && <strong>{FIELD_LABELS[p.field]}: </strong>}
                {p.message}
              </li>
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
  // Unsaved edits, by profile id. Choosing another profile remounts the form, which reads its entry here.
  // An entry is used only while the profile is still the version it was typed against, so after a save
  // the form shows the saved profile instead of the old edits. A failed save keeps the edits.
  const [drafts, setDrafts] = useState({});
  const keepDraft = useCallback((id, value) => setDrafts((d) => ({ ...d, [id]: value })), []);

  if (!media) {
    return (
      <div className="prt-stock">
        <Skeleton height={44} />
        <p className="ui-help">Loading stock profiles...</p>
      </div>
    );
  }
  const savedDraft = drafts[media.id];
  const kept = savedDraft && savedDraft.version === media.version ? savedDraft : null;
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
          <StockEditForm
            key={`${media.id}-${media.version}`}
            media={media}
            kept={kept}
            onDraftChange={keepDraft}
            onSave={onSave}
          />
        </div>
      </details>
    </div>
  );
}

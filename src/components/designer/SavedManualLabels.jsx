import React, { useEffect, useState } from "react";
import { C, STORE_KEYS, TEMPLATES } from "../../config/tokens.js";
import { storeLoadChecked, storeSave } from "../../utils/storage.js";
import { normalizeSku } from "../../utils/importUtils.js";
import {
  readSavedManualLabels,
  removeSavedManualLabel,
  saveManualLabel,
  SAVED_MANUAL_VERSION,
} from "../../utils/savedManualLabels.js";

const small = { fontSize: 11, lineHeight: 1.4, margin: 0 };
const button = {
  minHeight: "var(--hit)",
  padding: "4px 10px",
  borderRadius: 6,
  border: `1px solid ${C.border}`,
  background: "var(--control)",
  color: "var(--text)",
  cursor: "pointer",
  fontSize: 12,
};

/**
 * Saved manual labels in the Designer: save what is typed, fill the form from a saved label, or remove one.
 * Each change reads the saved list again first, so a save from another window is never lost, and nothing is
 * written when the list could not be read.
 */
export function SavedManualLabels({ fields, templateId, items, onUse }) {
  const [labels, setLabels] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const read = async () => {
    const r = await storeLoadChecked(STORE_KEYS.manualLabels);
    if (!r.ok) throw Error(r.error || "Saved labels could not be read.");
    if (r.value != null && r.value.version !== SAVED_MANUAL_VERSION) throw Error("Unsupported saved-label version.");
    return readSavedManualLabels(r.value);
  };

  useEffect(() => {
    let alive = true;
    read()
      .then((store) => alive && setLabels(store.labels))
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);

  const change = async (fn, done) => {
    if (busy || !labels) return;
    setBusy(true);
    setStatus("");
    setError("");
    try {
      const next = fn(await read());
      const r = await storeSave(STORE_KEYS.manualLabels, next);
      if (!r.ok) throw Error(r.error || "Saved labels could not be stored.");
      setLabels(next.labels);
      setStatus(done);
    } catch (e) {
      setError(e.message || "Saved labels could not be changed.");
    } finally {
      setBusy(false);
    }
  };

  const code = fields.code.trim();
  const replacing = labels?.some((l) => normalizeSku(l.code) === normalizeSku(code));
  const save = () =>
    change(
      (disk) => saveManualLabel(disk, { ...fields, templateId }, { items }),
      replacing ? `Saved label ${code} updated.` : `Label ${code} saved.`
    );
  const remove = (entry) =>
    change((disk) => removeSavedManualLabel(disk, entry.code), `Saved label ${entry.code} removed.`);

  return (
    <div data-testid="saved-manual-labels" style={{ display: "grid", gap: 6 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" onClick={save} disabled={busy || !labels} style={button}>
          {replacing ? "Update saved label" : "Save label"}
        </button>
        <span style={{ ...small, color: C.muted }}>Keeps the text, code and size to print again.</span>
      </div>
      <p role="status" style={{ ...small, color: error ? C.yellow : C.muted, minHeight: 0 }}>
        {error || status}
      </p>
      {labels && labels.length > 0 && (
        <div role="group" aria-label="Saved labels" style={{ display: "grid", gap: 4 }}>
          <p style={{ ...small, color: C.muted }}>Saved labels</p>
          {labels.map((entry) => (
            <div key={entry.code} style={{ display: "flex", gap: 4, alignItems: "stretch" }}>
              <button
                type="button"
                onClick={() => {
                  onUse(entry);
                  setError("");
                  setStatus(`${entry.code} filled in.`);
                }}
                style={{ ...button, flex: 1, textAlign: "left", minWidth: 0 }}
              >
                <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis" }}>{entry.title}</span>
                <span style={{ display: "block", fontSize: 11, color: C.muted }}>
                  {entry.code}
                  {entry.templateId && TEMPLATES[entry.templateId] ? ` · ${TEMPLATES[entry.templateId].name}` : ""}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Remove saved label ${entry.code}`}
                onClick={() => remove(entry)}
                disabled={busy}
                style={button}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

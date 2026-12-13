import React, { useEffect, useState } from "react";
import { C, STORE_KEYS, TEMPLATES } from "../../config/tokens.js";
import { storeLoadChecked, storeSave } from "../../utils/storage.js";
import { normalizeSku } from "../../utils/importUtils.js";
import { Button } from "../common/Button.jsx";
import { readSavedManualLabels, removeSavedManualLabel, saveManualLabel } from "../../utils/savedManualLabels.js";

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
    <div data-testid="saved-manual-labels" className="dsg-stack">
      <div className="dsg-row">
        <Button variant="secondary" size="sm" onClick={save} disabled={busy || !labels}>
          {replacing ? "Update saved label" : "Save label"}
        </Button>
      </div>
      <p className="ui-help">Saving keeps the text, code and size to print again.</p>
      <p
        role="status"
        data-testid="saved-manual-labels-status"
        className="ui-help"
        style={error ? { color: C.yellow } : undefined}
      >
        {error || status}
      </p>
      {labels && labels.length > 0 && (
        <div role="group" aria-label="Saved labels" className="dsg-stack">
          <p className="ui-help">Saved labels</p>
          {labels.map((entry) => (
            <div key={entry.code} className="dsg-row">
              <button
                type="button"
                className="ui-choice dsg-stack-choice"
                style={{ flex: 1, minWidth: 0 }}
                onClick={() => {
                  onUse(entry);
                  setError("");
                  setStatus(`${entry.code} filled in.`);
                }}
              >
                {entry.title}
                <span className="ui-choice-sub">
                  {entry.code}
                  {entry.templateId && TEMPLATES[entry.templateId] ? ` · ${TEMPLATES[entry.templateId].name}` : ""}
                </span>
              </button>
              <Button
                variant="ghost"
                size="sm"
                ariaLabel={`Remove saved label ${entry.code}`}
                onClick={() => remove(entry)}
                disabled={busy}
              >
                Remove
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

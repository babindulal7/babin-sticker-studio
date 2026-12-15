import React, { useEffect, useRef, useState } from "react";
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
export function SavedManualLabels({
  fields,
  templateId,
  items,
  onUse,
  onClone,
  section = "other",
  category = "",
  hierarchy = null,
  marketing = null,
  onLabelsLoaded = null,
}) {
  const [labels, setLabels] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("all");
  const onLabelsLoadedRef = useRef(onLabelsLoaded);
  onLabelsLoadedRef.current = onLabelsLoaded;

  const read = async () => {
    const r = await storeLoadChecked(STORE_KEYS.manualLabels);
    if (!r.ok) throw Error(r.error || "Saved labels could not be read.");
    if (r.value != null && r.value.version !== SAVED_MANUAL_VERSION) throw Error("Unsupported saved-label version.");
    return readSavedManualLabels(r.value);
  };

  useEffect(() => {
    let alive = true;
    read()
      .then((store) => {
        if (!alive) return;
        setLabels(store.labels);
        onLabelsLoadedRef.current?.(store.labels);
      })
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
      onLabelsLoaded?.(next.labels);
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
      (disk) =>
        saveManualLabel(
          disk,
          {
            ...fields,
            templateId,
            section,
            ...(category ? { category } : {}),
            ...(hierarchy ? { hierarchy } : {}),
            ...(marketing ? { marketing } : {}),
          },
          { items }
        ),
      replacing ? `Saved label ${code} updated.` : `Label ${code} saved.`
    );
  const remove = (entry) =>
    change((disk) => removeSavedManualLabel(disk, entry.code), `Saved label ${entry.code} removed.`);

  const q = search.trim().toLowerCase();
  const visibleLabels = (labels || []).filter((entry) => {
    const entrySection = entry.section || (entry.hierarchy ? "location" : "other");
    if (groupFilter !== "all" && entrySection !== groupFilter) return false;
    if (!q) return true;
    const hierText = entry.hierarchy ? Object.values(entry.hierarchy).join(" ") : "";
    return [entry.title, entry.code, entry.badge, entry.category, hierText]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  });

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
        <div role="group" aria-label="Saved labels" style={{ display: "grid", gap: 6 }}>
          <p style={{ ...small, color: C.muted }}>Saved labels ({visibleLabels.length})</p>
          <div style={{ display: "flex", gap: 4 }}>
            <input
              className="ui-input"
              aria-label="Search saved labels"
              placeholder="Search saved labels..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ flex: 1, minWidth: 0 }}
            />
            <select
              className="ui-select"
              aria-label="Filter saved labels by group"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              style={{ width: "auto" }}
            >
              <option value="all">All</option>
              <option value="location">Rack &amp; Shelf</option>
              <option value="other">Other</option>
            </select>
          </div>
          {visibleLabels.map((entry) => {
            const hier = entry.hierarchy
              ? [entry.hierarchy.warehouse, entry.hierarchy.rack, entry.hierarchy.shelf, entry.hierarchy.bin]
                  .filter(Boolean)
                  .join(" / ")
              : "";
            return (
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
                    {hier ? ` · ${hier}` : ""}
                  </span>
                </button>
                {onClone && (
                  <button
                    type="button"
                    aria-label={`Clone saved label ${entry.code}`}
                    onClick={() => {
                      onClone(entry);
                      setError("");
                      setStatus(`${entry.code} cloned as a new draft — change code before saving.`);
                    }}
                    style={button}
                  >
                    Clone
                  </button>
                )}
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
            );
          })}
          {visibleLabels.length === 0 && <p style={{ ...small, color: C.muted }}>No matching saved labels.</p>}
        </div>
      )}
    </div>
  );
}

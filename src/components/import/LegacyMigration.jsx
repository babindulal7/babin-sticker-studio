import React, { useMemo, useRef, useState } from "react";
import { C, TEMPLATES } from "../../config/tokens.js";
import { legacyGeometryFor } from "../../utils/legacyGeometryReference.js";
import {
  readLegacyPayload,
  legacyTemplateIds,
  previewLegacyMigration,
  MAX_LEGACY_BYTES,
} from "../../utils/legacyMigration.js";
import { createPreRestoreSnapshot } from "../../utils/backupUtils.js";
import { storeLoadChecked } from "../../utils/storage.js";
const button = {
  padding: "7px 10px",
  background: "var(--control)",
  border: `1px solid ${C.border}`,
  color: C.white,
  borderRadius: 5,
  cursor: "pointer",
  fontSize: 12,
};
const field = { ...button, cursor: "text", maxWidth: "100%" };
export function LegacyMigration({ items, queue, setItems, setQueue, settings, showToast }) {
  const [data, Data] = useState(null),
    [mappings, Map] = useState({}),
    [includeQueue, Include] = useState(false),
    [ack, Ack] = useState(false),
    [busy, Busy] = useState(false),
    [error, ErrorText] = useState("");
  const lock = useRef(false),
    latest = useRef({ items, queue, settings });
  latest.current = { items, queue, settings };
  const preview = useMemo(
    () => (data ? previewLegacyMigration({ data, items, queue, mappings, includeQueue, settings }) : null),
    [data, items, queue, mappings, includeQueue, settings]
  );
  const load = (raw) => {
    Data(readLegacyPayload(raw));
    Map({});
    Include(false);
    Ack(false);
    ErrorText("");
  };
  const loadFile = async (file) => {
    if (!file) return;
    try {
      if (file.size > MAX_LEGACY_BYTES) throw Error("Legacy data file exceeds 10 MB.");
      load(JSON.parse(await file.text()));
    } catch (e) {
      Data(null);
      ErrorText(e.message);
    }
  };
  const loadLocal = async () => {
    try {
      const [a, b] = await Promise.all([storeLoadChecked("br_items"), storeLoadChecked("br_queue")]);
      if (!a.ok || !b.ok) throw Error(a.error || b.error);
      if (a.value === null)
        throw Error(
          "No legacy inventory found in this app storage. Load an exported JSON file from the old app instead."
        );
      load({ br_items: a.value, br_queue: b.value || [] });
    } catch (e) {
      ErrorText(e.message);
    }
  };
  const change = (id, k, v) => {
    Map((prev) => ({ ...prev, [id]: { ...prev[id], [k]: v } }));
    Ack(false);
  };
  const save = async () => {
    if (lock.current || !preview || !ack || (!preview.addedItems && !preview.addedLines)) return;
    lock.current = true;
    Busy(true);
    ErrorText("");
    const before = latest.current,
      proposed = preview;
    try {
      const backup = await createPreRestoreSnapshot(before);
      if (!backup.ok || backup.desktopOk === false)
        throw Error(backup.error || backup.warning || "Could not save a desktop safety snapshot.");
      if (
        latest.current.items !== before.items ||
        latest.current.queue !== before.queue ||
        latest.current.settings !== before.settings
      )
        throw Error("Current data changed during review. Preview again.");
      setItems(proposed.items);
      setQueue(proposed.queue);
      showToast(
        `Imported ${proposed.addedItems} new equipment records and ${proposed.addedLines} reviewed queue lines. Held records remain in the source.`
      );
      Data(null);
      Ack(false);
    } catch (e) {
      ErrorText(e.message);
    } finally {
      lock.current = false;
      Busy(false);
    }
  };
  return (
    <details
      data-testid="legacy-migration"
      style={{
        padding: 14,
        border: `1px solid ${C.border}`,
        background: "var(--surface)",
        borderRadius: 8,
        marginBottom: 12,
      }}
    >
      <summary style={{ fontWeight: 700, cursor: "pointer" }}>Legacy app migration</summary>
      <p style={{ fontSize: 12, color: C.muted }}>
        Review old br_items / br_queue data before adding new local records. No existing equipment, history, settings or
        legacy files are overwritten.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <label style={{ fontSize: 12 }}>
          Legacy JSON file{" "}
          <input
            aria-label="Legacy JSON file"
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(e) => loadFile(e.target.files?.[0])}
          />
        </label>
        <button type="button" style={button} disabled={busy} onClick={loadLocal}>
          Read old local storage
        </button>
      </div>
      {error && (
        <p role="alert" style={{ color: C.red, fontSize: 12 }}>
          {error}
        </p>
      )}
      {preview && (
        <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
          <strong data-testid="legacy-summary">
            {preview.addedItems} new items · {preview.itemRows.length - preview.addedItems} held · {preview.addedLines}{" "}
            queue lines ready · {preview.queueRows.length - preview.addedLines} queue lines held
          </strong>
          <label style={{ fontSize: 12 }}>
            <input
              type="checkbox"
              checked={includeQueue}
              disabled={busy}
              onChange={(e) => {
                Include(e.target.checked);
                Ack(false);
              }}
            />{" "}
            Review compatible legacy queue lines (fresh artwork, same SKU copies only)
          </label>
          {legacyTemplateIds(data).map((id) => (
            <div key={id} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, fontSize: 12 }}>
              <strong>Old template {id}</strong>
              {legacyGeometryFor(id) && (
                <span data-testid={"legacy-geometry-" + id} style={{ color: C.muted }}>
                  Archive reference: {legacyGeometryFor(id).w} × {legacyGeometryFor(id).h} mm. Confirm your source
                  version before mapping.
                </span>
              )}
              <input
                aria-label={id + " original width mm"}
                type="number"
                min="1"
                max="200"
                placeholder="Width mm"
                value={mappings[id]?.w || ""}
                disabled={busy}
                onChange={(e) => change(id, "w", e.target.value)}
                style={{ ...field, width: 75 }}
              />
              <input
                aria-label={id + " original height mm"}
                type="number"
                min="1"
                max="200"
                placeholder="Height mm"
                value={mappings[id]?.h || ""}
                disabled={busy}
                onChange={(e) => change(id, "h", e.target.value)}
                style={{ ...field, width: 75 }}
              />
              <select
                aria-label={id + " target preset"}
                value={mappings[id]?.target || ""}
                disabled={busy}
                onChange={(e) => change(id, "target", e.target.value)}
                style={button}
              >
                <option value="">Hold for review</option>
                {Object.values(TEMPLATES).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.size})
                  </option>
                ))}
              </select>
            </div>
          ))}
          <p style={{ fontSize: 11, color: C.muted }}>
            Enter dimensions from the old app or measured stock. Only exact matches are allowed. Quantities above seven,
            variants, ambiguous identities and conflicting lines stay held; no silent Smart 7-step conversion.
          </p>
          <div style={{ maxHeight: 230, overflow: "auto", border: `1px solid ${C.border}`, padding: 8, fontSize: 12 }}>
            {preview.itemRows.map((row) => (
              <div key={"i" + row.index}>
                {row.sku || "Missing SKU"} · {row.name} — {row.status}: {row.reason} {row.preferenceWarning || ""}
              </div>
            ))}
            {preview.queueRows.map((row) => (
              <div key={"q" + row.index}>
                Queue {row.sku || "unknown"} · {row.templateId} · {String(row.qty ?? "")} — {row.status}: {row.reason}
              </div>
            ))}
          </div>
          <label style={{ fontSize: 12 }}>
            <input type="checkbox" checked={ack} disabled={busy} onChange={(e) => Ack(e.target.checked)} /> I reviewed
            the new records, measured sizes and held rows. Old printed flags are not proof of printing.
          </label>
          <button
            style={{ ...button, background: C.red, color: "#fff" }}
            disabled={busy || !ack || !preview.addedItems}
            onClick={save}
          >
            {busy ? "Saving safety snapshot…" : "Import reviewed legacy records"}
          </button>
        </div>
      )}
    </details>
  );
}

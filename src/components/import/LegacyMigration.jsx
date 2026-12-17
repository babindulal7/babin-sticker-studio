import React, { useMemo, useRef, useState } from "react";
import { TEMPLATES } from "../../config/tokens.js";
import { legacyGeometryFor } from "../../utils/legacyGeometryReference.js";
import {
  readLegacyPayload,
  legacyTemplateIds,
  previewLegacyMigration,
  MAX_LEGACY_BYTES,
  canImportLegacy,
} from "../../utils/legacyMigration.js";
import { createPreRestoreSnapshot } from "../../utils/backupUtils.js";
import { storeLoadChecked } from "../../utils/storage.js";
import { Button } from "../common/Button.jsx";
import { InlineAlert } from "../common/InlineAlert.jsx";

export function LegacyMigration({ items, queue, setItems, setQueue, settings, showToast }) {
  const [data, Data] = useState(null),
    [mappings, Map] = useState({}),
    [includeQueue, Include] = useState(false),
    [ack, Ack] = useState(false),
    [busy, Busy] = useState(false),
    [error, ErrorText] = useState(""),
    [showAllRows, ShowAllRows] = useState(false);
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
    if (lock.current || !canImportLegacy(preview, ack)) return;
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
    <details className="imp-legacy" data-testid="legacy-migration">
      <summary className="imp-legacy-summary">Legacy app migration</summary>
      <p className="imp-legacy-note">
        Review old br_items / br_queue data before adding new local records. No existing equipment, history, settings or
        legacy files are overwritten.
      </p>
      <div className="imp-legacy-row">
        <label className="imp-legacy-label imp-legacy-pick">
          Legacy JSON file{" "}
          <input
            className="imp-legacy-file"
            aria-label="Legacy JSON file"
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(e) => loadFile(e.target.files?.[0])}
          />
        </label>
        <Button variant="secondary" disabled={busy} onClick={loadLocal}>
          Read old local storage
        </Button>
      </div>
      {error && <InlineAlert tone="error">{error}</InlineAlert>}
      {preview && (
        <div className="imp-legacy-stack">
          <strong data-testid="legacy-summary">
            {preview.addedItems} new items · {preview.itemRows.length - preview.addedItems} held · {preview.addedLines}{" "}
            queue lines ready · {preview.queueRows.length - preview.addedLines} queue lines held
          </strong>
          <label className="imp-legacy-label">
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
            <div key={id} className="imp-legacy-template">
              <strong>Old template {id}</strong>
              {legacyGeometryFor(id) && (
                <span className="imp-legacy-muted" data-testid={"legacy-geometry-" + id}>
                  Archive reference: {legacyGeometryFor(id).w} × {legacyGeometryFor(id).h} mm. Confirm your source
                  version before mapping.
                </span>
              )}
              <input
                className="ui-input imp-legacy-width"
                aria-label={id + " original width mm"}
                type="number"
                min="1"
                max="200"
                placeholder="Width mm"
                value={mappings[id]?.w || ""}
                disabled={busy}
                onChange={(e) => change(id, "w", e.target.value)}
              />
              <input
                className="ui-input imp-legacy-width"
                aria-label={id + " original height mm"}
                type="number"
                min="1"
                max="200"
                placeholder="Height mm"
                value={mappings[id]?.h || ""}
                disabled={busy}
                onChange={(e) => change(id, "h", e.target.value)}
              />
              <select
                className="ui-select imp-legacy-target"
                aria-label={id + " target preset"}
                value={mappings[id]?.target || ""}
                disabled={busy}
                onChange={(e) => change(id, "target", e.target.value)}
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
          <p className="imp-legacy-hint">
            Enter dimensions from the old app or measured stock. Only exact matches are allowed. Quantities above seven,
            variants, ambiguous identities and conflicting lines stay held; no silent Smart 7-step conversion.
          </p>
          <div className="imp-legacy-list">
            {(showAllRows ? preview.itemRows : preview.itemRows.slice(0, 100)).map((row) => (
              <div key={"i" + row.index}>
                {row.sku || "Missing SKU"} · {row.name} — {row.status}: {row.reason} {row.preferenceWarning || ""}
              </div>
            ))}
            {(showAllRows ? preview.queueRows : preview.queueRows.slice(0, 100)).map((row) => (
              <div key={"q" + row.index}>
                Queue {row.sku || "unknown"} · {row.templateId} · {String(row.qty ?? "")} — {row.status}: {row.reason}
              </div>
            ))}
            {!showAllRows && (preview.itemRows.length > 100 || preview.queueRows.length > 100) && (
              <Button variant="ghost" size="sm" onClick={() => ShowAllRows(true)}>
                Show all {preview.itemRows.length + preview.queueRows.length} rows
              </Button>
            )}
          </div>
          <label className="imp-legacy-label">
            <input type="checkbox" checked={ack} disabled={busy} onChange={(e) => Ack(e.target.checked)} /> I reviewed
            the new records, measured sizes and held rows. Old printed flags are not proof of printing.
          </label>
          <Button variant="secondary" disabled={busy || !canImportLegacy(preview, ack)} onClick={save}>
            {busy ? "Saving safety snapshot…" : "Import reviewed legacy records"}
          </Button>
        </div>
      )}
    </details>
  );
}

import React, { useMemo, useState } from "react";
import { buildWarehouseBatch } from "../../utils/warehouseNumbering.js";
import { Button, InlineAlert } from "../common/index.js";

export function RackShelfBulkPanel({
  items = [],
  savedLabels = [],
  hierarchy = {},
  onChangeHierarchy,
  onQueueBatch,
  disabled = false,
}) {
  const [prefix, setPrefix] = useState("LOC-A-S");
  const [start, setStart] = useState("1");
  const [end, setEnd] = useState("4");
  const [padding, setPadding] = useState("2");
  const [badge, setBadge] = useState("SHELF");
  const [status, setStatus] = useState("");

  const preview = useMemo(
    () =>
      buildWarehouseBatch(
        {
          warehouse: hierarchy.warehouse,
          rack: hierarchy.rack,
          shelf: hierarchy.shelf,
          bin: hierarchy.bin,
          prefix,
          start: Number(start),
          end: Number(end),
          padding: Number(padding),
          badge,
        },
        { items, savedLabels }
      ),
    [hierarchy, prefix, start, end, padding, badge, items, savedLabels]
  );

  return (
    <details className="dsg-disclosure" data-testid="rack-shelf-bulk-panel">
      <summary>Bulk hierarchical numbering</summary>
      <div className="dsg-stack">
        <p className="ui-help">
          Generate sequential warehouse, rack, shelf, or bin labels. Local codes do not create locations in Rental OS.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <label className="dsg-stack">
            <span>Warehouse</span>
            <input
              className="ui-input"
              value={hierarchy.warehouse || ""}
              maxLength={24}
              placeholder="WH-01"
              onChange={(e) => onChangeHierarchy?.({ ...hierarchy, warehouse: e.target.value })}
            />
          </label>
          <label className="dsg-stack">
            <span>Rack</span>
            <input
              className="ui-input"
              value={hierarchy.rack || ""}
              maxLength={24}
              placeholder="RACK-A"
              onChange={(e) => onChangeHierarchy?.({ ...hierarchy, rack: e.target.value })}
            />
          </label>
          <label className="dsg-stack">
            <span>Shelf</span>
            <input
              className="ui-input"
              value={hierarchy.shelf || ""}
              maxLength={24}
              placeholder="SHELF-01"
              onChange={(e) => onChangeHierarchy?.({ ...hierarchy, shelf: e.target.value })}
            />
          </label>
          <label className="dsg-stack">
            <span>Bin</span>
            <input
              className="ui-input"
              value={hierarchy.bin || ""}
              maxLength={24}
              placeholder="BIN-01"
              onChange={(e) => onChangeHierarchy?.({ ...hierarchy, bin: e.target.value })}
            />
          </label>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 8 }}>
          <label className="dsg-stack">
            <span>Code prefix</span>
            <input
              className="ui-input"
              aria-label="Bulk code prefix"
              value={prefix}
              maxLength={30}
              onChange={(e) => {
                setPrefix(e.target.value);
                setStatus("");
              }}
            />
          </label>
          <label className="dsg-stack">
            <span>Badge</span>
            <input
              className="ui-input"
              aria-label="Bulk badge"
              value={badge}
              maxLength={18}
              onChange={(e) => setBadge(e.target.value)}
            />
          </label>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          <label className="dsg-stack">
            <span>Start</span>
            <input
              className="ui-input"
              type="number"
              min={1}
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                setStatus("");
              }}
            />
          </label>
          <label className="dsg-stack">
            <span>End</span>
            <input
              className="ui-input"
              type="number"
              min={1}
              value={end}
              onChange={(e) => {
                setEnd(e.target.value);
                setStatus("");
              }}
            />
          </label>
          <label className="dsg-stack">
            <span>Padding</span>
            <select
              className="ui-select"
              aria-label="Number padding"
              value={padding}
              onChange={(e) => setPadding(e.target.value)}
            >
              <option value="1">1 digit</option>
              <option value="2">2 digits</option>
              <option value="3">3 digits</option>
              <option value="4">4 digits</option>
            </select>
          </label>
        </div>

        {!preview.ok && <InlineAlert tone="error">{preview.error}</InlineAlert>}
        {preview.ok && preview.warnings.length > 0 && <InlineAlert tone="warn">{preview.warnings[0]}</InlineAlert>}

        {preview.ok && preview.entries.length > 0 && (
          <div
            data-testid="rack-shelf-bulk-preview"
            style={{
              maxHeight: 140,
              overflowY: "auto",
              padding: 8,
              borderRadius: 6,
              border: "1px solid var(--border)",
              fontSize: 12,
              display: "grid",
              gap: 4,
            }}
          >
            <strong>Preview ({preview.entries.length} labels):</strong>
            {preview.entries.map((entry) => (
              <div key={entry.code} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span>{entry.title}</span>
                <code>{entry.code}</code>
              </div>
            ))}
          </div>
        )}

        <Button
          variant="secondary"
          disabled={disabled || !preview.ok || preview.entries.length === 0 || !onQueueBatch}
          onClick={() => {
            if (!preview.ok || !onQueueBatch) return;
            onQueueBatch(preview.entries);
            setStatus(`Queued ${preview.entries.length} warehouse labels.`);
          }}
        >
          Queue {preview.ok ? preview.entries.length : 0} warehouse labels
        </Button>
        {status && (
          <p role="status" className="ui-help">
            {status}
          </p>
        )}
      </div>
    </details>
  );
}

import React, { useState } from "react";
import { C } from "../../config/tokens.js";
import { Modal } from "../common/Modal.jsx";
import { unitsOf, unitFieldsFor, serialsFromPaste } from "../../utils/itemUnits.js";

const fieldStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "6px 10px",
  minHeight: 44,
  background: "var(--surface2)",
  color: C.white,
  border: `1px solid ${C.border}`,
  borderRadius: 6,
  fontSize: 13,
};

const buttonStyle = {
  padding: "7px 14px",
  minHeight: 44,
  background: "none",
  border: `1px solid ${C.border}`,
  borderRadius: 6,
  color: C.white,
  cursor: "pointer",
  fontSize: 13,
};

/**
 * Serial numbers for each physical unit of one equipment line. The quantity itself is changed in the table's Qty column.
 * onSave receives the item fields to store, already validated.
 */
export function UnitEditor({ item, onClose, onSave }) {
  const count = Math.max(1, parseInt(item?.quantity, 10) || 1);
  const [rows, setRows] = useState(() =>
    unitsOf(item).map(({ id, sku, serial, extra }) => ({ id, sku, serial, extra }))
  );
  const [legacyCleared, setLegacyCleared] = useState(false);
  const [paste, setPaste] = useState("");
  const [error, setError] = useState("");

  const legacy = count > 1 && !legacyCleared ? String(item?.serial_number ?? "").trim() : "";

  const setSerial = (index, serial) => {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, serial } : row)));
  };

  const applyPaste = () => {
    try {
      setRows(serialsFromPaste(rows, paste));
      setPaste("");
      setError("");
    } catch (e) {
      setError(e.message);
    }
  };

  const save = () => {
    try {
      const base = legacyCleared ? { ...item, serial_number: "" } : item;
      const fields = unitFieldsFor(
        base,
        rows.map(({ id, serial }) => ({ id, serial }))
      );
      onSave(fields);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Serial numbers: ${item?.name || item?.sku}`}
      description={`${count} ${count === 1 ? "unit" : "units"} owned. Change the quantity in the Qty column.`}
      size="md"
      footer={
        <>
          <button type="button" onClick={onClose} style={buttonStyle}>
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            data-testid="save-unit-serials"
            style={{ ...buttonStyle, background: C.red || "var(--red)", borderColor: "transparent", fontWeight: 700 }}
          >
            Save serials
          </button>
        </>
      }
    >
      {legacy && (
        <div
          role="status"
          style={{
            fontSize: 12,
            color: C.yellow,
            background: "var(--tint-amber)",
            borderRadius: 6,
            padding: "8px 10px",
            marginBottom: 12,
            display: "flex",
            gap: 8,
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span>
            The older serial <strong>{legacy}</strong> is not on a unit yet. Type it on the unit it belongs to, or clear
            it.
          </span>
          <button type="button" onClick={() => setLegacyCleared(true)} style={{ ...buttonStyle, padding: "4px 8px" }}>
            Clear it
          </button>
        </div>
      )}

      <div style={{ display: "grid", gap: 6, marginBottom: 12 }}>
        <label htmlFor="unitPasteInput" style={{ fontSize: 12, color: C.muted }}>
          Paste serials, one per line, in unit order
        </label>
        <div style={{ display: "flex", gap: 8 }}>
          <textarea
            id="unitPasteInput"
            rows={2}
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            style={{ ...fieldStyle, fontFamily: "'BR Inter', monospace", resize: "vertical" }}
          />
          <button
            type="button"
            onClick={applyPaste}
            disabled={!paste.trim()}
            style={{ ...buttonStyle, alignSelf: "start" }}
          >
            Fill units
          </button>
        </div>
      </div>

      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", textAlign: "left" }}>
            <th style={{ padding: "6px 4px", width: 56 }}>Unit</th>
            <th style={{ padding: "6px 4px", width: 160 }}>Unit SKU</th>
            <th style={{ padding: "6px 4px" }}>Serial number</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id} style={{ borderTop: `1px solid ${C.border}` }}>
              <td style={{ padding: "6px 4px", fontSize: 12, color: C.muted }}>{index + 1}</td>
              <td style={{ padding: "6px 4px", fontSize: 12, color: C.yellow, fontWeight: 600 }}>{row.sku}</td>
              <td style={{ padding: "6px 4px" }}>
                <input
                  type="text"
                  aria-label={`Serial number for unit ${index + 1}`}
                  data-testid="unit-serial-input"
                  value={row.serial}
                  onChange={(e) => setSerial(index, e.target.value)}
                  placeholder={row.extra ? "Not printed: quantity is lower" : "Not entered"}
                  style={fieldStyle}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {error && (
        <div role="alert" style={{ marginTop: 12, fontSize: 12, color: C.red || "var(--red)" }}>
          {error}
        </div>
      )}
    </Modal>
  );
}

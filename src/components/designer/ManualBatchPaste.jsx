import React, { useMemo, useState } from "react";
import { TEMPLATES } from "../../config/tokens.js";
import { Button } from "../common/Button.jsx";
import { InlineAlert } from "../common/InlineAlert.jsx";
import { MANUAL_BATCH_FIELDS, prepareManualBatch } from "../../utils/manualLabelBatch.js";

const small = { fontSize: 11, lineHeight: 1.4, margin: 0 };
const cellStyle = { padding: "2px 6px", textAlign: "left", verticalAlign: "top", fontSize: 12 };

/**
 * Several manual labels at once, from rows pasted out of a spreadsheet (ST-C03, fixture FX-1). The rows are checked
 * by the same rules as one manual label, shown as a table with each row's problem, and queued whole on the size chosen
 * above, or not at all. Nothing is added to the Library.
 * onQueue(batch) returns truthy when the queue took the batch.
 */
export function ManualBatchPaste({ items, templateId, onQueue }) {
  const [text, setText] = useState("");
  const [submitted, setSubmitted] = useState("");
  const batch = useMemo(() => (submitted ? prepareManualBatch(submitted, { items }) : null), [submitted, items]);
  const sizeName = TEMPLATES[templateId]?.name || "the chosen size";
  const ready = batch && !batch.error && batch.blocked.length === 0 && batch.lines.length > 0;
  const headerHelp = MANUAL_BATCH_FIELDS.map((f) => `${f.label}${f.required ? "" : " (optional)"}`).join(", ");

  return (
    <details className="dsg-stack" data-testid="manual-batch-paste">
      <summary style={{ cursor: "pointer", fontSize: 13 }}>Paste several labels</summary>
      <p style={small}>
        Copy a table from Excel or Sheets with a header row first. Columns: {headerHelp}. Codes keep their leading
        zeros. Nothing is added to the Library.
      </p>
      <label className="dsg-stack">
        Pasted rows
        <textarea
          className="ui-textarea"
          rows={5}
          spellCheck={false}
          value={text}
          placeholder={"Label text\tCode\tCorner word\tCopies"}
          onChange={(event) => {
            setText(event.target.value);
            setSubmitted("");
          }}
        />
      </label>
      <div>
        <Button variant="secondary" disabled={!text.trim()} onClick={() => setSubmitted(text)}>
          Check pasted rows
        </Button>
      </div>
      {batch?.error && <InlineAlert tone="error">{batch.error}</InlineAlert>}
      {batch && !batch.error && (
        <>
          <div style={{ overflowX: "auto" }}>
            <table data-testid="manual-batch-table" style={{ borderCollapse: "collapse", width: "100%" }}>
              <thead>
                <tr>
                  {["Row", "Label text", "Code", "Corner word", "Copies", "Check"].map((h) => (
                    <th key={h} scope="col" style={cellStyle}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {batch.lines.map((line) => (
                  <tr key={line.row} data-row-ok={line.problems.length === 0 ? "yes" : "no"}>
                    <td style={cellStyle}>{line.row}</td>
                    <td style={cellStyle}>{line.title}</td>
                    <td style={cellStyle}>{line.code}</td>
                    <td style={cellStyle}>{line.badge}</td>
                    <td style={cellStyle}>{line.copies ?? "?"}</td>
                    <td style={cellStyle}>{line.problems.length ? line.problems.join(" ") : "OK"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {batch.blocked.length > 0 && <InlineAlert tone="error">{batch.blocked.join(" ")}</InlineAlert>}
          <p style={small}>
            {batch.lines.length} row(s), {batch.total} label(s) on {sizeName}.
          </p>
          <div>
            <Button
              disabled={!ready}
              onClick={() => {
                if (onQueue(batch)) {
                  setText("");
                  setSubmitted("");
                }
              }}
            >
              Add {batch.total} labels to Print Queue
            </Button>
          </div>
        </>
      )}
    </details>
  );
}

import React, { useState } from "react";
import { Download } from "lucide-react";
import { C, TEMPLATES } from "../../config/tokens.js";
import {
  createScanSession,
  recordScan,
  recordUnreadable,
  markFailed,
  undoLastScan,
  clearSku,
  resetScans,
  matchSku,
  sessionRows,
  sessionSummary,
  reprintList,
  sessionReportCsv,
  sessionReportText,
  SCAN_STATUS,
} from "../../utils/scanSession.js";
import { downloadTextFile } from "../../utils/cutterUtils.js";

// Scan check (ST-03). After a job is printed, read each label with a USB scanner (it types the code
// and presses Enter) or type the SKU and press Record. Each read is compared with the job: a label
// that is expected and not yet passed counts as a pass; anything else is flagged. Nothing is sent
// anywhere: the check and its CSV report stay on this computer.
//
// Mount with key={jobId} so a new job starts a new check.

const STATUS_TEXT = {
  [SCAN_STATUS.pass]: "Pass",
  [SCAN_STATUS.wrong]: "Not in this job",
  [SCAN_STATUS.duplicate]: "Extra: more scans than labels in this job",
  [SCAN_STATUS.unreadable]: "Would not scan",
};

const box = {
  background: "var(--control)",
  border: `1px solid ${C.border}`,
  borderRadius: 5,
  color: C.white,
  fontSize: 12,
  padding: "6px 8px",
  outline: "none",
};
const button = { ...box, cursor: "pointer", fontWeight: 700, fontSize: 11, padding: "5px 8px" };
const line = { fontSize: 11, lineHeight: 1.4, color: C.white, margin: "2px 0" };
const cell = {
  fontSize: 11,
  padding: "3px 6px",
  borderBottom: `1px solid ${C.border}`,
  color: C.white,
  textAlign: "left",
  whiteSpace: "nowrap",
};

function statusColour(status) {
  if (status === "pass") return C.green;
  if (status === "missing" || status === "failed") return C.red;
  return C.yellow;
}

export function ScanCheck({ manifest }) {
  const [session, setSession] = useState(() => createScanSession(manifest));
  const [input, setInput] = useState("");
  const [last, setLast] = useState(null);
  const [note, setNote] = useState("");
  const [clearArmed, setClearArmed] = useState(false);

  const sizeName = (id) => TEMPLATES[id]?.name ?? id ?? "";
  const rows = sessionRows(session);
  const summary = sessionSummary(session);
  const toReprint = reprintList(session);

  const readInput = () => {
    const value = input.trim();
    if (!value) {
      setNote("Scan a label or type its SKU first.");
      return;
    }
    const out = recordScan(session, value);
    setSession(out.session);
    setLast(out.scan);
    setInput("");
    setNote("");
  };

  const typedSku = () => {
    const value = input.trim();
    if (!value) {
      setNote("Type the SKU of the label first.");
      return null;
    }
    return value;
  };

  const recordWontScan = () => {
    const sku = typedSku();
    if (!sku) return;
    const out = recordUnreadable(session, sku);
    setSession(out.session);
    setLast(out.scan);
    setInput("");
    setNote(out.scan.sku ? `${out.scan.sku} marked for reprint.` : out.scan.warning || "");
  };

  const markBad = () => {
    const sku = typedSku();
    if (!sku) return;
    const match = matchSku(session, sku);
    if (!match) {
      setNote(`"${sku}" is not in this job, so it cannot be marked.`);
      return;
    }
    setSession(markFailed(session, match.sku, "Marked bad by the operator"));
    setInput("");
    setNote(`${match.sku} marked as bad for reprint.`);
  };

  const undo = () => {
    setSession(undoLastScan(session));
    setLast(null);
    setNote("Last read removed.");
  };

  const retest = () => {
    const sku = typedSku();
    if (!sku) return;
    const match = matchSku(session, sku);
    if (!match) {
      setNote(`"${sku}" is not in this job.`);
      return;
    }
    setSession(clearSku(session, match.sku));
    setInput("");
    setNote(`${match.sku} cleared for retest.`);
  };

  const clearAll = () => {
    if (!clearArmed) {
      setClearArmed(true);
      setNote("Press Clear all again to forget every read. Save the CSV first if you need it.");
      return;
    }
    setSession(resetScans(session));
    setLast(null);
    setClearArmed(false);
    setNote("All reads cleared.");
  };

  const saveReport = () => {
    const csv = sessionReportCsv(session, { sizeName });
    downloadTextFile(`${session.jobId || "scan"}-scan-check.csv`, csv, "text/csv");
  };

  return (
    <div style={{ display: "grid", gap: 8, fontSize: 11 }}>
      <div style={{ fontSize: 11, fontWeight: 800, color: summary.allPass ? C.green : C.white }}>
        {sessionReportText(session)}
      </div>

      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <label htmlFor="scan-input" style={{ ...line, fontWeight: 700, whiteSpace: "nowrap" }}>
          Scan or type
        </label>
        <input
          id="scan-input"
          value={input}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              readInput();
            }
          }}
          placeholder="SKU from the label"
          style={{ ...box, flex: 1, minWidth: 0 }}
        />
        <button type="button" onClick={readInput} style={button}>
          Record
        </button>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        <button
          type="button"
          onClick={recordWontScan}
          style={button}
          title="Type the SKU first. The label is marked for reprint."
        >
          Would not scan
        </button>
        <button
          type="button"
          onClick={markBad}
          style={button}
          title="Type the SKU first. Use for a label that scans but is smudged or misprinted."
        >
          Mark bad
        </button>
        <button
          type="button"
          onClick={retest}
          style={button}
          title="Type the SKU first. Forgets its reads so the labels can be scanned again."
        >
          Retest SKU
        </button>
        <button type="button" onClick={undo} style={button} disabled={!session.scans.length}>
          Undo last read
        </button>
        <button type="button" onClick={clearAll} style={button} disabled={!session.scans.length}>
          {clearArmed ? "Clear all (confirm)" : "Clear all"}
        </button>
      </div>

      {note && (
        <div role="status" aria-live="polite" style={{ ...line, color: C.muted }}>
          {note}
        </div>
      )}
      {last && (
        <div
          role="status"
          aria-live="polite"
          style={{
            ...line,
            fontWeight: 700,
            color: last.status === SCAN_STATUS.pass ? C.green : C.red,
          }}
        >
          {STATUS_TEXT[last.status]}: {last.value || "(empty read)"}
          {last.warning ? ` (${last.warning})` : ""}
        </div>
      )}

      {rows.length > 0 && (
        <div style={{ overflowX: "auto", maxHeight: 220, overflowY: "auto" }}>
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead>
              <tr>
                {["SKU", "Size", "Expected", "Passed", "Extra", "No scan", "Bad", "Missing", "Status"].map((h) => (
                  <th key={h} style={{ ...cell, color: C.muted, fontWeight: 700 }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.sku}>
                  <td style={cell}>{r.sku}</td>
                  <td style={cell}>{r.sizes.map((s) => sizeName(s.templateId)).join(", ")}</td>
                  <td style={cell}>{r.expected}</td>
                  <td style={cell}>{r.passed}</td>
                  <td style={cell}>{r.duplicates}</td>
                  <td style={cell}>{r.unreadable}</td>
                  <td style={cell}>{r.failed}</td>
                  <td style={cell}>{r.missing}</td>
                  <td style={{ ...cell, color: statusColour(r.status), fontWeight: 700 }}>
                    {r.status === "pass"
                      ? "Pass"
                      : r.status === "missing"
                        ? "Missing"
                        : r.status === "failed"
                          ? "Bad"
                          : "Extra"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {session.scans.length > 0 && toReprint.length > 0 && (
        <details>
          <summary style={{ ...line, cursor: "pointer", fontWeight: 700 }}>
            Labels to print again ({toReprint.length})
          </summary>
          {toReprint.slice(0, 30).map((p, i) => (
            <div key={`${p.sku}-${i}`} style={line}>
              {p.sku} · {sizeName(p.templateId)} · {p.reason}
            </div>
          ))}
          {toReprint.length > 30 && (
            <div style={{ ...line, color: C.muted }}>and {toReprint.length - 30} more (see the CSV)</div>
          )}
        </details>
      )}

      {session.scans.length > 0 && (
        <details>
          <summary style={{ ...line, cursor: "pointer" }}>Recent reads ({session.scans.length})</summary>
          {session.scans
            .slice(-10)
            .reverse()
            .map((s) => (
              <div key={s.id} style={line}>
                #{s.id} {s.value || "(empty)"}: {STATUS_TEXT[s.status]}
              </div>
            ))}
        </details>
      )}

      <button
        type="button"
        onClick={saveReport}
        style={{
          ...button,
          display: "flex",
          alignItems: "center",
          gap: 6,
          justifyContent: "center",
        }}
      >
        <Download size={12} /> Save scan report (.csv)
      </button>
    </div>
  );
}

export default ScanCheck;

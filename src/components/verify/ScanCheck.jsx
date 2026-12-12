import React, { useState } from "react";
import { C, TEMPLATES } from "../../config/tokens.js";
import { Button } from "../common/Button.jsx";
import { CONCEPT_ICONS, Icon } from "../common/Icon.jsx";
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
};
const line = { fontSize: 11, lineHeight: 1.4, color: C.white, margin: "2px 0" };
const cell = {
  fontSize: 11,
  padding: "3px 6px",
  borderBottom: `1px solid ${C.border}`,
  color: C.white,
  textAlign: "left",
  whiteSpace: "nowrap",
};
const headCell = {
  ...cell,
  color: C.muted,
  fontWeight: 700,
  position: "sticky",
  top: 0,
  zIndex: 1,
  background: "var(--control)",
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
    setClearArmed(false);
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
    setClearArmed(false);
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
    setClearArmed(false);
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

  const lastText = last
    ? `${STATUS_TEXT[last.status]}: ${last.value || "(empty read)"}${last.warning ? ` (${last.warning})` : ""}`
    : "";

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
        <Button variant="primary" size="sm" onClick={readInput}>
          Record
        </Button>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        <Button
          variant="secondary"
          size="sm"
          onClick={recordWontScan}
          title="Type the SKU first. The label is marked for reprint."
        >
          Would not scan
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={markBad}
          title="Type the SKU first. Use for a label that scans but is smudged or misprinted."
        >
          Mark bad
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={retest}
          title="Type the SKU first. Forgets its reads so the labels can be scanned again."
        >
          Retest SKU
        </Button>
        <Button variant="secondary" size="sm" onClick={undo} disabled={!session.scans.length}>
          Undo last read
        </Button>
        <Button variant="secondary" size="sm" onClick={clearAll} disabled={!session.scans.length}>
          {clearArmed ? "Clear all (confirm)" : "Clear all"}
        </Button>
      </div>

      <div style={{ ...line, color: C.muted }}>
        Would not scan, Mark bad and Retest SKU each need the SKU typed first. Retest SKU forgets every read for that
        SKU and cannot be undone.
      </div>

      <div role="status" aria-live="polite" style={{ ...line, color: C.muted }}>
        {last && (
          <span
            style={{
              fontWeight: 700,
              color: last.status === SCAN_STATUS.pass ? C.green : C.red,
            }}
          >
            {lastText}
          </span>
        )}
        {last && note ? " " : null}
        {note}
      </div>

      {rows.length > 0 && (
        <div
          role="region"
          aria-label="Scan results"
          style={{
            overflowX: "auto",
            maxHeight: 220,
            overflowY: "auto",
            boxShadow: "inset -10px 0 8px -8px rgba(0, 0, 0, 0.5)",
          }}
        >
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead>
              <tr>
                {["SKU", "Size", "Expected", "Passed", "Extra", "No scan", "Bad", "Missing", "Status"].map((h) => (
                  <th key={h} style={headCell}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.sku}>
                  <td style={cell}>{r.sku}</td>
                  <td style={{ ...cell, whiteSpace: "normal" }}>
                    {r.sizes.map((s) => sizeName(s.templateId)).join(", ")}
                  </td>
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

      <Button
        variant="secondary"
        size="sm"
        onClick={saveReport}
        leftIcon={<Icon as={CONCEPT_ICONS.exportCsv} size="xs" />}
      >
        Save scan report (.csv)
      </Button>
    </div>
  );
}

export default ScanCheck;

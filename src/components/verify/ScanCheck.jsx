import React, { useEffect, useId, useRef, useState } from "react";
import { Download } from "lucide-react";
import { TEMPLATES } from "../../config/tokens.js";
import { Button } from "../common/Button.jsx";
import { Field } from "../common/Field.jsx";
import { InlineAlert } from "../common/InlineAlert.jsx";
import { StatusChip } from "../common/StatusChip.jsx";
import { isDialogOpen } from "../../utils/navigation.js";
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

// One meaning per tone (DESIGN_PLAN A4): green = passed, amber = still to do, red = needs action.
const ROW_CHIPS = {
  pass: { tone: "green", label: "Pass" },
  missing: { tone: "amber", label: "Missing" },
  failed: { tone: "red", label: "Bad" },
};
// Anything else in the table (more scans than labels) reads as Extra.
const rowChip = (status) => ROW_CHIPS[status] || { tone: "amber", label: "Extra" };

function summaryChip(summary) {
  if (summary.allPass) return { tone: "green", label: "All labels passed" };
  if (summary.complete) return { tone: "red", label: "Scanned, with problems" };
  return { tone: "amber", label: "Check not complete" };
}

// A note is a message about the last action. Refusals are "error" (shown as alerts); the rest are plain status.
const note = (text, tone) => (text ? { text, tone } : null);

export function ScanCheck({ manifest }) {
  const [session, setSession] = useState(() => createScanSession(manifest));
  const [input, setInput] = useState("");
  const [last, setLast] = useState(null);
  const [message, setMessage] = useState(null);
  const [clearArmed, setClearArmed] = useState(false);
  const inputRef = useRef(null);
  const messageId = useId();

  // The check mounts inside <details id="scan-check">. When that opens, the scan box takes focus so a scanner
  // user can read straight away.
  useEffect(() => {
    const details = inputRef.current?.closest("details");
    if (!details) return undefined;
    // An app dialog on screen keeps the focus: typing and a scanner's Enter must not reach the page behind it.
    // The header's Verify request focuses the scan box once the dialog closes.
    const focusWhenOpen = () => {
      if (!details.open) return;
      requestAnimationFrame(() => {
        if (isDialogOpen(document)) return;
        inputRef.current?.focus();
      });
    };
    details.addEventListener("toggle", focusWhenOpen);
    return () => details.removeEventListener("toggle", focusWhenOpen);
  }, []);

  const sizeName = (id) => TEMPLATES[id]?.name ?? id ?? "";
  const rows = sessionRows(session);
  const summary = sessionSummary(session);
  const toReprint = reprintList(session);
  const chip = summaryChip(summary);
  const passedPercent = summary.expectedLabels ? Math.round((summary.passed / summary.expectedLabels) * 100) : 0;

  const readInput = () => {
    setClearArmed(false);
    const value = input.trim();
    if (!value) {
      setMessage(note("Scan a label or type its SKU first.", "error"));
      return;
    }
    const out = recordScan(session, value);
    setSession(out.session);
    setLast(out.scan);
    setInput("");
    setMessage(null);
  };

  const typedSku = () => {
    setClearArmed(false);
    const value = input.trim();
    if (!value) {
      setMessage(note("Type the SKU of the label first.", "error"));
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
    setMessage(
      out.scan.sku ? note(`${out.scan.sku} marked for reprint.`, "info") : note(out.scan.warning || "", "warn")
    );
  };

  const markBad = () => {
    const sku = typedSku();
    if (!sku) return;
    const match = matchSku(session, sku);
    if (!match) {
      setMessage(note(`"${sku}" is not in this job, so it cannot be marked.`, "error"));
      return;
    }
    setSession(markFailed(session, match.sku, "Marked bad by the operator"));
    setInput("");
    setMessage(note(`${match.sku} marked as bad for reprint.`, "info"));
  };

  const undo = () => {
    setClearArmed(false);
    setSession(undoLastScan(session));
    setLast(null);
    setMessage(note("Last read removed.", "info"));
  };

  const retest = () => {
    const sku = typedSku();
    if (!sku) return;
    const match = matchSku(session, sku);
    if (!match) {
      setMessage(note(`"${sku}" is not in this job.`, "error"));
      return;
    }
    setSession(clearSku(session, match.sku));
    setInput("");
    setMessage(note(`${match.sku} cleared for retest.`, "info"));
  };

  const clearAll = () => {
    if (!clearArmed) {
      setClearArmed(true);
      setMessage(note("Press Clear all again to forget every read. Save the CSV first if you need it.", "warn"));
      return;
    }
    setSession(resetScans(session));
    setLast(null);
    setClearArmed(false);
    setMessage(note("All reads cleared.", "info"));
  };

  // A SKU in the table fills the scan box, so the action buttons below act on that label.
  const fillSku = (sku) => {
    setInput(sku);
    inputRef.current?.focus();
  };

  const saveReport = () => {
    const csv = sessionReportCsv(session, { sizeName });
    downloadTextFile(`${session.jobId || "scan"}-scan-check.csv`, csv, "text/csv");
  };

  return (
    <div className="imp-scan">
      <div className="imp-entry">
        <Field label="Scan or type" id="scan-input">
          <input
            ref={inputRef}
            className="ui-input"
            data-testid="scan-input"
            value={input}
            autoComplete="off"
            spellCheck={false}
            aria-describedby={message ? messageId : undefined}
            aria-invalid={message?.tone === "error" ? "true" : undefined}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                readInput();
              }
            }}
            placeholder="SKU from the label"
          />
        </Field>
        <Button variant="primary" onClick={readInput}>
          Record
        </Button>
      </div>

      <div className="imp-scan-status">
        <StatusChip tone={chip.tone}>{chip.label}</StatusChip>
        <p className="imp-line">{sessionReportText(session)}</p>
        <div
          className="imp-progress"
          role="progressbar"
          aria-label="Labels passed"
          aria-valuemin={0}
          aria-valuemax={summary.expectedLabels}
          aria-valuenow={summary.passed}
          aria-valuetext={`${summary.passed} of ${summary.expectedLabels} labels passed`}
        >
          <span className="imp-progress-bar" style={{ width: `${passedPercent}%` }} />
        </div>
      </div>

      {message && (
        <InlineAlert tone={message.tone} id={messageId}>
          {message.text}
        </InlineAlert>
      )}

      {last && (
        <InlineAlert
          tone={last.status === SCAN_STATUS.pass ? "ok" : "error"}
          className="imp-banner"
          title={`${STATUS_TEXT[last.status]}: ${last.value || "(empty read)"}`}
        >
          {last.warning ? `(${last.warning})` : null}
        </InlineAlert>
      )}

      <div className="imp-actions">
        <Button
          variant="secondary"
          onClick={recordWontScan}
          title="Type the SKU first. The label is marked for reprint."
        >
          Would not scan
        </Button>
        <Button
          variant="secondary"
          onClick={markBad}
          title="Type the SKU first. Use for a label that scans but is smudged or misprinted."
        >
          Mark bad
        </Button>
        <Button
          variant="secondary"
          onClick={retest}
          title="Type the SKU first. Forgets its reads so the labels can be scanned again."
        >
          Retest SKU
        </Button>
        <Button variant="ghost" onClick={undo} disabled={!session.scans.length}>
          Undo last read
        </Button>
        <Button
          variant="danger"
          onClick={clearAll}
          disabled={!session.scans.length}
          data-armed={clearArmed ? "true" : undefined}
        >
          {clearArmed ? "Clear all (confirm)" : "Clear all"}
        </Button>
      </div>
      <p className="ui-help">
        Would not scan, Mark bad and Retest SKU each need the SKU typed first. Retest SKU forgets every read for that
        SKU and cannot be undone.
      </p>
      {!session.scans.length && <p className="ui-help">Undo and Clear all turn on after the first read.</p>}

      {rows.length > 0 && (
        <div role="region" aria-label="Scan results" className="ui-table-wrap imp-table-wrap">
          <table className="ui-table">
            <caption className="sr-only">Expected labels for each SKU, with what has been read</caption>
            <thead>
              <tr>
                <th scope="col">SKU</th>
                <th scope="col">Status</th>
                <th scope="col">Size</th>
                <th scope="col" className="imp-num">
                  Expected
                </th>
                <th scope="col" className="imp-num">
                  Passed
                </th>
                <th scope="col" className="imp-num imp-opt">
                  Extra
                </th>
                <th scope="col" className="imp-num imp-opt">
                  No scan
                </th>
                <th scope="col" className="imp-num imp-opt">
                  Bad
                </th>
                <th scope="col" className="imp-num imp-opt">
                  Missing
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const status = rowChip(r.status);
                return (
                  <tr key={r.sku}>
                    <th scope="row" className="imp-sticky">
                      <button
                        type="button"
                        className="ui-link imp-sku-link"
                        aria-label={`Use ${r.sku} in the scan box`}
                        onClick={() => fillSku(r.sku)}
                      >
                        {r.sku}
                      </button>
                    </th>
                    <td>
                      <StatusChip tone={status.tone}>{status.label}</StatusChip>
                    </td>
                    <td>{r.sizes.map((s) => sizeName(s.templateId)).join(", ")}</td>
                    <td className="imp-num">{r.expected}</td>
                    <td className="imp-num">{r.passed}</td>
                    <td className="imp-num imp-opt">{r.duplicates}</td>
                    <td className="imp-num imp-opt">{r.unreadable}</td>
                    <td className="imp-num imp-opt">{r.failed}</td>
                    <td className="imp-num imp-opt">{r.missing}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {session.scans.length > 0 && toReprint.length > 0 && (
        <details className="imp-details">
          <summary>Labels to print again ({toReprint.length})</summary>
          <div className="imp-details-body">
            {toReprint.slice(0, 30).map((p, i) => (
              <p key={`${p.sku}-${i}`} className="imp-line">
                {p.sku} · {sizeName(p.templateId)} · {p.reason}
              </p>
            ))}
            {toReprint.length > 30 && (
              <p className="imp-line imp-line--muted">and {toReprint.length - 30} more (see the CSV)</p>
            )}
          </div>
        </details>
      )}

      {session.scans.length > 0 && (
        <details className="imp-details">
          <summary>Recent reads ({session.scans.length})</summary>
          <div className="imp-details-body">
            {session.scans
              .slice(-10)
              .reverse()
              .map((s) => (
                <p key={s.id} className="imp-line">
                  #{s.id} {s.value || "(empty)"}: {STATUS_TEXT[s.status]}
                </p>
              ))}
          </div>
        </details>
      )}

      <div className="imp-actions">
        <Button variant="secondary" onClick={saveReport} leftIcon={<Download size={14} />}>
          Save scan report (.csv)
        </Button>
      </div>
    </div>
  );
}

export default ScanCheck;

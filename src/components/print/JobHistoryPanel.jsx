// ST-11: the job history on the print page: each job's stage and counts, the steps taken on it, its reprints and
// notes, the prints still waiting for the operator's result, and the notice of a reprint in progress. Every change
// goes through history.recordAll, which refuses anything the history does not accept; the refusal is shown here.
import React, { useState } from "react";
import { C } from "../../config/tokens.js";
import { labelsForStep } from "../../utils/jobHistory.js";
import { buildOsHistoryReceipt, receiptUnitChoices } from "../../utils/osHistoryReceipt.js";
import {
  awaitingGroups,
  labelText,
  noteDrafts,
  paperText,
  reprintRequest,
  resultDrafts,
  spoiledReprint,
  stepDrafts,
} from "../../utils/jobHistoryActions.js";

const PRINTED = new Set(["printed", "cut", "verified", "applied"]);
const STEPS = [
  ["cut_confirmed", "Cut confirmed"],
  ["verified", "Verified"],
  ["applied", "Applied"],
];

const button = {
  padding: "5px 8px",
  background: "var(--control)",
  border: `1px solid ${C.border}`,
  borderRadius: 5,
  color: C.white,
  fontSize: 11,
  cursor: "pointer",
};
const buttonOff = { ...button, color: C.muted, cursor: "not-allowed" };
const field = {
  padding: "6px 8px",
  background: "var(--control)",
  border: `1px solid ${C.border}`,
  borderRadius: 5,
  color: C.white,
  fontSize: 11,
  outline: "none",
};
const line = { fontSize: 11, lineHeight: 1.45, color: C.white, margin: "2px 0" };
const muted = { ...line, color: C.muted };
const heading = {
  fontSize: 10,
  fontWeight: 700,
  color: C.muted,
  textTransform: "uppercase",
  marginBottom: 3,
};
const card = {
  border: `1px solid ${C.border}`,
  borderRadius: 6,
  padding: 8,
  background: "var(--surface2)",
  display: "grid",
  gap: 6,
};

const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const when = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString();
};

// Runs one change to the history. A refusal is shown in plain words, and null is returned.
function recorder(history, showToast) {
  return async (makeDrafts, done) => {
    const r = await history.recordAll(makeDrafts);
    if (!r.ok) {
      showToast(r.errors[0] || "Nothing was recorded.", "error");
      return null;
    }
    if (done) showToast(done);
    return r;
  };
}

/** The job history: totals, then each job with the steps that can be taken on it. */
export function JobHistoryPanel({
  history,
  showToast,
  paperSize,
  cutterOn,
  orientation = "portrait",
  reprintBlocked = false,
  onStartReprint,
  isPhone = false,
}) {
  if (history.status === "loading") return <div style={line}>Loading the job history…</div>;
  if (history.status === "error") {
    return (
      <div role="alert" style={{ ...line, color: C.red }}>
        {history.error}
      </div>
    );
  }
  const { view } = history;
  const { totals } = view;
  const record = recorder(history, showToast);
  const shown = view.jobs.slice(0, 30);
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div style={line}>
        {count(totals.jobs, "job")} · {totals.goodLabels} labels confirmed printed · {totals.spoiledLabels} spoiled ·{" "}
        {totals.awaitingResult} unknown until confirmed
      </div>
      {history.skipped > 0 && (
        <div style={{ ...line, color: C.yellow }}>
          {history.skipped} saved {history.skipped === 1 ? "entry" : "entries"} could not be read. They are kept, and
          not counted.
        </div>
      )}
      {view.rejected.length > 0 && (
        <div style={muted}>
          {view.rejected.length === 1
            ? "One recorded entry does not fit the history as it stands, so it is not counted."
            : `${view.rejected.length} recorded entries do not fit the history as it stands, so they are not counted.`}{" "}
          Latest: {view.rejected[view.rejected.length - 1].problem}
        </div>
      )}
      {view.jobs.length === 0 && <div style={muted}>No job has been printed or exported yet.</div>}
      {shown.map((job) => (
        <JobCard
          key={job.jobId}
          job={job}
          historyEvents={history.events}
          view={view}
          record={record}
          showToast={showToast}
          paperSize={paperSize}
          cutterOn={cutterOn}
          orientation={orientation}
          reprintBlocked={reprintBlocked}
          onStartReprint={onStartReprint}
          isPhone={isPhone}
        />
      ))}
      {view.jobs.length > shown.length && (
        <div style={muted}>and {count(view.jobs.length - shown.length, "older job")}</div>
      )}
    </div>
  );
}

// Phones get taller tap targets; desktop keeps the compact sizes.
const tapSize = (isPhone) => (isPhone ? { minHeight: 44 } : null);
const tapRow = (isPhone) => (isPhone ? { minHeight: 44, display: "flex", alignItems: "center", gap: 6 } : null);

function JobCard({
  job,
  historyEvents,
  view,
  record,
  showToast,
  paperSize,
  cutterOn,
  orientation = "portrait",
  reprintBlocked,
  onStartReprint,
  isPhone,
}) {
  const [form, setForm] = useState(null); // "reprint", "note" or null
  const tap = tapSize(isPhone);
  const reprintFormId = `job-${job.jobId}-reprint-form`.replace(/[^A-Za-z0-9_-]/g, "-");
  const noteFormId = `job-${job.jobId}-note-form`.replace(/[^A-Za-z0-9_-]/g, "-");
  const [picked, setPicked] = useState([]);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [receiptUnit, setReceiptUnit] = useState("");
  let receiptChoices = [],
    receiptProblem = "";
  try {
    receiptChoices = receiptUnitChoices(historyEvents, job.jobId);
  } catch (err) {
    receiptProblem = err.message || "Receipt identity unavailable.";
  }
  const downloadReceipt = () => {
    try {
      const file = buildOsHistoryReceipt(historyEvents, job.jobId, receiptUnit || null);
      if (!file.events.length) throw new Error("No recorded OS unit outcomes to export.");
      const url = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "babin-sticker-history-" + job.jobId + ".json";
      try {
        link.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      showToast("Receipt file prepared for review in Rental OS. Nothing synced automatically.");
    } catch (err) {
      showToast(err.message || "Receipt export failed.", "error");
    }
  };
  const printed = job.labelKeys.filter((k) => PRINTED.has(view.labels.get(k)?.status));
  const spoiled = job.labelKeys.filter((k) => view.labels.get(k)?.status === "spoiled");
  // A reprint prints on the paper, the sheet orientation and the cutter setting of the job it reprints.
  const jobOrientation = job.latestPaperSize === "Roll" ? null : (job.latestOrientation ?? "portrait");
  const nowOrientation = paperSize === "Roll" ? null : orientation;
  const paperAndCutterMatch = job.latestPaperSize === paperSize && Boolean(job.latestCutter) === Boolean(cutterOn);
  const paperMatches = paperAndCutterMatch && jobOrientation === nowOrientation;
  const mismatch = `Reprints of this job print on ${paperText(job.latestPaperSize)}${
    jobOrientation === "landscape" ? ", landscape" : ""
  }${job.latestCutter ? " with the cutter" : ""}. ${
    paperAndCutterMatch ? "Set Sheet Orientation to match first." : "Set Paper Format to match first."
  }`;
  const blocked = reprintBlocked || !paperMatches;
  const blockReason = reprintBlocked ? "Finish or cancel the reprint in progress first." : mismatch;
  const canConfirm = picked.length > 0 && reason.trim().length > 0 && !blocked;

  const reprintPicked = async () => {
    if (!paperMatches) {
      showToast(mismatch, "error");
      return;
    }
    const r = await record((v, events) => reprintRequest(v, events, job.jobId, picked, reason));
    if (!r) return;
    setForm(null);
    setPicked([]);
    setReason("");
    onStartReprint(r.result);
  };
  const reprintSpoiled = async () => {
    if (!paperMatches) {
      showToast(mismatch, "error");
      return;
    }
    const r = await record((v, events) => spoiledReprint(v, events, job.jobId));
    if (r) onStartReprint(r.result);
  };
  const addNote = async () => {
    const r = await record((v) => noteDrafts(v, job.jobId, note), "Note saved");
    if (!r) return;
    setNote("");
    setForm(null);
  };
  const toggle = (key) => setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));

  return (
    <div style={card}>
      <div>
        <h3 style={{ margin: 0, fontSize: 12, fontWeight: 800, color: C.white }}>{job.jobId}</h3>
        <div style={line}>
          {job.stage} · {count(job.counts.labels, "label")} · {count(job.revisions.length, "revision")}
          {job.parentJobId ? ` · reprint of ${job.parentJobId}` : ""}
        </div>
        <div style={muted}>
          {job.counts.good} printed · {job.counts.cut} cut or later · {job.counts.verified} verified ·{" "}
          {job.counts.applied} applied
          {job.counts.spoiled ? ` · ${job.counts.spoiled} spoiled` : ""}
          {job.counts.pending ? ` · ${job.counts.pending} not printed` : ""}
          {job.counts.submitted ? ` · ${job.counts.submitted} unknown until confirmed` : ""}
        </div>
      </div>
      {receiptProblem && (
        <div role="status" style={muted}>
          {receiptProblem}
        </div>
      )}
      {receiptChoices.length > 0 && !receiptProblem && (
        <div style={{ display: "grid", gap: 6 }}>
          <div style={muted}>Rental OS receipt · operator review required</div>
          <label style={line}>
            Unit
            <select
              aria-label="Receipt unit"
              value={receiptUnit}
              onChange={(e) => setReceiptUnit(e.target.value)}
              style={{ ...field, marginLeft: 6 }}
            >
              <option value="">All units in this job</option>
              {receiptChoices.map((u) => (
                <option key={u.unit_id} value={u.unit_id}>
                  {u.asset_tag}
                </option>
              ))}
            </select>
          </label>
          <button type="button" style={button} onClick={downloadReceipt}>
            Export OS history receipt
          </button>
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {STEPS.map(([step, text]) => {
          const n = labelsForStep(view, job.jobId, step).length;
          if (n === 0) return null;
          return (
            <button
              key={step}
              style={{ ...button, ...tap }}
              onClick={() => record((v) => stepDrafts(v, job.jobId, step), `${text}: ${count(n, "label")}`)}
            >
              {text} ({n})
            </button>
          );
        })}
        {printed.length > 0 && (
          <button
            style={blocked ? { ...buttonOff, ...tap } : { ...button, ...tap }}
            disabled={blocked}
            title={blocked ? blockReason : "Print printed labels again, with a reason"}
            aria-expanded={form === "reprint"}
            aria-controls={form === "reprint" ? reprintFormId : undefined}
            onClick={() => setForm(form === "reprint" ? null : "reprint")}
          >
            Reprint…
          </button>
        )}
        {spoiled.length > 0 && (
          <button
            style={blocked ? { ...buttonOff, ...tap } : { ...button, ...tap }}
            disabled={blocked}
            title={blocked ? blockReason : "Print the spoiled labels again. Their reasons stay in the history."}
            onClick={reprintSpoiled}
          >
            Print {spoiled.length} spoiled again
          </button>
        )}
        <button
          style={{ ...button, ...tap }}
          aria-expanded={form === "note"}
          aria-controls={form === "note" ? noteFormId : undefined}
          onClick={() => setForm(form === "note" ? null : "note")}
        >
          Add note
        </button>
      </div>
      {blocked && <div style={muted}>{blockReason}</div>}
      {form === "reprint" && (
        <div id={reprintFormId} style={{ display: "grid", gap: 6 }}>
          <h4 style={{ margin: 0, ...heading }}>Labels to print again</h4>
          {printed.map((k) => (
            <label key={k} style={{ ...line, ...tapRow(isPhone) }}>
              <input type="checkbox" checked={picked.includes(k)} onChange={() => toggle(k)} /> {labelText(k)}
            </label>
          ))}
          <input
            aria-label="Reason for the reprint"
            placeholder="Why, for example: smudged, torn, wrong text"
            maxLength={200}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            style={field}
          />
          {!paperMatches && <div style={{ ...line, color: C.yellow }}>{mismatch}</div>}
          {!canConfirm && !blocked && <div style={muted}>Tick the labels and give a reason to continue.</div>}
          <div style={{ display: "flex", gap: 6 }}>
            <button
              style={canConfirm ? { ...button, ...tap } : { ...buttonOff, ...tap }}
              disabled={!canConfirm}
              onClick={reprintPicked}
            >
              Reprint {count(picked.length, "label")}
            </button>
            <button style={{ ...button, ...tap }} onClick={() => setForm(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {form === "note" && (
        <div id={noteFormId} style={{ display: "flex", gap: 6 }}>
          <input
            aria-label="Note for this job"
            placeholder="A note on this job"
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            style={{ ...field, flex: 1 }}
          />
          <button style={{ ...button, ...tap }} onClick={addNote}>
            Save note
          </button>
        </div>
      )}
      {job.reprints.map((r) => (
        <div key={r.reprintJobId} style={muted}>
          Reprinted as {r.reprintJobId}: {count(r.labels.length, "label")}. Reason: {r.reason}
        </div>
      ))}
      {job.notes.slice(-3).map((n, i) => (
        <div key={`${n.at}-${i}`} style={muted}>
          {when(n.at)} · {n.text}
        </div>
      ))}
      {job.notes.length > 3 && <div style={muted}>and {count(job.notes.length - 3, "older note")}</div>}
    </div>
  );
}

/**
 * The prints sent to the printer that the operator has not decided yet. Every label starts ticked as printed;
 * the operator unticks any that did not come out. Nothing is counted until one of the two buttons records it.
 */
export function AwaitingPrints({ history, showToast, isPhone = false }) {
  const tap = tapSize(isPhone);
  const [missed, setMissed] = useState(() => new Set());
  const groups = history.view ? awaitingGroups(history.view) : [];
  if (groups.length === 0) return null;
  const waiting = groups.flatMap((g) => g.labels);
  const printedKeys = waiting.filter((k) => !missed.has(k));
  const missedKeys = waiting.filter((k) => missed.has(k));
  const toggle = (key) =>
    setMissed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const decide = async (outcome, keys) => {
    const r = await history.recordAll((v) => resultDrafts(v, outcome, keys));
    if (!r.ok) {
      showToast(r.errors[0], "error");
      return;
    }
    // Only the decided labels leave the list; the other group keeps its ticks.
    setMissed((prev) => new Set([...prev].filter((k) => !keys.includes(k))));
    showToast(
      outcome === "printed"
        ? `${count(keys.length, "label")} confirmed printed`
        : `${count(keys.length, "label")} cleared: not printed`
    );
  };
  return (
    <div
      role="status"
      style={{
        border: `1px solid ${C.yellow}`,
        borderRadius: 6,
        padding: 8,
        marginBottom: 8,
        background: "var(--surface2)",
        display: "grid",
        gap: 4,
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 800, color: C.white }}>
        {count(waiting.length, "label")} sent to the printer, unknown until confirmed. Did they come out?
      </div>
      <div style={{ fontSize: 10, color: C.muted }}>
        Untick any label that did not print. Nothing is counted until you confirm it.
      </div>
      <div style={{ display: "grid", gap: 4, maxHeight: 220, overflowY: "auto" }}>
        {groups.map((g) => (
          <div key={`${g.jobId}|${g.revisionId}`} style={{ display: "grid", gap: 2 }}>
            <h4 style={{ margin: 0, ...heading }}>Job {g.jobId}</h4>
            {g.labels.map((k) => (
              <label key={k} style={{ ...line, ...tapRow(isPhone) }}>
                <input type="checkbox" checked={!missed.has(k)} onChange={() => toggle(k)} /> {labelText(k)}
              </label>
            ))}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
        <button
          style={printedKeys.length ? { ...button, ...tap } : { ...buttonOff, ...tap }}
          disabled={!printedKeys.length}
          onClick={() => decide("printed", printedKeys)}
        >
          Confirm printed ({printedKeys.length})
        </button>
        <button
          style={missedKeys.length ? { ...button, ...tap } : { ...buttonOff, ...tap }}
          disabled={!missedKeys.length}
          onClick={() => decide("print_failed", missedKeys)}
        >
          Did not print ({missedKeys.length})
        </button>
      </div>
    </div>
  );
}

/** The reprint in progress: its labels, its reason, and the way out of it. */
export function ReprintNotice({ reprint, onCancel }) {
  return (
    <div
      role="status"
      style={{
        border: `1px solid ${C.cyan}`,
        borderRadius: 6,
        padding: 10,
        display: "grid",
        gap: 6,
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 800, color: C.white }}>
        Reprint {reprint.reprintJobId}: {count(reprint.keys.length, "label")} from job {reprint.parentJobId}
      </div>
      <div style={line}>Reason: {reprint.reason}</div>
      <div style={muted}>Each label keeps its SKU and copy number. The queue on the left is not changed.</div>
      {reprint.keys.map((k) => (
        <div key={k} style={line}>
          • {labelText(k)}
        </div>
      ))}
      <div>
        <button style={button} onClick={onCancel}>
          Cancel reprint
        </button>
      </div>
    </div>
  );
}

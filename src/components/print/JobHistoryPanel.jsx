// ST-11: the job history on the print page: each job's stage and counts, the steps taken on it, its reprints and
// notes, the prints still waiting for the operator's result, and the notice of a reprint in progress. Every change
// goes through history.recordAll, which refuses anything the history does not accept; the refusal is shown here.
import React, { useState } from "react";
import { Download, Printer, StickyNote } from "lucide-react";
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
import { Button } from "../common/Button.jsx";
import { EmptyState } from "../common/EmptyState.jsx";
import { InlineAlert } from "../common/InlineAlert.jsx";
import { Menu } from "../common/Menu.jsx";
import { StatusChip } from "../common/StatusChip.jsx";

const PRINTED = new Set(["printed", "cut", "verified", "applied"]);
const STEPS = [
  ["cut_confirmed", "Cut confirmed"],
  ["verified", "Verified"],
  ["applied", "Applied"],
];
const SHOWN_BY_DEFAULT = 30;

// Job stage -> chip tone and sentence-case word. This is the contract of print/jobStageTone.js (owner I4); it is
// kept here until that file lands, and then this copy is replaced by the import.
const STAGE_CHIPS = {
  draft: ["gray", "Draft"],
  ready: ["blue", "Ready"],
  exported: ["blue", "Exported"],
  "partly printed": ["orange", "Partly printed"],
  "print submitted": ["amber", "Waiting for result"],
  "needs reprint": ["red", "Needs reprint"],
  printed: ["green", "Printed"],
  cut: ["green", "Cut"],
  verified: ["green", "Verified"],
  applied: ["green", "Applied"],
};
function jobStageTone(stage) {
  // Own keys only: a stage named like an Object.prototype member (constructor, toString) must not resolve.
  const known = Object.prototype.hasOwnProperty.call(STAGE_CHIPS, stage) ? STAGE_CHIPS[stage] : null;
  const [tone, label] = known || ["gray", String(stage || "Unknown")];
  return { tone, label };
}

const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const when = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString();
};

// Runs one change to the history. A refusal is shown inline where the change was asked for; a success is
// reported through `succeed`. null is returned when nothing was recorded.
function recorder(history, { succeed, fail }) {
  return async (makeDrafts, done) => {
    const r = await history.recordAll(makeDrafts);
    if (!r.ok) {
      fail(r.errors[0] || "Nothing was recorded.");
      return null;
    }
    succeed(done);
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
}) {
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  if (history.status === "loading") return <p className="imp-line imp-line--muted">Loading the job history…</p>;
  if (history.status === "error") return <InlineAlert>{history.error}</InlineAlert>;
  const { view } = history;
  const { totals } = view;
  const needle = query.trim().toLowerCase();
  const matching = needle
    ? view.jobs.filter(
        (job) =>
          job.jobId.toLowerCase().includes(needle) || jobStageTone(job.stage).label.toLowerCase().includes(needle)
      )
    : view.jobs;
  const shown = showAll ? matching : matching.slice(0, SHOWN_BY_DEFAULT);
  return (
    <div className="imp-stack">
      <p className="imp-line imp-line--strong">
        {count(totals.jobs, "job")} · {totals.goodLabels} labels confirmed printed · {totals.spoiledLabels} spoiled ·{" "}
        {totals.awaitingResult} unknown until confirmed
      </p>
      {history.skipped > 0 && (
        <InlineAlert tone="warn">
          {history.skipped} saved {history.skipped === 1 ? "entry" : "entries"} could not be read. They are kept, and
          not counted.
        </InlineAlert>
      )}
      {view.rejected.length > 0 && (
        <p className="imp-line imp-line--muted">
          {view.rejected.length === 1
            ? "One recorded entry does not fit the history as it stands, so it is not counted."
            : `${view.rejected.length} recorded entries do not fit the history as it stands, so they are not counted.`}{" "}
          Latest: {view.rejected[view.rejected.length - 1].problem}
        </p>
      )}
      {view.jobs.length === 0 && (
        <EmptyState icon={Printer} title="No job has been printed or exported yet.">
          Printed and exported jobs appear here, with their stage and counts.
        </EmptyState>
      )}
      {view.jobs.length > 1 && (
        <input
          className="ui-input imp-filter"
          type="text"
          aria-label="Filter jobs"
          placeholder="Filter by job ID or stage"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      {view.jobs.length > 0 && matching.length === 0 && (
        <p className="imp-line imp-line--muted">No job matches the filter.</p>
      )}
      {shown.map((job) => (
        <JobCard
          key={job.jobId}
          job={job}
          history={history}
          showToast={showToast}
          paperSize={paperSize}
          cutterOn={cutterOn}
          orientation={orientation}
          reprintBlocked={reprintBlocked}
          onStartReprint={onStartReprint}
        />
      ))}
      {!showAll && matching.length > shown.length && (
        <Button variant="secondary" onClick={() => setShowAll(true)}>
          Show all ({matching.length})
        </Button>
      )}
    </div>
  );
}

function JobCard({
  job,
  history,
  showToast,
  paperSize,
  cutterOn,
  orientation = "portrait",
  reprintBlocked,
  onStartReprint,
}) {
  const { view } = history;
  const historyEvents = history.events;
  const [form, setForm] = useState(null); // "reprint", "note" or null
  const [picked, setPicked] = useState([]);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [receiptUnit, setReceiptUnit] = useState("");
  const [problem, setProblem] = useState("");
  const reprintFormId = `job-${job.jobId}-reprint-form`.replace(/[^A-Za-z0-9_-]/g, "-");
  const record = recorder(history, {
    succeed: (message) => {
      setProblem("");
      if (message) showToast(message);
    },
    fail: setProblem,
  });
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
      setProblem(err.message || "Receipt export failed.");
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
  const stage = jobStageTone(job.stage);

  const reprintPicked = async () => {
    if (!paperMatches) {
      setProblem(mismatch);
      return;
    }
    const r = await record((v, events) => reprintRequest(v, events, job.jobId, picked, reason));
    if (!r) return;
    setForm(null);
    setPicked([]);
    setReason("");
    onStartReprint?.(r.result);
  };
  const reprintSpoiled = async () => {
    if (!paperMatches) {
      setProblem(mismatch);
      return;
    }
    const r = await record((v, events) => spoiledReprint(v, events, job.jobId));
    if (r) onStartReprint?.(r.result);
  };
  const addNote = async () => {
    const r = await record((v) => noteDrafts(v, job.jobId, note), "Note saved");
    if (!r) return;
    setNote("");
    setForm(null);
  };
  const toggle = (key) => setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));

  return (
    <article className="imp-job" aria-label={`Job ${job.jobId}`}>
      {problem && <InlineAlert onDismiss={() => setProblem("")}>{problem}</InlineAlert>}
      <div className="imp-job-head">
        <div className="imp-job-title">
          <p className="imp-job-id">{job.jobId}</p>
          <StatusChip tone={stage.tone}>{stage.label}</StatusChip>
        </div>
        <p className="imp-line imp-line--muted">
          {count(job.counts.labels, "label")} · {count(job.revisions.length, "revision")}
          {job.parentJobId ? ` · reprint of ${job.parentJobId}` : ""}
        </p>
        <p className="imp-line imp-line--muted">
          {job.counts.good} printed · {job.counts.cut} cut or later · {job.counts.verified} verified ·{" "}
          {job.counts.applied} applied
          {job.counts.spoiled ? ` · ${job.counts.spoiled} spoiled` : ""}
          {job.counts.pending ? ` · ${job.counts.pending} not printed` : ""}
          {job.counts.submitted ? ` · ${job.counts.submitted} unknown until confirmed` : ""}
        </p>
      </div>

      {receiptProblem && <InlineAlert>{receiptProblem}</InlineAlert>}
      {receiptChoices.length > 0 && !receiptProblem && (
        <div className="imp-receipt">
          <p className="imp-line imp-line--muted">Rental OS receipt · operator review required</p>
          <label className="imp-form-row">
            <span>Unit</span>
            <select
              aria-label="Receipt unit"
              className="ui-select"
              value={receiptUnit}
              onChange={(e) => setReceiptUnit(e.target.value)}
            >
              <option value="">All units in this job</option>
              {receiptChoices.map((u) => (
                <option key={u.unit_id} value={u.unit_id}>
                  {u.asset_tag}
                </option>
              ))}
            </select>
          </label>
          <div className="imp-job-actions">
            <Button variant="secondary" onClick={downloadReceipt} leftIcon={<Download size={14} />}>
              Export OS history receipt
            </Button>
          </div>
        </div>
      )}

      <div className="imp-job-actions">
        {STEPS.map(([step, text]) => {
          const n = labelsForStep(view, job.jobId, step).length;
          if (n === 0) return null;
          return (
            <Button
              key={step}
              variant="secondary"
              onClick={() => record((v) => stepDrafts(v, job.jobId, step), `${text}: ${count(n, "label")}`)}
            >
              {text} ({n})
            </Button>
          );
        })}
        {printed.length > 0 && (
          <Button
            variant="secondary"
            disabled={blocked}
            title={blocked ? blockReason : "Print printed labels again, with a reason"}
            aria-expanded={form === "reprint"}
            aria-controls={form === "reprint" ? reprintFormId : undefined}
            onClick={() => setForm(form === "reprint" ? null : "reprint")}
          >
            Reprint…
          </Button>
        )}
        {spoiled.length > 0 && (
          <Button
            variant="secondary"
            disabled={blocked}
            title={blocked ? blockReason : "Print the spoiled labels again. Their reasons stay in the history."}
            onClick={reprintSpoiled}
          >
            Print {spoiled.length} spoiled again
          </Button>
        )}
        <Menu
          label="More"
          ariaLabel={`More actions for job ${job.jobId}`}
          items={[
            {
              id: "note",
              label: "Add note",
              icon: StickyNote,
              onSelect: () => setForm(form === "note" ? null : "note"),
            },
          ]}
        />
      </div>
      {blocked && <p className="ui-help">{blockReason}</p>}

      {form === "reprint" && (
        <div className="imp-form" id={reprintFormId}>
          <p className="imp-heading">Labels to print again</p>
          <div className="imp-check-list">
            {printed.map((k) => (
              <label key={k} className="ui-check">
                <input type="checkbox" checked={picked.includes(k)} onChange={() => toggle(k)} />
                <span>{labelText(k)}</span>
              </label>
            ))}
          </div>
          <input
            className="ui-input"
            aria-label="Reason for the reprint"
            placeholder="Why, for example: smudged, torn, wrong text"
            maxLength={200}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          {!paperMatches && <InlineAlert tone="warn">{mismatch}</InlineAlert>}
          {!canConfirm && !blocked && <p className="ui-help">Tick the labels and give a reason to continue.</p>}
          <div className="imp-form-row">
            <Button variant="secondary" disabled={!canConfirm} onClick={reprintPicked}>
              Reprint {count(picked.length, "label")}
            </Button>
            <Button variant="ghost" onClick={() => setForm(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {form === "note" && (
        <div className="imp-form-row">
          <input
            className="ui-input"
            aria-label="Note for this job"
            placeholder="A note on this job"
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button variant="secondary" onClick={addNote}>
            Save note
          </Button>
        </div>
      )}
      {job.reprints.map((r) => (
        <p key={r.reprintJobId} className="imp-line imp-line--muted">
          Reprinted as {r.reprintJobId}: {count(r.labels.length, "label")}. Reason: {r.reason}
        </p>
      ))}
      {job.notes.slice(-3).map((n, i) => (
        <p key={`${n.at}-${i}`} className="imp-line imp-line--muted">
          {when(n.at)} · {n.text}
        </p>
      ))}
      {job.notes.length > 3 && (
        <p className="imp-line imp-line--muted">and {count(job.notes.length - 3, "older note")}</p>
      )}
    </article>
  );
}

/**
 * The prints sent to the printer that the operator has not decided yet. Every label starts ticked as printed;
 * the operator unticks any that did not come out. Nothing is counted until one of the two buttons records it.
 */
export function AwaitingPrints({ history, showToast }) {
  const [missed, setMissed] = useState(() => new Set());
  const [problem, setProblem] = useState("");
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
      setProblem(r.errors[0] || "Nothing was recorded.");
      return;
    }
    setProblem("");
    // Only the decided labels leave the list; the other group keeps its ticks.
    setMissed((prev) => new Set([...prev].filter((k) => !keys.includes(k))));
    showToast(
      outcome === "printed"
        ? `${count(keys.length, "label")} confirmed printed`
        : `${count(keys.length, "label")} cleared: not printed`
    );
  };
  return (
    <div role="status" className="ui-card imp-awaiting">
      {problem && <InlineAlert onDismiss={() => setProblem("")}>{problem}</InlineAlert>}
      <p className="imp-line imp-line--strong">
        {count(waiting.length, "label")} sent to the printer, unknown until confirmed. Did they come out?
      </p>
      <p className="ui-help">Untick any label that did not print. Nothing is counted until you confirm it.</p>
      <div className="prt-awaiting-list">
        {groups.map((g) => (
          <div key={`${g.jobId}|${g.revisionId}`} className="imp-check-list">
            <p className="imp-heading">Job {g.jobId}</p>
            {g.labels.map((k) => (
              <label key={k} className="ui-check">
                <input type="checkbox" checked={!missed.has(k)} onChange={() => toggle(k)} />
                <span>{labelText(k)}</span>
              </label>
            ))}
          </div>
        ))}
      </div>
      <div className="imp-job-actions">
        <Button variant="secondary" disabled={!printedKeys.length} onClick={() => decide("printed", printedKeys)}>
          Confirm printed ({printedKeys.length})
        </Button>
        <Button variant="secondary" disabled={!missedKeys.length} onClick={() => decide("print_failed", missedKeys)}>
          Did not print ({missedKeys.length})
        </Button>
      </div>
      {printedKeys.length === 0 && (
        <p className="ui-help">Every label is unticked. Tick the ones that printed to confirm them.</p>
      )}
    </div>
  );
}

/** The reprint in progress: its labels, its reason, and the way out of it. */
export function ReprintNotice({ reprint, onCancel }) {
  return (
    <div role="status" className="ui-card imp-notice">
      <p className="imp-line imp-line--strong">
        Reprint {reprint.reprintJobId}: {count(reprint.keys.length, "label")} from job {reprint.parentJobId}
      </p>
      <p className="imp-line">Reason: {reprint.reason}</p>
      <p className="ui-help">Each label keeps its SKU and copy number. The queue on the left is not changed.</p>
      {reprint.keys.map((k) => (
        <p key={k} className="imp-line">
          • {labelText(k)}
        </p>
      ))}
      <div className="imp-job-actions">
        <Button variant="secondary" onClick={onCancel}>
          Cancel reprint
        </Button>
      </div>
    </div>
  );
}

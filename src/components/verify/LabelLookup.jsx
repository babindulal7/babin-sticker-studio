// Find a printed label by its asset tag, record whether it scans, and check a run of printed labels against the job
// history. Mounted on the Print Queue page's Verify tab, beside the scan check of the current job. The page passes its
// own job history, so both read and write through one queue.
import React, { useId, useMemo, useState } from "react";
import { PackageSearch } from "lucide-react";
import { RowDensityControl, useRowDensity } from "../common/RowDensityControl.jsx";
import { Button, EmptyState, Field, InlineAlert, Skeleton, StatusChip } from "../common/index.js";
import { labelLifecycles, findByScan, scanRecordDrafts } from "../../utils/labelLifecycle.js";
import { buildAssetIndex } from "../../utils/assetIdentity.js";
import { normalizeScan } from "../../utils/scanSession.js";

// A scanned QR code can hold a link, which is longer than an asset tag.
const SCAN_MAX = 500;

// Tone for each label status. Status is shown as a chip: icon, word and tone.
const LABEL_TONE = {
  applied: "green",
  verified: "green",
  printed: "blue",
  cut: "blue",
  spoiled: "red",
  failed: "red",
};

const NOT_FOUND_TEXT = {
  clash: "More than one library item uses this asset tag. Resolve the duplicate in the Library first.",
  no_label: "This item is in the library, but no printed label uses this asset tag yet.",
  not_in_inventory: "No library item or printed label uses this asset tag.",
};

const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);

function ScanObservation({ label, history, readScan }) {
  const [observed, setObserved] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const successId = useId();
  const failId = useId();
  const read = readScan(observed);
  const locked = busy || history.status !== "ready";
  const save = async (ok) => {
    setBusy(true);
    setNotice(null);
    try {
      const result = await history.recordAll((view) =>
        scanRecordDrafts(view, { key: label.key, printedAt: label.printedAt, ok, observed: read, reason })
      );
      if (result.ok) {
        setNotice({ tone: "ok", text: "Scan observation saved locally." });
        setObserved("");
        setReason("");
      } else setNotice({ tone: "error", text: result.errors.join("; ") });
    } catch {
      setNotice({ tone: "error", text: "Scan observation could not be saved." });
    } finally {
      setBusy(false);
    }
  };
  if (!["printed", "cut", "verified", "applied"].includes(label.status)) return null;
  const wrongValue = !locked && read !== label.sku;
  const needReason = !locked && !reason.trim();
  return (
    <div className="prod-scan">
      <p className="prod-note">{label.recordedScanCount} saved scan observations for this sticker</p>
      {label.lastGoodScanAt && <p className="prod-note">Last successful scan: {label.lastGoodScanAt}</p>}
      <div className="prod-fields">
        <Field label="Observed scanner value">
          <input
            className="ui-input"
            value={observed}
            maxLength={SCAN_MAX}
            onChange={(e) => setObserved(e.target.value)}
            disabled={locked}
          />
        </Field>
        <Field label="Failed scan reason">
          <input
            className="ui-input"
            value={reason}
            maxLength={200}
            onChange={(e) => setReason(e.target.value)}
            disabled={locked}
          />
        </Field>
      </div>
      <div className="prod-row">
        <Button
          variant="secondary"
          disabled={locked || read !== label.sku}
          aria-describedby={successId}
          onClick={() => save(true)}
        >
          Record successful scan
        </Button>
        <Button
          variant="secondary"
          disabled={locked || !reason.trim()}
          aria-describedby={failId}
          onClick={() => save(false)}
        >
          Record failed scan
        </Button>
      </div>
      <p id={successId} className="prod-reason">
        {wrongValue ? `Scanner value must equal ${label.sku}.` : ""}
      </p>
      <p id={failId} className="prod-reason">
        {needReason ? "Enter a failed scan reason to record a failure." : ""}
      </p>
      {notice &&
        (notice.tone === "error" ? (
          <InlineAlert>{notice.text}</InlineAlert>
        ) : (
          <p className="prod-note" role="status">
            {notice.text}
          </p>
        ))}
    </div>
  );
}

function FoundLabels({ found, history, readScan, density, onDensity }) {
  return (
    <div className="prod-stack">
      <p className="prod-result" role="status">
        Lookup: {found.status.replaceAll("_", " ")}
      </p>
      {found.asset && <p className="prod-result">{found.asset.name}</p>}
      {found.labels.length === 0 && (
        <EmptyState icon={PackageSearch} title="Not found">
          {NOT_FOUND_TEXT[found.status] || NOT_FOUND_TEXT.not_in_inventory}
        </EmptyState>
      )}
      {found.labels.length > 1 && <RowDensityControl workspace="Label lookup" density={density} onChange={onDensity} />}
      {found.labels.map((label) => (
        <div key={label.key} className="prod-label-card">
          <div className="prod-row">
            <code className="prod-mono">{label.key}</code>
            <StatusChip tone={LABEL_TONE[label.status] || "gray"}>{cap(label.status || "planned")}</StatusChip>
          </div>
          <p className="prod-note">
            Verified: {label.steps.verified || "Not recorded"} · Applied: {label.steps.applied || "Not recorded"}
          </p>
          {label.discrepancies.length > 0 && (
            <InlineAlert tone="warn">
              <ul className="prod-list">
                {label.discrepancies.map((d, i) => (
                  <li key={i}>{d.message}</li>
                ))}
              </ul>
            </InlineAlert>
          )}
          {found.status !== "clash" && (
            <ScanObservation
              key={label.key + "-" + label.printedAt}
              label={label}
              history={history}
              readScan={readScan}
            />
          )}
        </div>
      ))}
    </div>
  );
}

function BatchScan({ lifecycle, index, readScan }) {
  const [code, setCode] = useState("");
  const [log, setLog] = useState([]);
  const matched = log.filter((entry) => entry.ok).length;
  const check = (e) => {
    e.preventDefault();
    const value = code.trim();
    if (!value) return;
    const res = findByScan(lifecycle.labels, readScan(value), index);
    const ok = res.labels.length > 0 && res.status !== "clash";
    setLog((prev) => [{ code: value, ok, status: res.status }, ...prev].slice(0, 100));
    setCode("");
  };
  return (
    <details className="dsg-disclosure" data-testid="batch-scan-verify">
      <summary>Batch scan-to-verify</summary>
      <div className="prod-stack">
        <p className="prod-note">
          Scan multiple printed stickers in sequence (press Enter after each scan) to check them against recorded print
          history.
        </p>
        <form className="prod-find" onSubmit={check}>
          <div className="prod-field-w">
            <Field label="Batch scan input">
              <input
                className="ui-input"
                value={code}
                maxLength={SCAN_MAX}
                placeholder="Scan next sticker..."
                onChange={(e) => setCode(e.target.value)}
              />
            </Field>
          </div>
          <Button type="submit" variant="secondary" disabled={!code.trim()}>
            Check
          </Button>
          {log.length > 0 && (
            <Button type="button" variant="secondary" onClick={() => setLog([])}>
              Clear
            </Button>
          )}
        </form>
        {log.length > 0 && (
          <div className="prod-stack">
            <p className="prod-result" role="status">
              {matched} matched · {log.length - matched} unmatched
            </p>
            {log.slice(0, 10).map((entry, idx) => (
              <div key={`${entry.code}-${idx}`} className="prod-row">
                <code className="prod-mono">{entry.code}</code>
                <StatusChip tone={entry.ok ? "green" : "amber"}>
                  {entry.ok ? "Matched" : entry.status.replaceAll("_", " ")}
                </StatusChip>
              </div>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}

/**
 * @param {Object} props
 * @param {object[]} [props.items] the library items, to name the asset and find duplicate tags
 * @param {object} props.history the page's useJobHistory() value
 * @param {object} [props.settings] for the approved address of scanned QR links
 */
export function LabelLookup({ items = [], history, settings = null }) {
  // The stored choice keeps its "production" key from when the lookup was on that page.
  const [density, setDensity] = useRowDensity("production");
  const [scan, setScan] = useState("");
  const [looked, setLooked] = useState("");
  const findReasonId = useId();
  const ready = history.status === "ready";
  const lifecycle = useMemo(() => (ready ? labelLifecycles(history.events) : null), [ready, history.events]);
  const index = useMemo(() => buildAssetIndex(items), [items]);
  // A QR code holds a link on the larger labels; it is read here as the scan check above reads it.
  const readScan = (value) => normalizeScan(value, { items, approvedBaseUrl: settings?.qrBaseUrl || undefined });
  const found = looked && lifecycle ? findByScan(lifecycle.labels, readScan(looked), index) : null;

  if (history.status === "error") return <InlineAlert>{history.error}</InlineAlert>;
  if (!ready) return <Skeleton height={44} />;
  return (
    <div className="prod-stack" data-testid="label-lookup" data-row-density={density}>
      <p className="prod-note">
        Find any label you have printed by its asset tag, and record whether it scans. Marking a label verified or
        applied stays in Job history.
      </p>
      <form
        className="prod-stack"
        onSubmit={(e) => {
          e.preventDefault();
          setLooked(scan.trim());
        }}
      >
        <div className="prod-find">
          <div className="prod-field-w">
            <Field label="Asset tag">
              <input className="ui-input" value={scan} maxLength={SCAN_MAX} onChange={(e) => setScan(e.target.value)} />
            </Field>
          </div>
          <Button type="submit" variant="secondary" disabled={!scan.trim()} aria-describedby={findReasonId}>
            Find label
          </Button>
        </div>
        <p id={findReasonId} className="prod-reason">
          {scan.trim() ? "" : "Type or scan an asset tag to look it up."}
        </p>
      </form>
      {found && (
        <FoundLabels found={found} history={history} readScan={readScan} density={density} onDensity={setDensity} />
      )}
      <BatchScan lifecycle={lifecycle} index={index} readScan={readScan} />
    </div>
  );
}

export default LabelLookup;

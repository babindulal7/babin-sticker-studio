import React, { useRef, useState } from "react";
import { TEMPLATES, suggestTemplate } from "../../config/tokens.js";
import { MAX_FILE_BYTES, previewOsFile, appendOsLabels } from "../../utils/osUnitImport.js";
import { Button } from "../common/Button.jsx";
import { InlineAlert } from "../common/InlineAlert.jsx";

export function OsUnitImport({ queue, setQueue, settings, onOpenPrintQueue }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const generation = useRef(0);
  const read = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const current = ++generation.current;
    setPreview(null);
    setError("");
    setResult("");
    setBusy(true);
    try {
      if (!file.name.toLowerCase().endsWith(".json") || file.size > MAX_FILE_BYTES)
        throw new Error("Choose a Rental OS JSON export up to 5 MB.");
      const next = previewOsFile(await file.text(), file.size);
      if (current === generation.current) setPreview(next);
    } catch (e) {
      if (current === generation.current) setError(e.message || "Could not read the export.");
    } finally {
      if (current === generation.current) setBusy(false);
    }
  };
  const confirm = () => {
    if (!preview || !preview.labels.length || busy) return;
    try {
      const next = appendOsLabels(queue, preview.labels, suggestTemplate, {
        theme: settings?.defaultTheme || "light",
        codeType: "qr",
      });
      setQueue(next.queue);
      setResult(next.added + " added; " + next.alreadyQueued + " already queued. Nothing has been printed.");
      setError("");
      setPreview(null);
    } catch (e) {
      setError(e.message || "Import failed.");
    }
  };
  return (
    <section className="ui-card imp-source" aria-labelledby="imp-os-title">
      <div className="imp-source-body">
        <h4 id="imp-os-title" className="imp-source-title">
          Rental OS physical-unit labels
        </h4>
        <p className="imp-source-lede">
          Import an authorized OS unit-label JSON export. Existing asset tags are preserved; product quantities are not
          converted into new identities. Confirm against the OS before applying labels.
        </p>
        <div className="imp-row">
          <label className="ui-btn ui-btn-secondary imp-file" data-busy={busy ? "true" : undefined}>
            Choose JSON file
            <input className="sr-only" type="file" accept=".json,application/json" disabled={busy} onChange={read} />
          </label>
        </div>
        {busy && (
          <p className="ui-help" role="status">
            Reading file…
          </p>
        )}
        {error && <InlineAlert>{error}</InlineAlert>}
        {preview && (
          <div className="imp-stack">
            <p className="imp-line">
              {preview.labels.length} unit labels · {preview.skipped} retired skipped
            </p>
            <p className="imp-line">
              {preview.templateId
                ? "Selected in Rental OS: " +
                  TEMPLATES[preview.templateId].name +
                  " · " +
                  TEMPLATES[preview.templateId].size
                : "Automatic template suggestions from Sticker Studio"}
              . Review print layout and media before printing.
            </p>
            <ul className="imp-list">
              {preview.labels.map((item) => (
                <li key={item.id}>
                  {item.sku} — {item.name}
                </li>
              ))}
            </ul>
            <div className="imp-row">
              <Button variant="secondary" disabled={!preview.labels.length} onClick={confirm}>
                Add to print queue
              </Button>
            </div>
          </div>
        )}
        {result && (
          <InlineAlert
            tone="ok"
            actions={
              <Button variant="secondary" onClick={onOpenPrintQueue}>
                Open print queue
              </Button>
            }
          >
            {result}
          </InlineAlert>
        )}
      </div>
    </section>
  );
}

import React, { useEffect, useRef, useState } from "react";
import { TEMPLATES, suggestTemplate } from "../../config/tokens.js";
import { MAX_FILE_BYTES, previewOsFile, appendOsLabels } from "../../utils/osUnitImport.js";
import { Button } from "../common/Button.jsx";
import { Icon, CONCEPT_ICONS } from "../common/Icon.jsx";
import { InlineAlert } from "../common/InlineAlert.jsx";

export function OsUnitImport({ queue, setQueue, settings, onOpenPrintQueue }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const generation = useRef(0);
  const resultRef = useRef(null);
  useEffect(() => {
    // Keep keyboard focus on the page after a confirm: the Add button unmounts with the preview.
    if (result) resultRef.current?.querySelector("button")?.focus();
  }, [result]);
  const read = async (event) => {
    if (busy) {
      // The input stays enabled while a file is read, so ignore selections until the read finishes.
      event.target.value = "";
      return;
    }
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const current = ++generation.current;
    setPreview(null);
    setError("");
    setResult("");
    setBusy(true);
    try {
      if (!file.name.toLowerCase().endsWith(".json"))
        throw new Error("This is not a JSON file. Choose the .json unit-label export from Rental OS.");
      if (file.size > MAX_FILE_BYTES)
        throw new Error(
          "This file is larger than the 5 MB limit. Export a smaller set of units from Rental OS, or choose a different file."
        );
      let next;
      try {
        next = previewOsFile(await file.text(), file.size);
      } catch (parseError) {
        throw new Error(
          "Could not read this export: " +
            (parseError.message || "unrecognised content").replace(/\.$/, "") +
            ". Export the unit labels from Rental OS again, or export fewer units and choose that file."
        );
      }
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
            <input className="sr-only" type="file" accept=".json,application/json" onChange={read} />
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
            <p className="imp-line" role="status">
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
            <p className="ui-help">Units already in the print queue are skipped, so they are not added twice.</p>
            <div className="imp-row">
              <Button
                variant="secondary"
                disabled={!preview.labels.length}
                onClick={confirm}
                leftIcon={<Icon as={CONCEPT_ICONS.queue} />}
              >
                Add to print queue
              </Button>
            </div>
          </div>
        )}
        {result && (
          <div ref={resultRef}>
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
          </div>
        )}
      </div>
    </section>
  );
}

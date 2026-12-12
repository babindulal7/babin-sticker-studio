import React, { useEffect, useRef, useState } from "react";
import { C, TEMPLATES, suggestTemplate } from "../../config/tokens.js";
import { MAX_FILE_BYTES, previewOsFile, appendOsLabels } from "../../utils/osUnitImport.js";
import { CONCEPT_ICONS, Icon } from "../common/Icon.jsx";

export function OsUnitImport({ queue, setQueue, settings, onOpenPrintQueue }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const generation = useRef(0);
  const openQueueRef = useRef(null);
  useEffect(() => {
    // Keep keyboard focus on the page after a confirm: the Add button unmounts with the preview.
    if (result) openQueueRef.current?.focus();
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
    <section
      style={{
        padding: 16,
        marginBottom: 20,
        border: "1px solid " + C.border,
        borderRadius: 8,
        background: C.card,
        color: C.white,
      }}
    >
      <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Rental OS physical-unit labels</h3>
      <p style={{ fontSize: 12, color: C.muted }}>
        Import an authorized OS unit-label JSON export. Existing asset tags are preserved; product quantities are not
        converted into new identities. Confirm against the OS before applying labels.
      </p>
      <label style={{ display: "block", margin: "12px 0" }}>
        Choose JSON file <input type="file" accept=".json,application/json" onChange={read} />
      </label>
      {busy && <p role="status">Reading file…</p>}
      {error && (
        <p role="alert" style={{ color: C.red }}>
          {error}
        </p>
      )}
      {preview && (
        <div>
          <p role="status">
            {preview.labels.length} unit labels · {preview.skipped} retired skipped
          </p>
          <p>
            {preview.templateId
              ? "Selected in Rental OS: " +
                TEMPLATES[preview.templateId].name +
                " · " +
                TEMPLATES[preview.templateId].size
              : "Automatic template suggestions from Sticker Studio"}
            . Review print layout and media before printing.
          </p>
          <ul style={{ maxHeight: 160, overflowY: "auto", paddingLeft: 20 }}>
            {preview.labels.map((item) => (
              <li key={item.id}>
                {item.sku} — {item.name}
              </li>
            ))}
          </ul>
          <p style={{ fontSize: 12, color: C.muted }}>
            Units already in the print queue are skipped, so they are not added twice.
          </p>
          <button
            type="button"
            disabled={!preview.labels.length}
            onClick={confirm}
            style={{
              minHeight: 44,
              padding: "8px 12px",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Icon as={CONCEPT_ICONS.queue} size="sm" aria-hidden="true" />
            Add to print queue
          </button>
        </div>
      )}
      {result && (
        <p role="status">
          {result}{" "}
          <button
            ref={openQueueRef}
            type="button"
            onClick={onOpenPrintQueue}
            style={{ minHeight: 44, padding: "8px 12px" }}
          >
            Open print queue
          </button>
        </p>
      )}
    </section>
  );
}

import React, { useRef, useState } from "react";
import { C, TEMPLATES, suggestTemplate } from "../../config/tokens.js";
import { MAX_FILE_BYTES, previewOsFile, appendOsLabels } from "../../utils/osUnitImport.js";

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
        Choose JSON file <input type="file" accept=".json,application/json" disabled={busy} onChange={read} />
      </label>
      {busy && <p role="status">Reading file…</p>}
      {error && (
        <p role="alert" style={{ color: C.white }}>
          {error}
        </p>
      )}
      {preview && (
        <div>
          <p>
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
          <button
            type="button"
            disabled={!preview.labels.length}
            onClick={confirm}
            style={{ minHeight: 44, padding: "8px 12px" }}
          >
            Add to print queue
          </button>
        </div>
      )}
      {result && (
        <p role="status">
          {result}{" "}
          <button type="button" onClick={onOpenPrintQueue}>
            Open print queue
          </button>
        </p>
      )}
    </section>
  );
}

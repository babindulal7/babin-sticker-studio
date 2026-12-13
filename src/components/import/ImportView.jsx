import React, { useState, useRef, useEffect } from "react";
import { ArrowRight } from "lucide-react";
import Papa from "papaparse";
import { C } from "../../config/tokens.js";
import { Icon, CONCEPT_ICONS } from "../common/Icon.jsx";
import { OsUnitImport } from "./OsUnitImport.jsx";
import { LabelCatalogPreview } from "./LabelCatalogPreview.jsx";
import { ImportLabelPreview } from "./ImportLabelPreview.jsx";
import { LegacyMigration } from "./LegacyMigration.jsx";
import {
  APP_FIELDS,
  COPIES_FIELD,
  MAX_IMPORT_COPIES,
  autoMapHeaders,
  analyzeImport,
  mergeImportedItems,
  rowsToImport,
} from "../../utils/importUtils.js";
import { copiesLabelTotal, copiesRowsToQueue, queueImportedCopies } from "../../utils/importCopies.js";
import { mappingProblems, parsePastedRows, sampleValues, workbookRows } from "../../utils/importRows.js";
import { PREVIEW_FILTERS, countPreviewFilters, visiblePreviewRows } from "../../utils/previewFilter.js";

function SectionTitle({ n, t, headingRef }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
      <span
        style={{
          background: C.red,
          color: "#fff",
          width: 26,
          height: 26,
          borderRadius: 5,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 11,
          fontWeight: 800,
          flexShrink: 0,
        }}
      >
        {n}
      </span>
      <h2
        ref={headingRef}
        tabIndex={-1}
        style={{ fontSize: 16, fontWeight: 800, letterSpacing: ".04em", color: C.white, outline: "none" }}
      >
        {t}
      </h2>
    </div>
  );
}

export function ImportView({
  queue,
  setQueue,
  onOpenPrintQueue,
  items,
  setItems,
  showToast,
  onDone,
  isMobile,
  isPhone,
  settings,
}) {
  const [step, setStep] = useState("upload"); // upload | map | preview | done
  const [rawData, setRawData] = useState(null);
  const [headers, setHeaders] = useState([]);
  const [mapping, setMapping] = useState({});
  const [analysis, setAnalysis] = useState(null);
  const [preview, setPreview] = useState([]);
  const [acknowledgedDuplicates, setAcknowledgedDuplicates] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [queueCopies, setQueueCopies] = useState(true);
  const [previewFilter, setPreviewFilter] = useState("all");
  const [previewSearch, setPreviewSearch] = useState("");
  // The row drawn as a label, by its index in the preview. Null when no label is open.
  const [labelIndex, setLabelIndex] = useState(null);
  const fileRef = useRef(null);
  // The copies column is optional and sets labels to print; it is not an item field.
  const mapFields = [...APP_FIELDS, COPIES_FIELD];
  const copiesMapped = Boolean(mapping.copies);
  const issues = mappingProblems(mapping, headers, mapFields);
  const copyRows = copiesMapped ? copiesRowsToQueue(preview) : [];
  const copyLabels = copiesLabelTotal(copyRows);
  // The rows the import adds. The preview lists the rows that the filter and the search pass; selection still covers every row.
  const importRows = rowsToImport(preview);
  const importable = new Set(importRows);
  const filterCounts = countPreviewFilters(preview, importable);
  const shownRows = visiblePreviewRows(preview, previewFilter, previewSearch, importable);
  const shownSelectable = shownRows.filter(({ row }) => row._changeType !== "invalid");
  const allShownSelected = shownSelectable.length > 0 && shownSelectable.every(({ row }) => row._selected);
  const setShownSelected = (selected) => {
    const shownIndexes = new Set(shownSelectable.map(({ index }) => index));
    setPreview((current) => current.map((r, j) => (shownIndexes.has(j) ? { ...r, _selected: selected } : r)));
  };
  // The label steps to the nearest rows the filter lists on each side of it, even when its own row is hidden.
  const labelRow = labelIndex === null ? null : preview[labelIndex] || null;
  const labelAt = shownRows.findIndex(({ index }) => index === labelIndex);
  const previousLabel =
    labelIndex === null ? undefined : [...shownRows].reverse().find(({ index }) => index < labelIndex);
  const nextLabel = labelIndex === null ? undefined : shownRows.find(({ index }) => index > labelIndex);
  const [reading, setReading] = useState(false);
  const headingRef = useRef(null);
  const prevStepRef = useRef(step);

  // Move focus to the new step's heading so keyboard and screen reader users land on each change.
  useEffect(() => {
    if (prevStepRef.current === step) return;
    prevStepRef.current = step;
    headingRef.current?.focus();
  }, [step]);

  const parseFile = (file) => {
    const ext = file.name.split(".").pop().toLowerCase();
    if (ext === "csv") {
      setReading(true);
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (r) => {
          setReading(false);
          if (!r.data || r.data.length === 0) {
            showToast("CSV file contains no data rows.", "error");
            return;
          }
          const hdrs = r.meta.fields || [];
          if (hdrs.length === 0) {
            showToast("CSV file contains no valid column headers.", "error");
            return;
          }
          setRawData(r.data);
          setHeaders(hdrs);
          setMapping(autoMapHeaders(hdrs));
          setStep("map");
        },
        error: (err) => {
          setReading(false);
          showToast("Failed to parse CSV file: " + err.message, "error");
        },
      });
    } else if (ext === "xlsx" || ext === "xls") {
      setReading(true);
      const reader = new FileReader();
      reader.onload = async (e) => {
        setReading(false);
        try {
          // Loaded when a workbook is opened, so the spreadsheet library is not part of the first download.
          const XLSX = await import("xlsx");
          const sheet = workbookRows(XLSX, e.target.result);
          if (sheet.error) {
            showToast(sheet.error, "error");
            return;
          }
          setRawData(sheet.rows);
          setHeaders(sheet.headers);
          setMapping(autoMapHeaders(sheet.headers));
          setStep("map");
        } catch (err) {
          showToast("Failed to parse Excel file: " + err.message, "error");
        }
      };
      reader.onerror = () => {
        setReading(false);
        showToast("Failed to read Excel file.", "error");
      };
      reader.readAsArrayBuffer(file);
    } else {
      showToast("Unsupported file type. Use CSV or Excel (.xlsx, .xls).", "error");
    }
  };

  // Pasted rows go through the same mapping step as a file.
  const usePasted = () => {
    const pasted = parsePastedRows(pasteText);
    if (pasted.error) {
      showToast(pasted.error, "error");
      return;
    }
    setRawData(pasted.rows);
    setHeaders(pasted.headers);
    setMapping(autoMapHeaders(pasted.headers));
    setStep("map");
  };

  const buildPreview = () => {
    const result = analyzeImport({
      rawData: rawData || [],
      mapping,
      existingItems: items,
      settings,
    });
    setAnalysis(result);
    setPreview(result.preparedRows);
    setPreviewFilter("all");
    setPreviewSearch("");
    // The acknowledgement covers the duplicates in one file, so a new file starts unacknowledged.
    setAcknowledgedDuplicates(false);
    setLabelIndex(null);
    setStep("preview");
  };

  const confirmImport = () => {
    const merged = mergeImportedItems({
      existingItems: items,
      preparedRows: preview,
    });
    // The copies join the print queue in the same step, so a batch the queue refuses imports nothing.
    let queued = null;
    if (copiesMapped && queueCopies && copyRows.length) {
      try {
        queued = queueImportedCopies(queue, preview, merged, settings);
      } catch (err) {
        showToast(`Nothing was imported. The copies cannot go to the print queue: ${err.message}`, "error");
        return;
      }
    }
    setItems(merged);
    if (queued) setQueue(queued.queue);
    const validCount = importRows.length;
    let queueNote = "";
    if (queued) {
      queueNote = queued.added
        ? ` Added ${queued.added} label(s) to the print queue.`
        : " The print queue already has these copies.";
    }
    showToast(`Successfully processed ${validCount} equipment item(s).${queueNote}`);
    setStep("done");
    if (onDone) onDone();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer?.files?.[0];
    if (f) parseFile(f);
  };

  const duplicatesPending = analysis?.summary?.duplicateInFileCount > 0 && !acknowledgedDuplicates;
  const confirmDisabled = importRows.length === 0 || duplicatesPending;

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: isPhone ? 12 : isMobile ? 16 : 32 }}>
      {step === "upload" && (
        <div className="studio-import-layout" data-testid="import-workspace">
          <aside className="studio-import-methods" data-testid="import-controls">
            <h2 className="studio-import-title">Import sources</h2>
            <p style={{ fontSize: 12, color: C.muted }}>Choose the workflow that matches your source data.</p>
            <OsUnitImport queue={queue} setQueue={setQueue} settings={settings} onOpenPrintQueue={onOpenPrintQueue} />
            <LabelCatalogPreview />
            <LegacyMigration
              items={items}
              queue={queue}
              setItems={setItems}
              setQueue={setQueue}
              settings={settings}
              showToast={showToast}
            />
          </aside>
          <div className="studio-import-content" data-testid="import-content">
            <SectionTitle n="1" t="Import Equipment Data" headingRef={headingRef} />
            <p style={{ color: C.muted, fontSize: 13, marginBottom: 24, lineHeight: 1.6 }}>
              Upload your Booqable inventory export, asset tracker CSV, or Excel spreadsheet. The studio protects
              existing items: unique IDs, print history, and custom notes are strictly preserved.
            </p>

            <p style={{ color: C.muted, fontSize: 12 }}>
              CSV and Excel import is for product inventory, not authoritative physical-unit tags. Use the JSON handoff
              in Import sources for individual Rental OS assets.
            </p>
            {/* Drop Zone */}
            <div
              role="button"
              tabIndex={0}
              aria-label="Drop CSV or Excel spreadsheet here, or press Enter to browse"
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  fileRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileRef.current?.click()}
              style={{
                border: `2px dashed ${dragging ? C.red : C.border}`,
                borderRadius: 12,
                padding: isPhone ? "24px 12px" : "32px 20px",
                textAlign: "center",
                cursor: "pointer",
                transition: "all .2s",
                background: dragging ? "rgba(215,25,32,.08)" : C.card,
              }}
            >
              <div style={{ marginBottom: 16, display: "flex", justifyContent: "center" }}>
                <Icon as={CONCEPT_ICONS.import} size="xl" color={dragging ? C.red : C.muted} />
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: dragging ? C.red : C.white, marginBottom: 8 }}>
                Drop CSV or Excel spreadsheet here
              </div>
              {reading ? (
                <div
                  role="status"
                  style={{ fontSize: 12, color: C.white, display: "inline-flex", alignItems: "center", gap: 8 }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 14,
                      height: 14,
                      border: `2px solid ${C.border}`,
                      borderTopColor: C.red,
                      borderRadius: "50%",
                      animation: "spin 0.8s linear infinite",
                      flexShrink: 0,
                    }}
                  />
                  <span>Reading file...</span>
                </div>
              ) : (
                <div style={{ fontSize: 12, color: C.muted }}>or click to browse your computer (.csv, .xlsx, .xls)</div>
              )}
              <input
                data-testid="inventory-file-input"
                ref={fileRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                style={{ display: "none" }}
                onChange={(e) => e.target.files?.[0] && parseFile(e.target.files[0])}
              />
            </div>

            <div style={{ marginTop: 20 }}>
              <label
                htmlFor="paste-rows"
                style={{ display: "block", fontSize: 13, fontWeight: 700, color: C.white, marginBottom: 6 }}
              >
                Or paste rows from a spreadsheet
              </label>
              <p style={{ fontSize: 12, color: C.muted, margin: "0 0 8px", lineHeight: 1.5 }}>
                Copy the header row and the data rows from Excel or Sheets, then paste them here. The first line must
                hold the column headers.
              </p>
              <textarea
                id="paste-rows"
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={6}
                spellCheck={false}
                placeholder={"Item Name\tSKU\tCategory"}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  background: "var(--surface2)",
                  color: C.white,
                  border: `1px solid ${C.border}`,
                  borderRadius: 6,
                  padding: 10,
                  fontSize: 12,
                  fontFamily: "monospace",
                }}
              />
              <button
                type="button"
                onClick={usePasted}
                disabled={!pasteText.trim()}
                style={{
                  marginTop: 10,
                  padding: "8px 16px",
                  background: pasteText.trim() ? C.red : "var(--control2)",
                  color: pasteText.trim() ? "#FFFFFF" : C.muted,
                  border: "none",
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: pasteText.trim() ? "pointer" : "not-allowed",
                }}
              >
                Use pasted rows
              </button>
            </div>

            {items.length > 0 && (
              <div
                style={{
                  marginTop: 24,
                  background: C.card,
                  border: `1px solid ${C.border}`,
                  borderRadius: 8,
                  padding: 16,
                  display: "flex",
                  alignItems: isMobile ? "flex-start" : "center",
                  justifyContent: "space-between",
                  gap: 10,
                  flexDirection: isMobile ? "column" : "row",
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: C.white }}>
                    {items.length} items currently in your library
                  </div>
                  <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>
                    Reimporting will safely merge by SKU without erasing print status or custom attributes.
                  </div>
                </div>
                <button
                  onClick={onDone}
                  style={{
                    background: "var(--control2)",
                    color: C.white,
                    border: "none",
                    borderRadius: 6,
                    padding: "8px 16px",
                    cursor: "pointer",
                    fontSize: 12,
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span>View Library</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {step === "map" && (
        <div style={{ maxWidth: 820, margin: "0 auto" }}>
          <SectionTitle n="2" t="Map Columns" headingRef={headingRef} />
          <p style={{ color: C.muted, fontSize: 12, marginBottom: 20 }}>
            Match your spreadsheet columns to sticker fields. Detected from {headers.length} spreadsheet columns.
          </p>
          {issues.length > 0 && (
            <div
              role="alert"
              style={{
                background: "var(--tint-red)",
                border: `1px solid ${C.red}`,
                borderRadius: 8,
                padding: "10px 14px",
                color: C.white,
                fontSize: 12,
                marginBottom: 16,
                display: "grid",
                gap: 4,
              }}
            >
              {issues.map((message) => (
                <div key={message}>{message}</div>
              ))}
            </div>
          )}
          <div
            style={{
              background: C.card,
              border: `1px solid ${C.border}`,
              borderRadius: 10,
              overflow: "auto",
              marginBottom: 24,
            }}
          >
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: isMobile ? 620 : 0 }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${C.border}` }}>
                  {["App Field", "Your Spreadsheet Column", "Status"].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "12px 16px",
                        textAlign: "left",
                        fontSize: 10,
                        fontWeight: 700,
                        letterSpacing: ".08em",
                        color: C.muted,
                        textTransform: "uppercase",
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {mapFields.map((f) => (
                  <tr key={f.key} style={{ borderBottom: `1px solid ${C.border}` }}>
                    <td style={{ padding: "10px 16px", fontSize: 13, color: C.white }}>
                      <span style={{ fontWeight: 600 }}>{f.label}</span>
                      {f.required && <span style={{ color: C.red, marginLeft: 4 }}>*</span>}
                      {f.key === "copies" && (
                        <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>
                          Whole numbers 1 to {MAX_IMPORT_COPIES}. A blank cell prints one label.
                        </div>
                      )}
                    </td>
                    <td style={{ padding: "10px 16px" }}>
                      <select
                        aria-label={`Spreadsheet column for ${f.label}`}
                        value={mapping[f.key] || ""}
                        onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value })}
                        style={{
                          background: "var(--surface2)",
                          border: `1px solid ${C.border}`,
                          color: mapping[f.key] ? C.white : C.muted,
                          borderRadius: 6,
                          padding: "6px 12px",
                          fontSize: 12,
                          outline: "none",
                          width: "100%",
                          maxWidth: 320,
                        }}
                      >
                        <option value="">-- Don't map --</option>
                        {headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                      {mapping[f.key] && (
                        <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
                          e.g. {sampleValues(rawData, mapping[f.key]).join(" · ") || "no values yet"}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: "10px 16px", fontSize: 11 }}>
                      {f.required ? (
                        mapping[f.key] ? (
                          <span
                            style={{
                              color: C.green,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3,
                            }}
                          >
                            <Icon as={CONCEPT_ICONS.success} size="xs" /> Mapped
                          </span>
                        ) : (
                          <span style={{ color: C.red, fontWeight: 700 }}>Required</span>
                        )
                      ) : f.key === "sku" && !mapping.sku ? (
                        <span style={{ color: C.muted }}>Optional: the app makes one for each item</span>
                      ) : (
                        <span style={{ color: C.muted }}>Optional</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <button
              onClick={() => setStep("upload")}
              style={{
                background: "none",
                border: `1px solid ${C.border}`,
                color: C.white,
                padding: "8px 16px",
                borderRadius: 6,
                cursor: "pointer",
                fontSize: 12,
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <Icon as={CONCEPT_ICONS.back} />
              <span>Back</span>
            </button>
            <button
              onClick={buildPreview}
              disabled={!mapping.name || issues.length > 0}
              style={{
                background: mapping.name && issues.length === 0 ? C.red : "var(--control2)",
                color: "#FFFFFF",
                border: "none",
                padding: "8px 24px",
                borderRadius: 6,
                cursor: mapping.name && issues.length === 0 ? "pointer" : "not-allowed",
                fontSize: 12,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <span>Analyze & Preview ({rawData?.length || 0} rows)</span>
              <Icon as={ArrowRight} />
            </button>
          </div>
        </div>
      )}

      {step === "preview" && (
        <div style={{ maxWidth: 1040, margin: "0 auto" }}>
          <SectionTitle n="3" t="Import Validation & Diff Preview" headingRef={headingRef} />

          {/* Pre-import summary dashboard */}
          {analysis && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(5, 1fr)",
                gap: 10,
                marginBottom: 18,
              }}
            >
              <div
                style={{
                  background: "var(--surface)",
                  border: `1px solid ${C.border}`,
                  padding: 12,
                  borderRadius: 8,
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    color: C.muted,
                    fontWeight: 700,
                    textTransform: "uppercase",
                  }}
                >
                  Total Rows
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: C.white, marginTop: 4 }}>
                  {analysis.summary.totalRows}
                </div>
              </div>

              <div
                style={{
                  background: "var(--tint-green)",
                  border: `1px solid color-mix(in srgb, ${C.green} 27%, transparent)`,
                  padding: 12,
                  borderRadius: 8,
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    color: C.green,
                    fontWeight: 700,
                    textTransform: "uppercase",
                  }}
                >
                  New Items
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: C.green, marginTop: 4 }}>
                  +{analysis.summary.newCount}
                </div>
              </div>

              <div
                style={{
                  background: "var(--tint-blue)",
                  border: `1px solid color-mix(in srgb, ${C.blue} 27%, transparent)`,
                  padding: 12,
                  borderRadius: 8,
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    color: C.blue,
                    fontWeight: 700,
                    textTransform: "uppercase",
                  }}
                >
                  Updates
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: C.blue, marginTop: 4 }}>
                  {analysis.summary.updateCount}
                </div>
              </div>

              <div
                style={{
                  background: "var(--surface2)",
                  border: `1px solid ${C.border}`,
                  padding: 12,
                  borderRadius: 8,
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    color: C.muted,
                    fontWeight: 700,
                    textTransform: "uppercase",
                  }}
                >
                  Unchanged
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: C.muted, marginTop: 4 }}>
                  {analysis.summary.unchangedCount}
                </div>
              </div>

              <div
                style={{
                  background: analysis.summary.invalidCount > 0 ? "var(--tint-red)" : "var(--surface)",
                  border: `1px solid ${analysis.summary.invalidCount > 0 ? C.red : C.border}`,
                  padding: 12,
                  borderRadius: 8,
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    color: analysis.summary.invalidCount > 0 ? C.red : C.muted,
                    fontWeight: 700,
                    textTransform: "uppercase",
                  }}
                >
                  Invalid / Skipped
                </div>
                <div
                  style={{
                    fontSize: 20,
                    fontWeight: 800,
                    color: analysis.summary.invalidCount > 0 ? C.red : C.muted,
                    marginTop: 4,
                  }}
                >
                  {analysis.summary.invalidCount}
                </div>
              </div>
            </div>
          )}

          {/* Duplicate Warnings inside file */}
          {analysis?.summary?.possibleMatchCount > 0 && (
            <div
              style={{
                marginBottom: 16,
                padding: "12px 16px",
                background: "var(--tint-amber)",
                border: "1px solid var(--orange)",
                borderRadius: 8,
                fontSize: 12,
                color: "var(--yellow)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                <Icon as={CONCEPT_ICONS.warning} size="md" />
                <span>
                  {analysis.summary.possibleMatchCount} row
                  {analysis.summary.possibleMatchCount === 1 ? " has" : "s have"} no SKU and the same name as an item
                  already in the library
                </span>
              </div>
              <div style={{ marginTop: 4, color: C.muted }}>
                They are left unticked so nothing is added twice. Tick a row only if it is a different unit; it gets its
                own new SKU and the library item is not changed.
              </div>
            </div>
          )}
          {analysis?.summary?.duplicateInFileCount > 0 && (
            <div
              style={{
                marginBottom: 16,
                padding: "12px 16px",
                background: "var(--tint-amber)",
                border: "1px solid var(--orange)",
                borderRadius: 8,
                fontSize: 12,
                color: "var(--yellow)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                <Icon as={CONCEPT_ICONS.warning} size="md" />
                <span>Duplicate SKUs Detected ({analysis.summary.duplicateInFileCount} duplicate rows)</span>
              </div>
              <div style={{ marginTop: 6, color: C.white, lineHeight: 1.5, fontSize: 11 }}>
                Multiple rows share the same SKU. To prevent accidental overwrites, only the first occurrence will be
                imported; subsequent duplicate rows are unselected by default.
              </div>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  marginTop: 10,
                  cursor: "pointer",
                  color: "var(--yellow)",
                  fontWeight: 600,
                  fontSize: 12,
                }}
              >
                <input
                  type="checkbox"
                  checked={acknowledgedDuplicates}
                  onChange={(e) => setAcknowledgedDuplicates(e.target.checked)}
                />
                <span>I acknowledge duplicate SKUs exist and confirm the current row selections.</span>
              </label>
            </div>
          )}

          {labelRow && (
            <ImportLabelPreview
              key={labelIndex}
              row={labelRow}
              settings={settings}
              position={labelAt === -1 ? "Not in the rows listed" : `${labelAt + 1} of ${shownRows.length}`}
              onPrevious={previousLabel ? () => setLabelIndex(previousLabel.index) : null}
              onNext={nextLabel ? () => setLabelIndex(nextLabel.index) : null}
              onClose={() => setLabelIndex(null)}
            />
          )}

          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 10 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: C.muted }}>
              Show
              <select
                aria-label="Show rows"
                value={previewFilter}
                onChange={(e) => setPreviewFilter(e.target.value)}
                style={{ fontSize: 12, padding: "6px 8px", minHeight: 36 }}
              >
                {PREVIEW_FILTERS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label} ({filterCounts[f.id]})
                  </option>
                ))}
              </select>
            </label>
            <input
              type="search"
              aria-label="Search SKU or item name"
              placeholder="Search SKU or name"
              value={previewSearch}
              onChange={(e) => setPreviewSearch(e.target.value)}
              style={{ fontSize: 12, padding: "6px 8px", minHeight: 36, minWidth: 220 }}
            />
            <span role="status" style={{ fontSize: 11, color: C.muted }}>
              Showing {shownRows.length} of {preview.length} rows
            </span>
          </div>

          {isMobile && (
            <div style={{ fontSize: 11, color: C.muted, marginBottom: 6 }}>Scroll sideways to see all columns.</div>
          )}
          <div
            style={{
              background: C.card,
              border: `1px solid ${C.border}`,
              borderRadius: 10,
              overflow: "auto",
              maxHeight: 460,
              marginBottom: 20,
            }}
          >
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: isMobile ? 640 : 0 }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${C.border}` }}>
                  <th style={{ padding: "10px 14px", width: 40, textAlign: "center" }}>
                    <input
                      type="checkbox"
                      aria-label="Select all shown rows"
                      disabled={shownSelectable.length === 0}
                      checked={allShownSelected}
                      onChange={(e) => setShownSelected(e.target.checked)}
                    />
                  </th>
                  {[
                    "Action",
                    "SKU",
                    "Item Name",
                    "Category",
                    ...(copiesMapped ? ["Copies"] : []),
                    "Print Status",
                    "Changes / Note",
                    "Label",
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "10px 14px",
                        textAlign: "left",
                        fontSize: 10,
                        fontWeight: 700,
                        color: C.muted,
                        textTransform: "uppercase",
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shownRows.map(({ row: r, index: i }) => {
                  const isNew = r._changeType === "new";
                  const isUpdate = r._changeType === "update";
                  const isUnchanged = r._changeType === "unchanged";
                  const isInvalid = r._changeType === "invalid";

                  return (
                    <tr
                      key={i}
                      style={{
                        borderBottom: `1px solid ${C.border}`,
                        background: !r._selected ? "var(--wash)" : "transparent",
                        opacity: isInvalid ? 0.6 : 1,
                      }}
                    >
                      <td style={{ padding: "8px 14px", textAlign: "center" }}>
                        <input
                          type="checkbox"
                          aria-label={`Select row ${r.sku}`}
                          disabled={isInvalid}
                          checked={r._selected}
                          onChange={(e) => {
                            const selected = e.target.checked;
                            setPreview((current) =>
                              current.map((item, j) => (j === i ? { ...item, _selected: selected } : item))
                            );
                          }}
                        />
                      </td>

                      {/* Action Badge */}
                      <td style={{ padding: "8px 14px" }}>
                        {isNew && (
                          <span
                            style={{
                              padding: "2px 6px",
                              borderRadius: 4,
                              background: "var(--tint-green)",
                              color: C.green,
                              fontSize: 10,
                              fontWeight: 700,
                            }}
                          >
                            NEW
                          </span>
                        )}
                        {isUpdate && (
                          <span
                            style={{
                              padding: "2px 6px",
                              borderRadius: 4,
                              background: "var(--tint-blue)",
                              color: C.blue,
                              fontSize: 10,
                              fontWeight: 700,
                            }}
                          >
                            UPDATE
                          </span>
                        )}
                        {isUnchanged && (
                          <span
                            style={{
                              padding: "2px 6px",
                              borderRadius: 4,
                              background: "var(--control)",
                              color: C.muted,
                              fontSize: 10,
                            }}
                          >
                            UNCHANGED
                          </span>
                        )}
                        {isInvalid && (
                          <span
                            style={{
                              padding: "2px 6px",
                              borderRadius: 4,
                              background: "var(--tint-red)",
                              color: C.red,
                              fontSize: 10,
                              fontWeight: 700,
                            }}
                          >
                            INVALID
                          </span>
                        )}
                      </td>

                      {/* SKU */}
                      <td
                        style={{
                          padding: "8px 14px",
                          fontSize: 12,
                          fontFamily: "'BR Inter', sans-serif",
                          color: C.yellow,
                        }}
                      >
                        {r.sku}
                        {r.skuGenerated && (
                          <span
                            title="This row had no SKU, so the app made one"
                            style={{ color: C.muted, marginLeft: 6, fontSize: 10, fontWeight: 600 }}
                          >
                            new SKU
                          </span>
                        )}
                        {r._possibleMatchSkus?.length > 0 && (
                          <span
                            title={`Same name as ${r._possibleMatchSkus.join(", ")} in the library. Tick the row to add it as another item.`}
                            style={{ color: "var(--orange)", marginLeft: 6, fontSize: 10, fontWeight: 600 }}
                          >
                            already in library? ({r._possibleMatchSkus.join(", ")})
                          </span>
                        )}
                        {r._isDuplicateInFile && (
                          <span title="Duplicate SKU in file" style={{ color: "var(--orange)", marginLeft: 4 }}>
                            ⚠️
                          </span>
                        )}
                      </td>

                      {/* Name */}
                      <td
                        style={{
                          padding: "8px 14px",
                          fontSize: 12,
                          fontWeight: 600,
                          color: C.white,
                        }}
                      >
                        {r.name}
                      </td>

                      {/* Category */}
                      <td style={{ padding: "8px 14px", fontSize: 11, color: C.muted }}>{r.category}</td>

                      {/* Copies to print from the spreadsheet; a bad value shows as typed */}
                      {copiesMapped && (
                        <td style={{ padding: "8px 14px", fontSize: 12, color: isInvalid ? C.red : C.white }}>
                          {isInvalid ? String(r.raw?.[mapping.copies] ?? "") : r._copies}
                        </td>
                      )}

                      {/* Print Status Preservation */}
                      <td style={{ padding: "8px 14px", fontSize: 11 }}>
                        {r.isPrinted ? (
                          <span
                            style={{
                              color: C.green,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3,
                            }}
                          >
                            <Icon as={CONCEPT_ICONS.printed} size="xs" /> Printed
                          </span>
                        ) : (
                          <span
                            style={{
                              color: C.muted,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3,
                            }}
                          >
                            <Icon as={CONCEPT_ICONS.notPrinted} size="xs" /> Unprinted
                          </span>
                        )}
                      </td>

                      {/* Diff / Notes */}
                      <td style={{ padding: "8px 14px", fontSize: 11, color: C.muted, maxWidth: 220 }}>
                        {isInvalid ? (
                          <span style={{ color: C.red }}>{r._error}</span>
                        ) : r._isSubsequentDuplicate ? (
                          <span style={{ color: "var(--orange)" }}>Duplicate in file (unselected)</span>
                        ) : isUpdate && r._fieldChanges ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                            {Object.entries(r._fieldChanges).map(([k, v]) => (
                              <span key={k} style={{ color: C.blue, fontSize: 10 }}>
                                {k}: {v.from || '""'} → {v.to}
                              </span>
                            ))}
                          </div>
                        ) : isNew ? (
                          <span style={{ color: C.green }}>Will add to library</span>
                        ) : (
                          <span>Identity & data identical</span>
                        )}
                      </td>

                      {/* Draws the row as the label it would print */}
                      <td style={{ padding: "8px 14px" }}>
                        <button
                          type="button"
                          aria-label={`Show label for ${r.sku || `row ${i + 1}`}`}
                          onClick={() => setLabelIndex(i)}
                          style={{
                            minHeight: 32,
                            padding: "4px 10px",
                            fontSize: 11,
                            background: "none",
                            border: `1px solid ${C.border}`,
                            color: C.white,
                            borderRadius: 6,
                            cursor: "pointer",
                          }}
                        >
                          Show label
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {shownRows.length === 0 && (
                  <tr>
                    <td
                      colSpan={copiesMapped ? 9 : 8}
                      style={{ padding: "16px 14px", textAlign: "center", fontSize: 12, color: C.muted }}
                    >
                      No rows match this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {copiesMapped && (
            <label
              data-testid="copies-queue-option"
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                marginBottom: 16,
                fontSize: 12,
                color: C.white,
                lineHeight: 1.5,
              }}
            >
              <input
                type="checkbox"
                checked={queueCopies && copyRows.length > 0}
                disabled={copyRows.length === 0}
                onChange={(e) => setQueueCopies(e.target.checked)}
                style={{ marginTop: 3 }}
              />
              <span>
                Also add the copies to the print queue: {copyLabels} label(s) for {copyRows.length} item(s). Each prints
                at its saved size, or its suggested size when none is saved.
              </span>
            </label>
          )}

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              flexDirection: isPhone ? "column-reverse" : "row",
            }}
          >
            <button
              onClick={() => setStep("map")}
              style={{
                background: "none",
                border: `1px solid ${C.border}`,
                color: C.white,
                padding: "8px 16px",
                borderRadius: 6,
                cursor: "pointer",
                fontSize: 12,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                width: isPhone ? "100%" : undefined,
              }}
            >
              <Icon as={CONCEPT_ICONS.back} />
              <span>Back to Mapping</span>
            </button>
            {duplicatesPending && (
              <span id="import-confirm-hint" style={{ fontSize: 11, color: C.muted }}>
                Acknowledge duplicate SKUs above to continue.
              </span>
            )}
            <button
              onClick={confirmImport}
              disabled={confirmDisabled}
              aria-describedby={duplicatesPending ? "import-confirm-hint" : undefined}
              style={{
                background: confirmDisabled ? "var(--control2)" : C.red,
                color: C.white,
                border: "none",
                padding: "8px 24px",
                borderRadius: 6,
                cursor: confirmDisabled ? "not-allowed" : "pointer",
                fontSize: 12,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                gap: 12,
                flexDirection: isPhone ? "column-reverse" : "row",
                width: isPhone ? "100%" : undefined,
              }}
            >
              <Icon as={CONCEPT_ICONS.success} />
              <span>Confirm Safe Merge ({importRows.length} items)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default ImportView;

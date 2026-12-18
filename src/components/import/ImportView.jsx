import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Equal,
  Plus,
  RefreshCw,
  UploadCloud,
  XCircle,
} from "lucide-react";
import Papa from "papaparse";
import { Button } from "../common/Button.jsx";
import { Field } from "../common/Field.jsx";
import { InlineAlert } from "../common/InlineAlert.jsx";
import { StatusChip } from "../common/StatusChip.jsx";
import { OsUnitImport } from "./OsUnitImport.jsx";
import { LabelCatalogPreview } from "./LabelCatalogPreview.jsx";
import { ImportLabelPreview } from "./ImportLabelPreview.jsx";
import { AdjustableImportTable } from "./AdjustableImportTable.jsx";
import { LegacyMigration } from "./LegacyMigration.jsx";
import {
  APP_FIELDS,
  COPIES_FIELD,
  MAX_IMPORT_COPIES,
  autoMapHeaders,
  analyzeImport,
  mergeImportedItems,
  rowsToImport,
  applyQrLinkMode,
  refusedQrLinks,
} from "../../utils/importUtils.js";
import { copiesLabelTotal, copiesRowsToQueue, queueImportedCopies } from "../../utils/importCopies.js";
import { mappingProblems, parsePastedRows, sampleValues, workbookRows } from "../../utils/importRows.js";
import { PREVIEW_FILTERS, countPreviewFilters, visiblePreviewRows } from "../../utils/previewFilter.js";
import { downloadTextFile } from "../../utils/cutterUtils.js";
import { DEFAULT_QR_BASE_URL, ensureBulkQrIdentities, validateCustomQrUrl } from "../../utils/qrIdentity.js";
import { Select } from "../common/Input.jsx";

const IMPORT_QR_LINK_MODES = [
  { value: "dual-purpose", label: "Assign permanent dual-purpose QR links (/e/<token>)" },
  { value: "keep-mapped", label: "Use mapped QR URL / Link column only" },
  { value: "sku-only", label: "No QR links — SKU only (Legacy)" },
];

const STEPS = [
  ["upload", "Upload"],
  ["map", "Map columns"],
  ["preview", "Preview changes"],
];

// Only the column names the importer needs; the header row alone is the template.
const TEMPLATE_HEADERS = ["Item Name", "SKU", "Category"];

const CHANGE_CHIPS = {
  new: { tone: "green", icon: Plus, label: "New" },
  update: { tone: "blue", icon: RefreshCw, label: "Update" },
  unchanged: { tone: "gray", icon: Equal, label: "Unchanged" },
  invalid: { tone: "red", icon: XCircle, label: "Invalid" },
};

// Defined at module level so its identity is stable across renders (a component declared inside ImportView
// would remount on every keystroke and drop focus).
function ImportSteps({ step }) {
  const current = step === "done" ? STEPS.length : STEPS.findIndex(([id]) => id === step);
  return (
    <ol className="ui-steps" aria-label="Import progress">
      {STEPS.map(([id, text], i) => {
        const done = i < current;
        return (
          <li key={id} data-done={done ? "true" : undefined} aria-current={i === current ? "step" : undefined}>
            <span className="ui-step-n" aria-hidden="true">
              {done ? <Check size={14} strokeWidth={3} aria-hidden="true" focusable="false" /> : i + 1}
            </span>
            <span>{text}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Tile({ label, value, tone }) {
  return (
    <div className="imp-tile" data-tone={tone}>
      <div className="imp-tile-label">{label}</div>
      <div className="imp-tile-value">{value}</div>
    </div>
  );
}

// The first values of the mapped column, as they appear in the file.
function sampleCell(rawData, column) {
  if (!column) return "—";
  return "e.g. " + (sampleValues(rawData, column).join(" · ") || "no values yet");
}

function MappingStatus({ field, mapped, auto }) {
  if (mapped) {
    return auto ? <StatusChip tone="blue">Auto-matched</StatusChip> : <StatusChip tone="green">Mapped</StatusChip>;
  }
  if (field.required) return <StatusChip tone="red">Required</StatusChip>;
  // A blank SKU column is fine: the app makes a SKU for each row that has none.
  if (field.key === "sku") return <StatusChip tone="gray">Optional: the app makes one for each item</StatusChip>;
  return <StatusChip tone="gray">Optional</StatusChip>;
}

function MappingSelect({ field, value, headers, onPick }) {
  return (
    <select
      className="ui-select"
      aria-label={`Spreadsheet column for ${field.label}`}
      value={value || ""}
      onChange={(e) => onPick(field.key, e.target.value)}
    >
      <option value="">-- Don't map --</option>
      {headers.map((h) => (
        <option key={h} value={h}>
          {h}
        </option>
      ))}
    </select>
  );
}

// The copies field is optional and sets labels to print; its help line says what a blank cell does.
function FieldName({ field }) {
  return (
    <>
      <div className="imp-sku">{field.label}</div>
      {field.key === COPIES_FIELD.key && (
        <div className="ui-help">Whole numbers 1 to {MAX_IMPORT_COPIES}. A blank cell prints one label.</div>
      )}
    </>
  );
}

function ChangeChip({ type }) {
  const chip = CHANGE_CHIPS[type] || CHANGE_CHIPS.unchanged;
  return (
    <StatusChip tone={chip.tone} icon={chip.icon}>
      {chip.label}
    </StatusChip>
  );
}

function ChangeNote({ row }) {
  if (row._changeType === "invalid") {
    return (
      <span className="imp-note imp-note--error">
        <AlertTriangle size={14} aria-hidden="true" focusable="false" />
        {row._error}
      </span>
    );
  }
  if (row._isSubsequentDuplicate) {
    return (
      <span className="imp-note imp-note--warn">
        <AlertTriangle size={14} aria-hidden="true" focusable="false" />
        Duplicate in file (unselected)
      </span>
    );
  }
  if (row._changeType === "update" && row._fieldChanges) {
    return (
      <div className="imp-diff">
        {Object.entries(row._fieldChanges).map(([k, v]) => (
          <span key={k} className="imp-diff-item">
            {k}: {v.from || '""'} → {v.to}
          </span>
        ))}
      </div>
    );
  }
  if (row._changeType === "new") return <span className="imp-note imp-note--ok">Will add to library</span>;
  return <span>Identity & data identical</span>;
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
  retiredTokens = [],
  designFor = undefined,
}) {
  const [step, setStep] = useState("upload"); // upload | map | preview | done
  const [rawData, setRawData] = useState(null);
  const [headers, setHeaders] = useState([]);
  const [mapping, setMapping] = useState({});
  const [autoMapping, setAutoMapping] = useState({});
  const [analysis, setAnalysis] = useState(null);
  const [preview, setPreview] = useState([]);
  const [acknowledgedDuplicates, setAcknowledgedDuplicates] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [readingName, setReadingName] = useState("");
  const [fileError, setFileError] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [pasteError, setPasteError] = useState("");
  const [confirmError, setConfirmError] = useState("");
  const [queueCopies, setQueueCopies] = useState(true);
  const [qrLinkMode, setQrLinkMode] = useState("dual-purpose");
  const PREVIEW_PAGE_SIZE = 200;
  const [previewFilter, setPreviewFilter] = useState("all");
  const [previewSearch, setPreviewSearch] = useState("");
  const [previewLimit, setPreviewLimit] = useState(PREVIEW_PAGE_SIZE);
  // The row drawn as a label, by its index in the preview. Null when no label is open.
  const [labelIndex, setLabelIndex] = useState(null);
  const fileRef = useRef(null);
  const headingRef = useRef(null);
  const skipFocusOnMount = useRef(true);

  // Moving between steps moves focus to the new step's heading, so keyboard and screen reader users land on it.
  useEffect(() => {
    if (skipFocusOnMount.current) {
      skipFocusOnMount.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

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
  const renderedRows = shownRows.slice(0, previewLimit);
  const remainingPreviewRows = Math.max(0, shownRows.length - renderedRows.length);
  const shownSelectable = shownRows.filter(({ row }) => row._changeType !== "invalid");
  const allShownSelected = shownSelectable.length > 0 && shownSelectable.every(({ row }) => row._selected);
  const setShownSelected = (selected) => {
    const shownIndexes = new Set(shownSelectable.map(({ index }) => index));
    setPreview((current) => current.map((r, j) => (shownIndexes.has(j) ? { ...r, _selected: selected } : r)));
  };
  const setRowSelected = (index, selected) =>
    setPreview((current) => current.map((r, j) => (j === index ? { ...r, _selected: selected } : r)));
  // The label steps to the nearest rows the filter lists on each side of it, even when its own row is hidden.
  const labelRow = labelIndex === null ? null : preview[labelIndex] || null;
  const labelAt = shownRows.findIndex(({ index }) => index === labelIndex);
  const previousLabel =
    labelIndex === null ? undefined : [...shownRows].reverse().find(({ index }) => index < labelIndex);
  const nextLabel = labelIndex === null ? undefined : shownRows.find(({ index }) => index > labelIndex);

  // The map step's gate: Item Name is needed before the preview can be built, and a column problem blocks it too.
  // A SKU is not needed: a row with none gets one made by the app.
  const mapBlock = mapping.name ? "" : "Match Item Name to continue.";
  const mapGate = Boolean(mapBlock) || issues.length > 0;

  const possibleMatchCount = analysis?.summary?.possibleMatchCount ?? 0;
  const duplicateCount = analysis?.summary?.duplicateInFileCount ?? 0;
  const duplicatesPending = duplicateCount > 0 && !acknowledgedDuplicates;
  // Links the import will not use, named in the preview so a bad link is never dropped without a word.
  const refusedLinks = useMemo(
    () => refusedQrLinks(preview, { mode: qrLinkMode, validate: validateCustomQrUrl }),
    [preview, qrLinkMode]
  );
  const confirmDisabled = importRows.length === 0 || duplicatesPending;
  const confirmReason =
    importRows.length === 0
      ? "Select at least one valid row."
      : duplicatesPending
        ? "Acknowledge duplicate SKUs above to continue."
        : "";

  // Opens the map step with the columns that a file or the pasted rows carry.
  const openMapping = (data, hdrs) => {
    const auto = autoMapHeaders(hdrs);
    setReadingName("");
    setRawData(data);
    setHeaders(hdrs);
    setMapping(auto);
    setAutoMapping(auto);
    setStep("map");
  };

  const parseFile = (file) => {
    const ext = file.name.split(".").pop().toLowerCase();
    setFileError("");
    const fail = (message) => {
      setReadingName("");
      setFileError(message);
    };
    if (ext === "csv") {
      setReadingName(file.name);
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (r) => {
          if (!r.data || r.data.length === 0) return fail("CSV file contains no data rows.");
          const hdrs = r.meta.fields || [];
          if (hdrs.length === 0) return fail("CSV file contains no valid column headers.");
          return openMapping(r.data, hdrs);
        },
        error: (err) => fail("Failed to parse CSV file: " + err.message),
      });
    } else if (ext === "xlsx" || ext === "xls") {
      setReadingName(file.name);
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          // Loaded when a workbook is opened, so the spreadsheet library is not part of the first download.
          const XLSX = await import("xlsx");
          const sheet = workbookRows(XLSX, e.target.result);
          if (sheet.error) return fail(sheet.error);
          return openMapping(sheet.rows, sheet.headers);
        } catch (err) {
          return fail("Failed to parse Excel file: " + err.message);
        }
      };
      reader.onerror = () => fail("Failed to read Excel file.");
      reader.readAsArrayBuffer(file);
    } else {
      fail("Unsupported file type. Use CSV or Excel (.xlsx, .xls).");
    }
  };

  // Pasted rows go through the same mapping step as a file.
  const usePasted = () => {
    const pasted = parsePastedRows(pasteText);
    if (pasted.error) {
      setPasteError(pasted.error);
      return;
    }
    setPasteError("");
    openMapping(pasted.rows, pasted.headers);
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
    setPreviewLimit(PREVIEW_PAGE_SIZE);
    // The acknowledgement covers the duplicates in one file, so a new file starts unacknowledged.
    setAcknowledgedDuplicates(false);
    setLabelIndex(null);
    setConfirmError("");
    setStep("preview");
  };

  const confirmImport = () => {
    const effectiveRetiredTokens = retiredTokens.length ? retiredTokens : settings?.retiredQrTokens || [];
    // Existing saved qr_url values stay preserved in every link mode; only a new row can be left without a link.
    const preparedWithLinks = applyQrLinkMode(preview, { mode: qrLinkMode, validate: validateCustomQrUrl });
    const mergedBase = mergeImportedItems({
      existingItems: items,
      preparedRows: preparedWithLinks,
    });
    let merged = mergedBase;
    if (qrLinkMode === "dual-purpose") {
      try {
        merged = ensureBulkQrIdentities(mergedBase, effectiveRetiredTokens).items;
      } catch (err) {
        setConfirmError(`Nothing was imported. ${err?.message || "Could not assign QR links."}`);
        return;
      }
    }
    // The copies join the print queue in the same step, so a batch the queue refuses imports nothing.
    let queued = null;
    if (copiesMapped && queueCopies && copyRows.length) {
      try {
        queued = queueImportedCopies(queue, preparedWithLinks, merged, settings, designFor);
      } catch (err) {
        setConfirmError(`Nothing was imported. The copies cannot go to the print queue: ${err.message}`);
        return;
      }
    }
    setItems(merged);
    if (queued) setQueue(queued.queue);
    let queueNote = "";
    if (queued) {
      queueNote = queued.added
        ? ` Added ${queued.added} label(s) to the print queue.`
        : " The print queue already has these copies.";
    }
    const linkNote =
      qrLinkMode === "dual-purpose"
        ? " Permanent dual-purpose QR links assigned."
        : qrLinkMode === "sku-only"
          ? " Imported in SKU-only mode."
          : "";
    const refusedNote = refusedLinks.length
      ? ` ${refusedLinks.length} QR link(s) were not used because they are not valid HTTPS links.`
      : "";
    // The queue sentence stays right after the item count, where the import tests read it; the link note follows it.
    showToast(`Successfully processed ${importRows.length} equipment item(s).${queueNote}${linkNote}${refusedNote}`);
    setStep("done");
    if (onDone) onDone();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer?.files?.[0];
    if (f) parseFile(f);
  };

  const chooseFile = () => fileRef.current?.click();

  const downloadTemplate = () =>
    downloadTextFile("babin-import-template.csv", TEMPLATE_HEADERS.join(",") + "\n", "text/csv");

  const pickMapping = (key, header) => setMapping((m) => ({ ...m, [key]: header }));

  return (
    <div className="ui-page">
      <div className="ui-page-inner imp-inner">
        <ImportSteps step={step} />

        {step === "upload" && (
          <div className="imp-layout">
            <div className="imp-main" data-testid="import-content">
              <h2 ref={headingRef} tabIndex={-1} className="imp-title">
                Import equipment data
              </h2>
              <p className="imp-lede">
                Upload your Booqable inventory export, asset tracker CSV, or Excel spreadsheet. The studio protects
                existing items: unique IDs, print history, and custom notes are strictly preserved.
              </p>

              {fileError && (
                <InlineAlert
                  title="This file was not imported"
                  actions={
                    <Button variant="secondary" onClick={chooseFile}>
                      Choose another file
                    </Button>
                  }
                >
                  {fileError}
                </InlineAlert>
              )}

              <div
                className="ui-dropzone imp-dropzone"
                role="group"
                aria-labelledby="imp-drop-title"
                data-drag={dragging ? "true" : undefined}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
              >
                <UploadCloud size={40} className="imp-dropzone-icon" aria-hidden="true" focusable="false" />
                <p id="imp-drop-title" className="imp-dropzone-title">
                  Drop CSV or Excel spreadsheet here
                </p>
                <div className="imp-row">
                  <Button variant="primary" tall onClick={chooseFile} disabled={Boolean(readingName)}>
                    Choose file
                  </Button>
                  <Button variant="ghost" onClick={downloadTemplate}>
                    Download CSV template
                  </Button>
                </div>
                <p className="imp-dropzone-hint">or choose a file from this computer (.csv, .xlsx, .xls)</p>
                <p className="imp-dropzone-hint">
                  Needs an Item Name column. A SKU / Item Code column is optional: the app makes one for each row that
                  has none.
                </p>
                {readingName && (
                  <p className="imp-dropzone-hint" role="status">
                    Reading {readingName}…
                  </p>
                )}
                <input
                  data-testid="inventory-file-input"
                  ref={fileRef}
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    e.target.value = "";
                    if (picked) parseFile(picked);
                  }}
                />
              </div>

              <Field
                label="Or paste rows from a spreadsheet"
                help="Copy the header row and the data rows from Excel or Sheets, then paste them here. The first line must hold the column headers."
              >
                <textarea
                  className="ui-textarea"
                  value={pasteText}
                  onChange={(e) => {
                    setPasteText(e.target.value);
                    setPasteError("");
                  }}
                  rows={6}
                  spellCheck={false}
                  placeholder={"Item Name\tSKU\tCategory"}
                />
              </Field>
              <div className="imp-row">
                <Button variant="secondary" disabled={!pasteText.trim()} onClick={usePasted}>
                  Use pasted rows
                </Button>
              </div>
              {pasteError && <InlineAlert>{pasteError}</InlineAlert>}

              {items.length > 0 && (
                <div className="ui-card imp-library">
                  <div className="imp-library-text">
                    <p className="imp-line imp-line--strong">{items.length} items currently in your library</p>
                    <p className="ui-help">
                      Reimporting will safely merge by SKU without erasing print status or custom attributes.
                    </p>
                  </div>
                  <Button variant="secondary" onClick={onDone} rightIcon={<ArrowRight size={14} aria-hidden="true" />}>
                    View Library
                  </Button>
                </div>
              )}
            </div>
            <section className="imp-group imp-sources" aria-labelledby="imp-other-title" data-testid="import-controls">
              <h3 id="imp-other-title" className="imp-group-title">
                Other import sources
              </h3>
              <p className="ui-help">
                CSV and Excel import is for product inventory, not authoritative physical-unit tags. Use the JSON
                handoff below for individual Rental OS assets.
              </p>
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
            </section>
          </div>
        )}

        {step === "map" && (
          <>
            <h2 ref={headingRef} tabIndex={-1} className="imp-title">
              Map columns
            </h2>
            <p className="imp-lede">
              Match your spreadsheet columns to sticker fields. Detected from {headers.length} spreadsheet columns.
            </p>

            {issues.length > 0 && (
              <InlineAlert>
                {issues.map((message) => (
                  <div key={message}>{message}</div>
                ))}
              </InlineAlert>
            )}

            {isPhone ? (
              <div className="imp-map-cards">
                {mapFields.map((f) => {
                  const column = mapping[f.key] || "";
                  return (
                    <div key={f.key} className="imp-map-card">
                      <FieldName field={f} />
                      <MappingStatus field={f} mapped={Boolean(column)} auto={autoMapping[f.key] === column} />
                      <MappingSelect field={f} value={column} headers={headers} onPick={pickMapping} />
                      <span className="imp-sample">{sampleCell(rawData, column)}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <AdjustableImportTable
                tableId="Mapping"
                caption="Map spreadsheet columns to sticker fields"
                columns={[
                  { id: "field", label: "App field", width: 200, min: 150 },
                  { id: "mapping", label: "Your spreadsheet column", width: 260, min: 200 },
                  { id: "sample", label: "Sample value", width: 240, min: 150 },
                  { id: "status", label: "Status", width: 150, min: 120 },
                ]}
              >
                <tbody>
                  {mapFields.map((f) => {
                    const column = mapping[f.key] || "";
                    return (
                      <tr key={f.key}>
                        <td>
                          <FieldName field={f} />
                        </td>
                        <td>
                          <MappingSelect field={f} value={column} headers={headers} onPick={pickMapping} />
                        </td>
                        <td className="imp-sample">{sampleCell(rawData, column)}</td>
                        <td>
                          <MappingStatus field={f} mapped={Boolean(column)} auto={autoMapping[f.key] === column} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </AdjustableImportTable>
            )}

            <div className="ui-actionbar ui-actionbar--page">
              <div style={{ marginBottom: 10 }}>
                <Select
                  label="QR links for imported items"
                  name="import-qr-link-mode"
                  data-testid="import-qr-link-mode"
                  value={qrLinkMode}
                  onChange={setQrLinkMode}
                  options={IMPORT_QR_LINK_MODES}
                />
                <p className="ui-help" style={{ marginTop: 4 }}>
                  {qrLinkMode === "dual-purpose"
                    ? `Each imported item receives a permanent opaque link under ${settings?.qrBaseUrl || DEFAULT_QR_BASE_URL}/e/<token> (existing tokens are preserved).`
                    : qrLinkMode === "keep-mapped"
                      ? "Keeps valid HTTPS URLs from your mapped QR URL / Link column; unsafe links are ignored."
                      : "Leaves QR links off so labels print bare SKUs until links are assigned."}
                </p>
              </div>
              {mapBlock && (
                <p id="imp-map-reason" className="imp-reason">
                  {mapBlock}
                </p>
              )}
              <div className="imp-footer-row">
                <Button variant="secondary" onClick={() => setStep("upload")} leftIcon={<ArrowLeft size={14} />}>
                  Back
                </Button>
                <Button
                  variant="primary"
                  tall
                  disabled={mapGate}
                  aria-describedby={mapBlock ? "imp-map-reason" : undefined}
                  onClick={buildPreview}
                  rightIcon={<ArrowRight size={14} aria-hidden="true" />}
                >
                  Analyze & Preview ({rawData?.length || 0} rows)
                </Button>
              </div>
            </div>
          </>
        )}

        {step === "preview" && (
          <>
            <h2 ref={headingRef} tabIndex={-1} className="imp-title">
              Import validation and diff preview
            </h2>

            {analysis && (
              <div className="imp-tiles">
                <Tile label="Total Rows" value={analysis.summary.totalRows} />
                <Tile label="New Items" value={`+${analysis.summary.newCount}`} tone="green" />
                <Tile label="Updates" value={analysis.summary.updateCount} tone="blue" />
                <Tile label="Unchanged" value={analysis.summary.unchangedCount} />
                <Tile
                  label="Invalid / Skipped"
                  value={analysis.summary.invalidCount}
                  tone={analysis.summary.invalidCount > 0 ? "red" : undefined}
                />
              </div>
            )}

            {possibleMatchCount > 0 && (
              <InlineAlert
                tone="warn"
                title={`${possibleMatchCount} row${possibleMatchCount === 1 ? " has" : "s have"} no SKU and the same name as an item already in the library`}
              >
                <p className="imp-line">
                  They are left unticked so nothing is added twice. Tick a row only if it is a different unit; it gets
                  its own new SKU and the library item is not changed.
                </p>
              </InlineAlert>
            )}

            {duplicateCount > 0 && (
              <InlineAlert tone="warn" title={`Duplicate SKUs Detected (${duplicateCount} duplicate rows)`}>
                <p className="imp-line">
                  Multiple rows share the same SKU. To prevent accidental overwrites, only the first occurrence will be
                  imported; subsequent duplicate rows are unselected by default.
                </p>
                <label className="ui-check">
                  <input
                    type="checkbox"
                    checked={acknowledgedDuplicates}
                    onChange={(e) => setAcknowledgedDuplicates(e.target.checked)}
                  />
                  <span>I acknowledge duplicate SKUs exist and confirm the current row selections.</span>
                </label>
              </InlineAlert>
            )}

            {refusedLinks.length > 0 && (
              <InlineAlert
                tone="warn"
                data-testid="import-refused-links"
                title={`${refusedLinks.length} QR link${refusedLinks.length === 1 ? " is" : "s are"} not a valid HTTPS link and will not be used`}
              >
                <p className="imp-line">
                  New items import without a link, and items already in the library keep the link they have. Fix the
                  link in the file and import again, or add it to the item later.
                </p>
                <ul className="imp-line">
                  {refusedLinks.slice(0, 5).map((r, i) => (
                    <li key={`${r.sku}-${i}`}>
                      {r.sku || r.name || "Row without a SKU"}: {r.url}
                    </li>
                  ))}
                </ul>
                {refusedLinks.length > 5 && <p className="imp-line">And {refusedLinks.length - 5} more.</p>}
              </InlineAlert>
            )}

            {labelRow && (
              <ImportLabelPreview
                key={labelIndex}
                row={labelRow}
                settings={settings}
                designFor={designFor}
                position={labelAt === -1 ? "Not in the rows listed" : `${labelAt + 1} of ${shownRows.length}`}
                onPrevious={previousLabel ? () => setLabelIndex(previousLabel.index) : null}
                onNext={nextLabel ? () => setLabelIndex(nextLabel.index) : null}
                onClose={() => setLabelIndex(null)}
              />
            )}

            <div className="imp-row imp-filters">
              <select
                className="ui-select"
                aria-label="Show rows"
                value={previewFilter}
                onChange={(e) => setPreviewFilter(e.target.value)}
              >
                {PREVIEW_FILTERS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label} ({filterCounts[f.id]})
                  </option>
                ))}
              </select>
              <input
                type="search"
                className="ui-input"
                aria-label="Search SKU or item name"
                placeholder="Search SKU or name"
                value={previewSearch}
                onChange={(e) => setPreviewSearch(e.target.value)}
              />
              <span role="status" className="ui-help">
                Showing {shownRows.length} of {preview.length} rows
              </span>
            </div>

            {isMobile && <p className="ui-help">Scroll sideways to see all columns.</p>}
            <AdjustableImportTable
              tableId="Preview"
              caption="Spreadsheet rows and the change each one would make"
              className="imp-table"
              wrapClass="imp-table-scroll"
              isPhone={isPhone}
              columns={[
                {
                  id: "select",
                  label: "Selection",
                  width: 76,
                  min: 76,
                  fixed: true,
                  header: (
                    <label className="imp-check-hit">
                      <input
                        type="checkbox"
                        aria-label="Select all shown rows"
                        disabled={shownSelectable.length === 0}
                        checked={allShownSelected}
                        onChange={(e) => setShownSelected(e.target.checked)}
                      />
                    </label>
                  ),
                },
                { id: "action", label: "Action", width: 140, min: 120 },
                { id: "sku", label: "SKU", width: 160, min: 120 },
                { id: "item", label: "Item Name", width: 260, min: 180 },
                { id: "category", label: "Category", width: 150, min: 120, className: "imp-opt" },
                ...(copiesMapped ? [{ id: "copies", label: "Copies", width: 100, min: 90 }] : []),
                { id: "status", label: "Print Status", width: 150, min: 130, className: "imp-opt" },
                { id: "changes", label: "Changes / Note", width: 300, min: 200 },
                { id: "label", label: "Label", width: 140, min: 120 },
              ]}
            >
              <tbody>
                {renderedRows.map(({ row: r, index: i }) => {
                  const isInvalid = r._changeType === "invalid";
                  return (
                    <tr key={`${i}-${r.sku ?? ""}`} data-off={r._selected ? undefined : "true"}>
                      <td>
                        <label className="imp-check-hit">
                          <input
                            type="checkbox"
                            aria-label={`Select row ${r.sku || i + 1}`}
                            disabled={isInvalid}
                            checked={Boolean(r._selected)}
                            onChange={(e) => setRowSelected(i, e.target.checked)}
                          />
                        </label>
                      </td>
                      <td>
                        <ChangeChip type={r._changeType} />
                      </td>
                      <td>
                        <div className="imp-row">
                          <span className="imp-sku">{r.sku}</span>
                          {r.skuGenerated && (
                            <StatusChip tone="gray" title="This row had no SKU, so the app made one">
                              New SKU
                            </StatusChip>
                          )}
                          {r._possibleMatchSkus?.length > 0 && (
                            <StatusChip
                              tone="amber"
                              title={`Same name as ${r._possibleMatchSkus.join(", ")} in the library. Tick the row to add it as another item.`}
                            >
                              Already in library? ({r._possibleMatchSkus.join(", ")})
                            </StatusChip>
                          )}
                          {r._isDuplicateInFile && (
                            <StatusChip tone="amber" icon={AlertTriangle}>
                              Duplicate SKU
                            </StatusChip>
                          )}
                        </div>
                      </td>
                      <td>{r.name}</td>
                      <td className="imp-opt">{r.category}</td>
                      {/* Copies to print from the spreadsheet; a bad value shows as typed */}
                      {copiesMapped && (
                        <td className="imp-num">{isInvalid ? String(r.raw?.[mapping.copies] ?? "") : r._copies}</td>
                      )}
                      <td className="imp-opt">
                        {r.isPrinted ? (
                          <StatusChip tone="green">Printed</StatusChip>
                        ) : (
                          <StatusChip tone="gray">Unprinted</StatusChip>
                        )}
                      </td>
                      <td>
                        <ChangeNote row={r} />
                      </td>
                      {/* Draws the row as the label it would print */}
                      <td>
                        <Button
                          variant="ghost"
                          size="sm"
                          ariaLabel={`Show label for ${r.sku || `row ${i + 1}`}`}
                          onClick={() => setLabelIndex(i)}
                        >
                          Show label
                        </Button>
                      </td>
                    </tr>
                  );
                })}
                {shownRows.length === 0 && (
                  <tr>
                    <td colSpan={copiesMapped ? 9 : 8} className="ui-help">
                      No rows match this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </AdjustableImportTable>

            {remainingPreviewRows > 0 && (
              <div style={{ display: "flex", justifyContent: "center", margin: "10px 0" }}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPreviewLimit((limit) => limit + PREVIEW_PAGE_SIZE)}
                >
                  Show {Math.min(PREVIEW_PAGE_SIZE, remainingPreviewRows)} more rows ({remainingPreviewRows} remaining)
                </Button>
              </div>
            )}

            <div className="ui-actionbar ui-actionbar--page">
              <div style={{ marginBottom: 10 }}>
                <Select
                  label="QR links for imported items"
                  name="import-preview-qr-link-mode"
                  data-testid="import-preview-qr-link-mode"
                  value={qrLinkMode}
                  onChange={setQrLinkMode}
                  options={IMPORT_QR_LINK_MODES}
                />
              </div>
              {copiesMapped && (
                <label className="ui-check" data-testid="copies-queue-option">
                  <input
                    type="checkbox"
                    checked={queueCopies && copyRows.length > 0}
                    disabled={copyRows.length === 0}
                    onChange={(e) => setQueueCopies(e.target.checked)}
                  />
                  <span>
                    Also add the copies to the print queue: {copyLabels} label(s) for {copyRows.length} item(s). Each
                    prints at its saved size and in its category&apos;s look, when it has them.
                  </span>
                </label>
              )}
              {confirmError && <InlineAlert>{confirmError}</InlineAlert>}
              {confirmReason && (
                <p id="import-confirm-hint" className="imp-reason">
                  {confirmReason}
                </p>
              )}
              <div className="imp-footer-row">
                <Button variant="secondary" onClick={() => setStep("map")} leftIcon={<ArrowLeft size={14} />}>
                  Back to Mapping
                </Button>
                <Button
                  variant="primary"
                  tall
                  disabled={confirmDisabled}
                  aria-describedby={confirmReason ? "import-confirm-hint" : undefined}
                  onClick={confirmImport}
                  leftIcon={<Check size={14} strokeWidth={2.5} aria-hidden="true" focusable="false" />}
                >
                  Confirm Safe Merge ({importRows.length} items)
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default ImportView;

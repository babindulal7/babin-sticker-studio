import React, { useEffect, useRef, useState } from "react";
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
import * as XLSX from "xlsx";
import { Button } from "../common/Button.jsx";
import { InlineAlert } from "../common/InlineAlert.jsx";
import { StatusChip } from "../common/StatusChip.jsx";
import { OsUnitImport } from "./OsUnitImport.jsx";
import { LabelCatalogPreview } from "./LabelCatalogPreview.jsx";
import { APP_FIELDS, autoMapHeaders, analyzeImport, mergeImportedItems } from "../../utils/importUtils.js";
import { downloadTextFile } from "../../utils/cutterUtils.js";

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

function sampleText(rawData, column) {
  if (!column) return "—";
  const value = rawData?.[0]?.[column];
  return value == null || value === "" ? "Empty in row 1" : `Row 1: ${value}`;
}

function MappingStatus({ field, mapped, auto }) {
  if (mapped) {
    return auto ? <StatusChip tone="blue">Auto-matched</StatusChip> : <StatusChip tone="green">Mapped</StatusChip>;
  }
  return field.required ? <StatusChip tone="red">Required</StatusChip> : <StatusChip tone="gray">Optional</StatusChip>;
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
  isPhone,
  settings,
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

  const parseFile = (file) => {
    const ext = file.name.split(".").pop().toLowerCase();
    setFileError("");
    const fail = (message) => {
      setReadingName("");
      setFileError(message);
    };
    const loaded = (data, hdrs) => {
      const auto = autoMapHeaders(hdrs);
      setReadingName("");
      setRawData(data);
      setHeaders(hdrs);
      setMapping(auto);
      setAutoMapping(auto);
      setStep("map");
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
          return loaded(r.data, hdrs);
        },
        error: (err) => fail("Failed to parse CSV file: " + err.message),
      });
    } else if (ext === "xlsx" || ext === "xls") {
      setReadingName(file.name);
      const reader = new FileReader();
      reader.onerror = () => fail("Could not read the Excel file.");
      reader.onload = (e) => {
        try {
          const wb = XLSX.read(e.target.result, { type: "array" });
          if (!wb.SheetNames || wb.SheetNames.length === 0) return fail("Excel workbook has no sheets.");
          const ws = wb.Sheets[wb.SheetNames[0]];
          const data = XLSX.utils.sheet_to_json(ws);
          if (!data || data.length === 0) return fail("Excel sheet contains no data rows.");
          const hdrs = Object.keys(data[0] || {});
          if (hdrs.length === 0) return fail("Excel sheet contains no valid column headers.");
          return loaded(data, hdrs);
        } catch (err) {
          return fail("Failed to parse Excel file: " + err.message);
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      fail("Unsupported file type. Use CSV or Excel (.xlsx, .xls).");
    }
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
    setStep("preview");
  };

  const confirmImport = () => {
    const merged = mergeImportedItems({
      existingItems: items,
      preparedRows: preview,
    });
    setItems(merged);
    const validCount = preview.filter((r) => r._selected && r._changeType !== "invalid").length;
    showToast(`Successfully processed ${validCount} equipment item(s)`);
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

  // The map step's gate: Item Name and SKU are needed before the preview can be built.
  const missingFields = [!mapping.name && "Item Name", !mapping.sku && "SKU / Item Code"].filter(Boolean);
  const mapBlock = missingFields.length ? `Match ${missingFields.join(" and ")} to continue.` : "";

  const selectedValid = preview.filter((r) => r._selected && r._changeType !== "invalid").length;
  const duplicateCount = analysis?.summary?.duplicateInFileCount ?? 0;
  const duplicatesBlock = duplicateCount > 0 && !acknowledgedDuplicates;
  const confirmBlock =
    selectedValid === 0
      ? "Select at least one valid row."
      : duplicatesBlock
        ? "Tick the duplicate-SKU box to continue."
        : "";

  return (
    <div className="ui-page">
      <div className="ui-page-inner imp-inner">
        <ImportSteps step={step} />

        {step === "upload" && (
          <>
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
              <p className="imp-dropzone-hint">or choose a file from this computer (.csv, .xlsx, .xls)</p>
              <p className="imp-dropzone-hint">Needs an Item Name and a SKU / Item Code column.</p>
              <div className="imp-row">
                <Button variant="primary" tall onClick={chooseFile} disabled={Boolean(readingName)}>
                  Choose file
                </Button>
                <Button variant="ghost" onClick={downloadTemplate}>
                  Download CSV template
                </Button>
              </div>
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

            <section className="imp-group" aria-labelledby="imp-other-title">
              <h3 id="imp-other-title" className="imp-group-title">
                Other import sources
              </h3>
              <p className="ui-help">
                CSV and Excel import is for product inventory, not authoritative physical-unit tags. Use the JSON
                handoff below for individual Rental OS assets.
              </p>
              <OsUnitImport queue={queue} setQueue={setQueue} settings={settings} onOpenPrintQueue={onOpenPrintQueue} />
              <LabelCatalogPreview />
            </section>
          </>
        )}

        {step === "map" && (
          <>
            <h2 ref={headingRef} tabIndex={-1} className="imp-title">
              Map columns
            </h2>
            <p className="imp-lede">
              Match your spreadsheet columns to sticker fields. Detected from {headers.length} spreadsheet columns.
            </p>

            {isPhone ? (
              <div className="imp-map-cards">
                {APP_FIELDS.map((f) => {
                  const column = mapping[f.key] || "";
                  return (
                    <div key={f.key} className="imp-map-card">
                      <span className="imp-map-card-name">{f.label}</span>
                      <MappingStatus field={f} mapped={Boolean(column)} auto={autoMapping[f.key] === column} />
                      <MappingSelect field={f} value={column} headers={headers} onPick={pickMapping} />
                      <span className="imp-sample">{sampleText(rawData, column)}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="ui-table-wrap">
                <table className="ui-table">
                  <caption className="sr-only">Map spreadsheet columns to sticker fields</caption>
                  <thead>
                    <tr>
                      <th scope="col">App field</th>
                      <th scope="col">Your spreadsheet column</th>
                      <th scope="col">Sample value</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {APP_FIELDS.map((f) => {
                      const column = mapping[f.key] || "";
                      return (
                        <tr key={f.key}>
                          <td className="imp-sku">{f.label}</td>
                          <td>
                            <MappingSelect field={f} value={column} headers={headers} onPick={pickMapping} />
                          </td>
                          <td className="imp-sample">{sampleText(rawData, column)}</td>
                          <td>
                            <MappingStatus field={f} mapped={Boolean(column)} auto={autoMapping[f.key] === column} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="ui-actionbar ui-actionbar--page">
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
                  disabled={Boolean(mapBlock)}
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

            <div className="ui-table-wrap imp-table-scroll">
              <table className="ui-table imp-table">
                <caption className="sr-only">Spreadsheet rows and the change each one would make</caption>
                <thead>
                  <tr>
                    <th scope="col">
                      <label className="imp-check-hit">
                        <input
                          type="checkbox"
                          aria-label="Select all rows"
                          checked={preview.every((r) => r._selected)}
                          onChange={(e) => setPreview(preview.map((r) => ({ ...r, _selected: e.target.checked })))}
                        />
                      </label>
                    </th>
                    <th scope="col">Action</th>
                    <th scope="col">SKU</th>
                    <th scope="col">Item Name</th>
                    <th scope="col" className="imp-opt">
                      Category
                    </th>
                    <th scope="col" className="imp-opt">
                      Print Status
                    </th>
                    <th scope="col">Changes / Note</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((r, i) => {
                    const isInvalid = r._changeType === "invalid";
                    return (
                      <tr key={`${i}-${r.sku ?? ""}`} data-off={r._selected ? undefined : "true"}>
                        <td>
                          <label className="imp-check-hit">
                            <input
                              type="checkbox"
                              aria-label={`Import row ${r.sku || i + 1}`}
                              disabled={isInvalid}
                              checked={Boolean(r._selected)}
                              onChange={(e) =>
                                setPreview(
                                  preview.map((row, j) => (j === i ? { ...row, _selected: e.target.checked } : row))
                                )
                              }
                            />
                          </label>
                        </td>
                        <td>
                          <ChangeChip type={r._changeType} />
                        </td>
                        <td>
                          <div className="imp-row">
                            <span className="imp-sku">{r.sku}</span>
                            {r._isDuplicateInFile && (
                              <StatusChip tone="amber" icon={AlertTriangle}>
                                Duplicate SKU
                              </StatusChip>
                            )}
                          </div>
                        </td>
                        <td>{r.name}</td>
                        <td className="imp-opt">{r.category}</td>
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
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="ui-actionbar ui-actionbar--page">
              {confirmBlock && (
                <p id="imp-confirm-reason" className="imp-reason">
                  {confirmBlock}
                </p>
              )}
              <div className="imp-footer-row">
                <Button variant="secondary" onClick={() => setStep("map")} leftIcon={<ArrowLeft size={14} />}>
                  Back to Mapping
                </Button>
                <Button
                  variant="primary"
                  tall
                  disabled={Boolean(confirmBlock)}
                  aria-describedby={confirmBlock ? "imp-confirm-reason" : undefined}
                  onClick={confirmImport}
                  leftIcon={<Check size={14} strokeWidth={2.5} aria-hidden="true" />}
                >
                  Confirm Safe Merge ({selectedValid} items)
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

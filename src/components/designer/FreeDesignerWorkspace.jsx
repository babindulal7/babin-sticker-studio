// ST-22 through ST-28: Complete Canva-style Free Designer workspace with Tools, Layers,
// Contextual Inspector, Templates, My Designs persistence, Variable Batching, and Print Queue integration.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Archive,
  ArrowDown,
  ArrowUp,
  Barcode,
  Copy,
  Download,
  Eye,
  EyeOff,
  FilePlus,
  FolderOpen,
  Grid3x3,
  Group,
  Image as ImageIcon,
  Layers,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Printer,
  QrCode,
  Redo2,
  RotateCcw,
  Shapes,
  Sparkles,
  Star,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Unlock,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "../common/Button.jsx";
import { isEditableTarget } from "../../utils/navigation.js";
import {
  FREE_SHAPES,
  SHAPE_KINDS,
  createBlankDesign,
  createLayer,
  inspectFreeDesignPreflight,
  resizeDesignDocument,
  validateDesignDocument,
} from "../../utils/freeDesignDoc.js";
import {
  alignLayers,
  copyLayersToClipboard,
  createHistoryStack,
  deleteLayers,
  distributeLayers,
  duplicateLayers,
  groupLayers,
  moveLayers,
  pasteLayersFromClipboard,
  pushHistory,
  redoHistory,
  reorderLayer,
  undoHistory,
  ungroupLayer,
  updateLayer,
} from "../../utils/freeDesignOps.js";
import {
  BUILT_IN_FREE_TEMPLATES,
  FREE_SIZE_PRESETS,
  addAssetDedup,
  duplicateProject,
  exportProjectBundle,
  findAssetReferences,
  importProjectBundle,
  instantiateTemplate,
  loadFreeDesignState,
  saveFreeAssets,
  saveFreeProjects,
  saveFreeRecovery,
} from "../../utils/freeDesignStore.js";
import { exportDesignToPngDataUrl, renderDesignToSvgString } from "../../utils/freeDesignSvg.js";
import {
  extractVariableTokens,
  findLongestRowSample,
  generateSequenceRows,
  parseVariableBatchCsv,
  resolveDesignVariables,
} from "../../utils/freeDesignVariables.js";
import {
  createFreeDesignQueueEntry,
  freeDesignBatchErrors,
  freeDesignQueueErrors,
} from "../../utils/freeDesignPrintAdapter.js";
import { FreeDesignCanvas } from "./FreeDesignCanvas.jsx";

/** The largest picture file that can be added to a Free Design. */
const FREE_IMAGE_MAX_BYTES = 2 * 1048576;

const SUBTABS = [
  { id: "canvas", label: "Canvas" },
  { id: "templates", label: "Templates" },
  { id: "designs", label: "My Designs" },
  { id: "batch", label: "Variables & Batch" },
];

const TEMPLATE_FAMILIES = ["All", "Equipment", "Location", "Operations", "Branding", "Safety", "Creative"];

export function FreeDesignerWorkspace({ settings, onQueueFreeEntries, onNotify }) {
  const [subtab, setSubtab] = useState("canvas");
  const [history, setHistory] = useState(() =>
    createHistoryStack(createBlankDesign({ name: "Untitled 40×40 Sticker" }))
  );
  const doc = history.present;

  const [projects, setProjects] = useState([]);
  const [assets, setAssets] = useState([]);
  const [recoveryDoc, setRecoveryDoc] = useState(null);
  const [saveState, setSaveState] = useState("Saved");
  const [selectedIds, setSelectedIds] = useState([]);
  const [clipboard, setClipboard] = useState([]);
  const [zoom, setZoom] = useState(5);
  const [showRulers, setShowRulers] = useState(true);
  const [showGuides, setShowGuides] = useState(true);
  const [monochromePreview, setMonochromePreview] = useState(false);
  const [snapGridMm, setSnapGridMm] = useState(1);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [qty, setQty] = useState(1);

  // Canvas resize staging (explicit policy — never silent!)
  const [pendingW, setPendingW] = useState(String(doc.widthMm));
  const [pendingH, setPendingH] = useState(String(doc.heightMm));
  const [resizePolicy, setResizePolicy] = useState("preserve");

  // Templates & My Designs filters
  const [tplFamily, setTplFamily] = useState("All");
  const [designSearch, setDesignSearch] = useState("");
  const [onlyFavourites, setOnlyFavourites] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Variables & Batch state
  const [batchCsv, setBatchCsv] = useState(
    "sku,name,location,copies\nCAM-FX3-01,Sony FX3 Cinema Kit,A-01,2\nLNS-2470-02,FE 24-70mm GM II,A-02,1"
  );
  const [seqPrefix, setSeqPrefix] = useState("A-");
  const [seqStart, setSeqStart] = useState(1);
  const [seqEnd, setSeqEnd] = useState(10);
  const [seqPad, setSeqPad] = useState(2);
  const [seqCopies, setSeqCopies] = useState(1);
  const [previewRow, setPreviewRow] = useState(null);

  const autosaveTimer = useRef(null);
  const loadedRef = useRef(false);

  // Load persisted projects, assets, and crash recovery draft
  useEffect(() => {
    let active = true;
    loadFreeDesignState().then((state) => {
      if (!active) return;
      if (!state.ok) {
        // Saving now would write over designs that are still on disk but could not be read.
        setSaveState("Save paused: saved designs could not be read");
        return;
      }
      setProjects(state.projects);
      setAssets(state.assets);
      if (state.recovery && state.recovery.id) {
        setRecoveryDoc(state.recovery);
      }
      loadedRef.current = true;
    });
    return () => {
      active = false;
    };
  }, []);

  // Sync resize inputs when active document changes
  useEffect(() => {
    setPendingW(String(doc.widthMm));
    setPendingH(String(doc.heightMm));
  }, [doc.id, doc.widthMm, doc.heightMm]);

  const commitDoc = useCallback((nextDoc, opts = {}) => {
    setHistory((prev) => pushHistory(prev, nextDoc, opts));
  }, []);

  // Debounced autosave & crash recovery buffer
  useEffect(() => {
    if (!loadedRef.current) return undefined;
    setSaveState("Saving...");
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(async () => {
      try {
        await saveFreeRecovery(doc);
        setProjects((prev) => {
          const exists = prev.some((p) => p.id === doc.id);
          const next = exists ? prev.map((p) => (p.id === doc.id ? doc : p)) : [doc, ...prev];
          saveFreeProjects(next).then((res) => {
            setSaveState(res?.ok === false ? "Save failed" : "Saved");
          });
          return next;
        });
      } catch {
        setSaveState("Save failed");
      }
    }, 450);
    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    };
  }, [doc]);

  const effectiveDoc = useMemo(() => (previewRow ? resolveDesignVariables(doc, previewRow) : doc), [doc, previewRow]);
  const preflightWarnings = useMemo(() => inspectFreeDesignPreflight(effectiveDoc), [effectiveDoc]);
  const selectedLayer = useMemo(
    () => (selectedIds.length === 1 ? doc.layers.find((l) => l.id === selectedIds[0]) || null : null),
    [doc.layers, selectedIds]
  );

  // Keyboard shortcuts (never intercept inside text inputs!)
  useEffect(() => {
    if (subtab !== "canvas") return undefined;
    const onKeyDown = (e) => {
      if (isEditableTarget(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        setHistory((h) => undoHistory(h));
      } else if ((mod && e.key.toLowerCase() === "z" && e.shiftKey) || (mod && e.key.toLowerCase() === "y")) {
        e.preventDefault();
        setHistory((h) => redoHistory(h));
      } else if (mod && e.key.toLowerCase() === "c" && selectedIds.length > 0) {
        e.preventDefault();
        setClipboard(copyLayersToClipboard(doc, selectedIds));
      } else if (mod && e.key.toLowerCase() === "v" && clipboard.length > 0) {
        e.preventDefault();
        const res = pasteLayersFromClipboard(doc, clipboard);
        commitDoc(res.doc);
        setSelectedIds(res.createdIds);
      } else if (mod && e.key.toLowerCase() === "d" && selectedIds.length > 0) {
        e.preventDefault();
        const res = duplicateLayers(doc, selectedIds);
        commitDoc(res.doc);
        setSelectedIds(res.createdIds);
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedIds.length > 0) {
        e.preventDefault();
        commitDoc(deleteLayers(doc, selectedIds));
        setSelectedIds([]);
      } else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) && selectedIds.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 0.2 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        commitDoc(moveLayers(doc, selectedIds, dx, dy));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [subtab, doc, selectedIds, clipboard, commitDoc]);

  const addLayer = (type, overrides = {}) => {
    const lyr = createLayer(type, {
      xMm: Math.max(2, Math.round((doc.widthMm - (overrides.widthMm || 16)) / 2)),
      yMm: Math.max(2, Math.round((doc.heightMm - (overrides.heightMm || 8)) / 2)),
      ...overrides,
    });
    commitDoc({
      ...doc,
      layers: [...doc.layers, lyr],
      updatedAt: new Date().toISOString(),
      revision: (doc.revision || 1) + 1,
    });
    setSelectedIds([lyr.id]);
  };

  const handleImageUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    // Every queued copy carries its own frozen copy of the picture, so a large picture fills saved storage fast.
    if (file.size > FREE_IMAGE_MAX_BYTES) {
      onNotify?.(
        `"${file.name}" is ${(file.size / 1048576).toFixed(1)} MB. Pictures up to ${FREE_IMAGE_MAX_BYTES / 1048576} MB can be added; save a smaller copy and try again.`
      );
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const res = addAssetDedup(assets, { name: file.name, mimeType: file.type, dataUrl });
      setAssets(res.assets);
      saveFreeAssets(res.assets);
      addLayer("image", { name: file.name, assetId: res.asset.id, src: res.asset.dataUrl, widthMm: 18, heightMm: 18 });
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const handleExportSvg = () => {
    const svg = renderDesignToSvgString(effectiveDoc, {
      logoUri: settings?.customLogo || undefined,
      includeCutContour: true,
      monochrome: monochromePreview,
    });
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(doc.name || "sticker").replace(/[^a-z0-9_-]+/gi, "-")}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.("Exported physical-mm SVG with separate cut-contour layer.");
  };

  const handleExportPng = async () => {
    const { dataUrl, widthPx, heightPx } = await exportDesignToPngDataUrl(effectiveDoc, {
      dpi: 300,
      logoUri: settings?.customLogo || undefined,
    });
    if (!dataUrl) return;
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${(doc.name || "sticker").replace(/[^a-z0-9_-]+/gi, "-")}-300dpi.png`;
    a.click();
    onNotify?.(`Exported 300 DPI PNG (${widthPx}×${heightPx} px).`);
  };

  const handleExportBundle = () => {
    const json = exportProjectBundle(doc, assets);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(doc.name || "sticker").replace(/[^a-z0-9_-]+/gi, "-")}.babinsticker.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBundle = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importProjectBundle(String(reader.result || ""));
      if (!res.ok) {
        onNotify?.(`Import rejected: ${res.errors.join(" ")}`);
        return;
      }
      if (res.assets.length > 0) {
        const merged = [...res.assets, ...assets];
        setAssets(merged);
        saveFreeAssets(merged);
      }
      setHistory(createHistoryStack(res.document));
      setSelectedIds([]);
      setSubtab("canvas");
      onNotify?.(res.readOnly ? "Opened newer schema version in read-only mode." : `Imported "${res.document.name}".`);
    };
    reader.readAsText(file);
    event.target.value = "";
  };

  const handleQueueCurrent = () => {
    // A code that would print blank or cannot be encoded is never queued; other findings stay warnings.
    const errors = freeDesignQueueErrors(effectiveDoc);
    if (errors.length) {
      onNotify?.(`Not added to Print Queue: ${errors[0].message}`);
      return;
    }
    const entry = createFreeDesignQueueEntry(effectiveDoc, {
      qty,
      overrideWarnings: preflightWarnings.map((w) => w.code),
    });
    onQueueFreeEntries?.([entry]);
    onNotify?.(
      `Added ${qty} × "${effectiveDoc.name}" (${effectiveDoc.widthMm}×${effectiveDoc.heightMm} mm) to Print Queue.`
    );
  };

  const parsedBatch = useMemo(() => parseVariableBatchCsv(batchCsv), [batchCsv]);
  const docTokens = useMemo(() => extractVariableTokens(doc), [doc]);

  const handleQueueBatchRows = (rows) => {
    if (!rows.length) return;
    const blocked = freeDesignBatchErrors(doc, rows);
    if (blocked.length) {
      const list = blocked
        .map((b) => b.rowNumber)
        .slice(0, 8)
        .join(", ");
      onNotify?.(
        `Nothing queued: ${blocked.length === 1 ? "row" : "rows"} ${list}${blocked.length > 8 ? " and more" : ""} would print a blank or unreadable code. ${blocked[0].errors[0].message}`
      );
      return;
    }
    const entries = rows.map((r) =>
      createFreeDesignQueueEntry(doc, { qty: r.copies || 1, variables: r.row, rowNumber: r.rowNumber })
    );
    onQueueFreeEntries?.(entries);
    onNotify?.(`Queued ${entries.length} variable labels from "${doc.name}".`);
  };

  const filteredProjects = useMemo(() => {
    const q = designSearch.trim().toLowerCase();
    return projects
      .filter((p) => (showArchived ? Boolean(p.archived) : !p.archived))
      .filter((p) => (!onlyFavourites ? true : Boolean(p.favourite)))
      .filter((p) => (!q ? true : `${p.name} ${p.folder || ""} ${(p.tags || []).join(" ")}`.toLowerCase().includes(q)));
  }, [projects, designSearch, onlyFavourites, showArchived]);

  const validation = useMemo(() => validateDesignDocument(doc), [doc]);

  return (
    <div className="fd-root" data-testid="free-designer-workspace">
      <div className="fd-topbar">
        <div className="fd-subtabs" role="tablist" aria-label="Free Design sections">
          {SUBTABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={subtab === t.id}
              className="ui-tab"
              onClick={() => setSubtab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="fd-topbar-actions">
          <input
            type="text"
            className="ui-input fd-name-input"
            aria-label="Project name"
            value={doc.name}
            onChange={(e) => commitDoc({ ...doc, name: e.target.value })}
          />
          <span className="fd-save-badge" data-testid="free-design-save-status">
            {saveState}
          </span>
          <Button
            variant="ghost"
            size="sm"
            aria-label="New blank 40 by 40 mm project"
            onClick={() => {
              setHistory(createHistoryStack(createBlankDesign({ name: "Untitled 40×40 Sticker" })));
              setSelectedIds([]);
              setPreviewRow(null);
              setSubtab("canvas");
            }}
          >
            <FilePlus size={15} aria-hidden="true" />
            <span>New</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={history.past.length === 0}
            aria-label="Undo"
            onClick={() => setHistory((h) => undoHistory(h))}
          >
            <Undo2 size={15} aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={history.future.length === 0}
            aria-label="Redo"
            onClick={() => setHistory((h) => redoHistory(h))}
          >
            <Redo2 size={15} aria-hidden="true" />
          </Button>
          <Button variant="secondary" size="sm" onClick={handleExportSvg}>
            <Download size={15} aria-hidden="true" />
            <span>SVG</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={handleExportPng}>
            <span>PNG 300</span>
          </Button>
          <label className="fd-qty-inline">
            <span>Qty</span>
            <input
              type="number"
              min={1}
              max={500}
              className="ui-input fd-qty-num"
              aria-label="Free design print quantity"
              value={qty}
              onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
            />
          </label>
          <Button variant="primary" size="sm" data-testid="free-design-add-queue" onClick={handleQueueCurrent}>
            <Printer size={15} aria-hidden="true" />
            <span>Add to Print Queue</span>
          </Button>
        </div>
      </div>

      {recoveryDoc && recoveryDoc.id !== doc.id && (
        <div className="fd-banner" role="status">
          <span>
            Recovered unsaved draft "{recoveryDoc.name}" ({recoveryDoc.widthMm}×{recoveryDoc.heightMm} mm).
          </span>
          <div className="fd-row">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setHistory(createHistoryStack(recoveryDoc));
                setRecoveryDoc(null);
              }}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Restore draft</span>
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setRecoveryDoc(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {subtab === "canvas" && (
        <div
          className="fd-stage-layout"
          data-left={leftOpen ? "open" : "collapsed"}
          data-right={rightOpen ? "open" : "collapsed"}
        >
          {leftOpen && (
            <aside className="fd-panel fd-panel-left" aria-label="Tools and layers">
              <div className="studio-drawer-head">
                <h3 className="fd-heading">Insert</h3>
                <button
                  type="button"
                  className="studio-drawer-toggle"
                  aria-label="Hide tools panel"
                  onClick={() => setLeftOpen(false)}
                >
                  <PanelLeftClose size={15} aria-hidden="true" />
                </button>
              </div>
              <div className="fd-tool-grid">
                <button type="button" className="ui-choice fd-tool-btn" onClick={() => addLayer("text")}>
                  <Type size={15} aria-hidden="true" />
                  <span>Text</span>
                </button>
                <button
                  type="button"
                  className="ui-choice fd-tool-btn"
                  onClick={() => addLayer("shape", { shapeKind: "rounded" })}
                >
                  <Shapes size={15} aria-hidden="true" />
                  <span>Shape</span>
                </button>
                <button type="button" className="ui-choice fd-tool-btn" onClick={() => addLayer("logo")}>
                  <Sparkles size={15} aria-hidden="true" />
                  <span>Logo</span>
                </button>
                <button type="button" className="ui-choice fd-tool-btn" onClick={() => addLayer("qr")}>
                  <QrCode size={15} aria-hidden="true" />
                  <span>QR</span>
                </button>
                <button type="button" className="ui-choice fd-tool-btn" onClick={() => addLayer("barcode")}>
                  <Barcode size={15} aria-hidden="true" />
                  <span>Barcode</span>
                </button>
                <button
                  type="button"
                  className="ui-choice fd-tool-btn"
                  onClick={() => addLayer("variable", { token: "{{sku}}", text: "{{sku}}" })}
                >
                  <Grid3x3 size={15} aria-hidden="true" />
                  <span>Variable</span>
                </button>
                <button
                  type="button"
                  className="ui-choice fd-tool-btn"
                  onClick={() => addLayer("path", { name: "Cut Path", isCutContour: true })}
                >
                  <Layers size={15} aria-hidden="true" />
                  <span>Cut Path</span>
                </button>
                <label className="ui-choice fd-tool-btn">
                  <ImageIcon size={15} aria-hidden="true" />
                  <span>Image</span>
                  <input type="file" accept="image/png,image/jpeg,image/svg+xml" hidden onChange={handleImageUpload} />
                </label>
              </div>

              <div className="fd-layers-section">
                <div className="studio-drawer-head">
                  <h3 className="fd-heading">Layers ({doc.layers.length})</h3>
                  {selectedIds.length >= 2 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        const res = groupLayers(doc, selectedIds);
                        commitDoc(res.doc);
                        if (res.groupId) setSelectedIds([res.groupId]);
                      }}
                    >
                      <Group size={14} aria-hidden="true" />
                      <span>Group</span>
                    </Button>
                  )}
                  {selectedLayer?.type === "group" && (
                    <Button variant="ghost" size="sm" onClick={() => commitDoc(ungroupLayer(doc, selectedLayer.id))}>
                      <Ungroup size={14} aria-hidden="true" />
                      <span>Ungroup</span>
                    </Button>
                  )}
                </div>
                <div className="fd-layer-list">
                  {[...doc.layers].reverse().map((l) => {
                    const active = selectedIds.includes(l.id);
                    return (
                      <div key={l.id} className={`fd-layer-row${active ? " is-active" : ""}`}>
                        <button
                          type="button"
                          className="fd-layer-select"
                          onClick={(e) =>
                            setSelectedIds((prev) =>
                              e.shiftKey
                                ? prev.includes(l.id)
                                  ? prev.filter((id) => id !== l.id)
                                  : [...prev, l.id]
                                : [l.id]
                            )
                          }
                        >
                          <span className="fd-layer-name">{l.name}</span>
                          <span className="fd-layer-type">{l.type}</span>
                        </button>
                        <button
                          type="button"
                          className="fd-icon-btn"
                          aria-label={l.visible === false ? `Show ${l.name}` : `Hide ${l.name}`}
                          onClick={() => commitDoc(updateLayer(doc, l.id, { visible: l.visible === false }))}
                        >
                          {l.visible === false ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                        <button
                          type="button"
                          className="fd-icon-btn"
                          aria-label={l.locked ? `Unlock ${l.name}` : `Lock ${l.name}`}
                          onClick={() => commitDoc(updateLayer(doc, l.id, { locked: !l.locked }))}
                        >
                          {l.locked ? <Lock size={14} /> : <Unlock size={14} />}
                        </button>
                      </div>
                    );
                  })}
                  {doc.layers.length === 0 && (
                    <p className="ui-help">Blank canvas ready. Insert text, shapes, logo, QR or images above.</p>
                  )}
                </div>
              </div>
            </aside>
          )}

          <section className="fd-center-stage" aria-label="Design canvas">
            <div className="fd-canvas-toolbar">
              <div className="fd-row">
                {!leftOpen && (
                  <button type="button" className="studio-drawer-reopen" onClick={() => setLeftOpen(true)}>
                    <PanelLeftOpen size={15} aria-hidden="true" />
                    <span>Tools</span>
                  </button>
                )}
                <span className="fd-dim-pill">
                  {doc.widthMm} × {doc.heightMm} mm · {doc.shape}
                </span>
                <button
                  type="button"
                  className="ui-chip"
                  aria-pressed={showRulers}
                  onClick={() => setShowRulers((v) => !v)}
                >
                  Rulers
                </button>
                <button
                  type="button"
                  className="ui-chip"
                  aria-pressed={showGuides}
                  onClick={() => setShowGuides((v) => !v)}
                >
                  Bleed &amp; Safe
                </button>
                <button
                  type="button"
                  className="ui-chip"
                  aria-pressed={monochromePreview}
                  onClick={() => setMonochromePreview((v) => !v)}
                >
                  Thermal Mono
                </button>
              </div>
              <div className="fd-row">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Zoom out"
                  onClick={() => setZoom((z) => Math.max(2, z - 1))}
                >
                  <ZoomOut size={15} />
                </Button>
                <span className="fd-zoom-readout">{Math.round((zoom / 5) * 100)}%</span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Zoom in"
                  onClick={() => setZoom((z) => Math.min(12, z + 1))}
                >
                  <ZoomIn size={15} />
                </Button>
                {!rightOpen && (
                  <button type="button" className="studio-drawer-reopen" onClick={() => setRightOpen(true)}>
                    <PanelRightOpen size={15} aria-hidden="true" />
                    <span>Inspector</span>
                  </button>
                )}
              </div>
            </div>

            {preflightWarnings.length > 0 && (
              <div className="fd-preflight-bar" role="status">
                <strong>Preflight ({preflightWarnings.length}):</strong>{" "}
                {(preflightWarnings.find((w) => w.severity === "error") || preflightWarnings[0]).message}
              </div>
            )}

            <div className="fd-canvas-scroll">
              <FreeDesignCanvas
                doc={effectiveDoc}
                scale={zoom}
                selectedIds={selectedIds}
                onSelectIds={setSelectedIds}
                onMoveLayers={(ids, dx, dy, key) =>
                  commitDoc(moveLayers(doc, ids, dx, dy, { snapGridMm }), { coalesceKey: key })
                }
                onUpdateLayer={(id, patch, key) => commitDoc(updateLayer(doc, id, patch), { coalesceKey: key })}
                showRulers={showRulers}
                showGuides={showGuides}
                monochrome={monochromePreview}
                logoUri={settings?.customLogo || undefined}
                readOnly={validation.readOnly}
              />
            </div>
          </section>

          {rightOpen && (
            <aside className="fd-panel fd-panel-right" aria-label="Contextual properties">
              <div className="studio-drawer-head">
                <h3 className="fd-heading">{selectedLayer ? `${selectedLayer.name}` : "Canvas & Size"}</h3>
                <button
                  type="button"
                  className="studio-drawer-toggle"
                  aria-label="Hide inspector panel"
                  onClick={() => setRightOpen(false)}
                >
                  <PanelRightClose size={15} aria-hidden="true" />
                </button>
              </div>

              {!selectedLayer ? (
                <div className="fd-inspector-stack">
                  <div className="fd-field-grid">
                    <label className="fd-field">
                      <span>Width (mm)</span>
                      <input
                        className="ui-input"
                        type="number"
                        min={8}
                        max={500}
                        value={pendingW}
                        onChange={(e) => setPendingW(e.target.value)}
                      />
                    </label>
                    <label className="fd-field">
                      <span>Height (mm)</span>
                      <input
                        className="ui-input"
                        type="number"
                        min={8}
                        max={500}
                        value={pendingH}
                        onChange={(e) => setPendingH(e.target.value)}
                      />
                    </label>
                  </div>
                  <label className="fd-field">
                    <span>Resize policy</span>
                    <select
                      className="ui-select"
                      value={resizePolicy}
                      onChange={(e) => setResizePolicy(e.target.value)}
                    >
                      <option value="preserve">Preserve physical object sizes</option>
                      <option value="scale">Scale artwork proportionally</option>
                      <option value="manual">Manual reposition only</option>
                    </select>
                  </label>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      commitDoc(
                        resizeDesignDocument(doc, {
                          widthMm: Number(pendingW),
                          heightMm: Number(pendingH),
                          policy: resizePolicy,
                        })
                      )
                    }
                  >
                    Apply physical size
                  </Button>

                  <div className="fd-field-grid">
                    <label className="fd-field">
                      <span>Shape</span>
                      <select
                        className="ui-select"
                        value={doc.shape}
                        onChange={(e) => commitDoc({ ...doc, shape: e.target.value })}
                      >
                        {FREE_SHAPES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="fd-field">
                      <span>Background</span>
                      <input
                        className="ui-input"
                        type="color"
                        value={doc.background || "#FFFFFF"}
                        onChange={(e) => commitDoc({ ...doc, background: e.target.value })}
                      />
                    </label>
                  </div>

                  <div className="fd-field-grid">
                    <label className="fd-field">
                      <span>Bleed (mm)</span>
                      <input
                        className="ui-input"
                        type="number"
                        step="0.5"
                        min={0}
                        max={10}
                        value={doc.bleedMm}
                        onChange={(e) => commitDoc({ ...doc, bleedMm: Number(e.target.value) || 0 })}
                      />
                    </label>
                    <label className="fd-field">
                      <span>Safe margin (mm)</span>
                      <input
                        className="ui-input"
                        type="number"
                        step="0.5"
                        min={0}
                        max={15}
                        value={doc.safeMarginMm}
                        onChange={(e) => commitDoc({ ...doc, safeMarginMm: Number(e.target.value) || 0 })}
                      />
                    </label>
                  </div>

                  <label className="fd-field">
                    <span>Snap grid (mm)</span>
                    <select
                      className="ui-select"
                      value={snapGridMm}
                      onChange={(e) => setSnapGridMm(Number(e.target.value))}
                    >
                      <option value={0}>Off</option>
                      <option value={0.5}>0.5 mm</option>
                      <option value={1}>1 mm</option>
                      <option value={2}>2 mm</option>
                    </select>
                  </label>

                  <div className="fd-presets-block">
                    <span className="fd-subhead">Size Presets</span>
                    <div className="fd-preset-list">
                      {FREE_SIZE_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className="ui-chip"
                          onClick={() =>
                            commitDoc(
                              resizeDesignDocument(
                                { ...doc, shape: p.shape },
                                { widthMm: p.widthMm, heightMm: p.heightMm, policy: resizePolicy }
                              )
                            )
                          }
                        >
                          {p.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="fd-row">
                    <Button variant="ghost" size="sm" onClick={handleExportBundle}>
                      <Download size={14} aria-hidden="true" />
                      <span>Export Bundle</span>
                    </Button>
                    <label className="ui-btn ui-btn--ghost" style={{ padding: "0 10px", fontSize: 13 }}>
                      <Upload size={14} aria-hidden="true" />
                      <span>Import</span>
                      <input type="file" accept=".json" hidden onChange={handleImportBundle} />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="fd-inspector-stack">
                  <div className="fd-row">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Align left"
                      onClick={() => commitDoc(alignLayers(doc, selectedIds, "left"))}
                    >
                      <AlignLeft size={14} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Align center"
                      onClick={() => commitDoc(alignLayers(doc, selectedIds, "centerX"))}
                    >
                      <AlignCenter size={14} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Align right"
                      onClick={() => commitDoc(alignLayers(doc, selectedIds, "right"))}
                    >
                      <AlignRight size={14} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Bring forward"
                      onClick={() => commitDoc(reorderLayer(doc, selectedLayer.id, "up"))}
                    >
                      <ArrowUp size={14} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Send backward"
                      onClick={() => commitDoc(reorderLayer(doc, selectedLayer.id, "down"))}
                    >
                      <ArrowDown size={14} />
                    </Button>
                    {selectedIds.length >= 3 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => commitDoc(distributeLayers(doc, selectedIds, "horizontal"))}
                      >
                        Distribute
                      </Button>
                    )}
                  </div>

                  <div className="fd-field-grid">
                    <label className="fd-field">
                      <span>X (mm)</span>
                      <input
                        className="ui-input"
                        type="number"
                        step="0.5"
                        value={selectedLayer.xMm}
                        onChange={(e) => commitDoc(updateLayer(doc, selectedLayer.id, { xMm: Number(e.target.value) }))}
                      />
                    </label>
                    <label className="fd-field">
                      <span>Y (mm)</span>
                      <input
                        className="ui-input"
                        type="number"
                        step="0.5"
                        value={selectedLayer.yMm}
                        onChange={(e) => commitDoc(updateLayer(doc, selectedLayer.id, { yMm: Number(e.target.value) }))}
                      />
                    </label>
                    <label className="fd-field">
                      <span>W (mm)</span>
                      <input
                        className="ui-input"
                        type="number"
                        step="0.5"
                        min={1}
                        value={selectedLayer.widthMm}
                        onChange={(e) =>
                          commitDoc(updateLayer(doc, selectedLayer.id, { widthMm: Number(e.target.value) }))
                        }
                      />
                    </label>
                    <label className="fd-field">
                      <span>H (mm)</span>
                      <input
                        className="ui-input"
                        type="number"
                        step="0.5"
                        min={1}
                        value={selectedLayer.heightMm}
                        onChange={(e) =>
                          commitDoc(updateLayer(doc, selectedLayer.id, { heightMm: Number(e.target.value) }))
                        }
                      />
                    </label>
                    <label className="fd-field">
                      <span>Rotate (°)</span>
                      <input
                        className="ui-input"
                        type="number"
                        value={selectedLayer.rotationDeg || 0}
                        onChange={(e) =>
                          commitDoc(updateLayer(doc, selectedLayer.id, { rotationDeg: Number(e.target.value) || 0 }))
                        }
                      />
                    </label>
                    <label className="fd-field">
                      <span>Opacity</span>
                      <input
                        className="ui-input"
                        type="number"
                        step="0.1"
                        min={0}
                        max={1}
                        value={selectedLayer.opacity ?? 1}
                        onChange={(e) =>
                          commitDoc(updateLayer(doc, selectedLayer.id, { opacity: Number(e.target.value) }))
                        }
                      />
                    </label>
                  </div>

                  {(selectedLayer.type === "text" || selectedLayer.type === "variable") && (
                    <>
                      <label className="fd-field">
                        <span>Text (supports Unicode / नेपाली &amp; &#123;&#123;tokens&#125;&#125;)</span>
                        <textarea
                          className="ui-textarea"
                          rows={2}
                          value={selectedLayer.text || ""}
                          onChange={(e) => commitDoc(updateLayer(doc, selectedLayer.id, { text: e.target.value }))}
                        />
                      </label>
                      <div className="fd-field-grid">
                        <label className="fd-field">
                          <span>Size (pt)</span>
                          <input
                            className="ui-input"
                            type="number"
                            min={4}
                            max={72}
                            value={selectedLayer.fontSizePt || 9}
                            onChange={(e) =>
                              commitDoc(updateLayer(doc, selectedLayer.id, { fontSizePt: Number(e.target.value) || 9 }))
                            }
                          />
                        </label>
                        <label className="fd-field">
                          <span>Color</span>
                          <input
                            className="ui-input"
                            type="color"
                            value={selectedLayer.color || "#111827"}
                            onChange={(e) => commitDoc(updateLayer(doc, selectedLayer.id, { color: e.target.value }))}
                          />
                        </label>
                      </div>
                    </>
                  )}

                  {selectedLayer.type === "shape" && (
                    <div className="fd-field-grid">
                      <label className="fd-field">
                        <span>Shape</span>
                        <select
                          className="ui-select"
                          value={selectedLayer.shapeKind}
                          onChange={(e) => commitDoc(updateLayer(doc, selectedLayer.id, { shapeKind: e.target.value }))}
                        >
                          {SHAPE_KINDS.map((k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="fd-field">
                        <span>Fill</span>
                        <input
                          className="ui-input"
                          type="color"
                          value={selectedLayer.fill === "none" ? "#FFFFFF" : selectedLayer.fill || "#F3F4F6"}
                          onChange={(e) => commitDoc(updateLayer(doc, selectedLayer.id, { fill: e.target.value }))}
                        />
                      </label>
                      <label className="fd-field">
                        <span>Stroke</span>
                        <input
                          className="ui-input"
                          type="color"
                          value={selectedLayer.stroke === "none" ? "#111827" : selectedLayer.stroke || "#111827"}
                          onChange={(e) => commitDoc(updateLayer(doc, selectedLayer.id, { stroke: e.target.value }))}
                        />
                      </label>
                      <label className="fd-field">
                        <span>Stroke (mm)</span>
                        <input
                          className="ui-input"
                          type="number"
                          step="0.1"
                          min={0}
                          max={5}
                          value={selectedLayer.strokeWidthMm ?? 0.4}
                          onChange={(e) =>
                            commitDoc(
                              updateLayer(doc, selectedLayer.id, { strokeWidthMm: Number(e.target.value) || 0 })
                            )
                          }
                        />
                      </label>
                    </div>
                  )}

                  {selectedLayer.type === "path" && (
                    <>
                      <label className="fd-field">
                        <span>SVG Path Data</span>
                        <textarea
                          className="ui-textarea"
                          rows={2}
                          value={selectedLayer.pathData || ""}
                          onChange={(e) => commitDoc(updateLayer(doc, selectedLayer.id, { pathData: e.target.value }))}
                        />
                      </label>
                      <label className="ui-check">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedLayer.isCutContour)}
                          onChange={(e) =>
                            commitDoc(updateLayer(doc, selectedLayer.id, { isCutContour: e.target.checked }))
                          }
                        />
                        <span>Separate Cut Contour Layer</span>
                      </label>
                    </>
                  )}

                  {(selectedLayer.type === "qr" || selectedLayer.type === "barcode") && (
                    <label className="fd-field">
                      <span>Code payload</span>
                      <input
                        className="ui-input"
                        type="text"
                        value={selectedLayer.payload || ""}
                        onChange={(e) => commitDoc(updateLayer(doc, selectedLayer.id, { payload: e.target.value }))}
                      />
                    </label>
                  )}

                  <div className="fd-row">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const res = duplicateLayers(doc, selectedIds);
                        commitDoc(res.doc);
                        setSelectedIds(res.createdIds);
                      }}
                    >
                      <Copy size={14} aria-hidden="true" />
                      <span>Duplicate</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        commitDoc(deleteLayers(doc, selectedIds));
                        setSelectedIds([]);
                      }}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      <span>Delete</span>
                    </Button>
                  </div>
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {subtab === "templates" && (
        <div className="fd-grid-page" data-testid="free-design-templates">
          <div className="fd-row" style={{ flexWrap: "wrap" }}>
            {TEMPLATE_FAMILIES.map((fam) => (
              <button
                key={fam}
                type="button"
                className="ui-chip"
                aria-pressed={tplFamily === fam}
                onClick={() => setTplFamily(fam)}
              >
                {fam}
              </button>
            ))}
          </div>
          <div className="fd-card-grid">
            {BUILT_IN_FREE_TEMPLATES.filter((t) => tplFamily === "All" || t.family === tplFamily).map((tpl) => (
              <div key={tpl.id} className="ui-card fd-template-card">
                <div className="fd-thumb-box">
                  <FreeDesignCanvas
                    doc={tpl.doc}
                    scale={2.2}
                    showRulers={false}
                    showGuides={false}
                    readOnly
                    logoUri={settings?.customLogo || undefined}
                  />
                </div>
                <div className="fd-card-meta">
                  <strong>{tpl.name}</strong>
                  <span className="ui-help">
                    {tpl.family} · {tpl.doc.widthMm}×{tpl.doc.heightMm} mm
                  </span>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      const copy = instantiateTemplate(tpl);
                      setHistory(createHistoryStack(copy));
                      setSelectedIds([]);
                      setSubtab("canvas");
                      onNotify?.(`Created independent project from "${tpl.name}".`);
                    }}
                  >
                    Use template
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subtab === "designs" && (
        <div className="fd-grid-page" data-testid="free-design-projects">
          <div className="fd-row" style={{ flexWrap: "wrap" }}>
            <input
              className="ui-input"
              style={{ maxWidth: 280 }}
              placeholder="Search saved designs..."
              aria-label="Search saved designs"
              value={designSearch}
              onChange={(e) => setDesignSearch(e.target.value)}
            />
            <button
              type="button"
              className="ui-chip"
              aria-pressed={onlyFavourites}
              onClick={() => setOnlyFavourites((v) => !v)}
            >
              Favourites
            </button>
            <button
              type="button"
              className="ui-chip"
              aria-pressed={showArchived}
              onClick={() => setShowArchived((v) => !v)}
            >
              Archived
            </button>
          </div>
          <div className="fd-card-grid">
            {filteredProjects.map((p) => (
              <div key={p.id} className="ui-card fd-template-card">
                <div className="fd-thumb-box">
                  <FreeDesignCanvas
                    doc={p}
                    scale={2.2}
                    showRulers={false}
                    showGuides={false}
                    readOnly
                    logoUri={settings?.customLogo || undefined}
                  />
                </div>
                <div className="fd-card-meta">
                  <strong>{p.name}</strong>
                  <span className="ui-help">
                    {p.widthMm}×{p.heightMm} mm · rev {p.revision || 1}
                  </span>
                  <div className="fd-row" style={{ flexWrap: "wrap" }}>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setHistory(createHistoryStack(p));
                        setSelectedIds([]);
                        setSubtab("canvas");
                      }}
                    >
                      <FolderOpen size={14} aria-hidden="true" />
                      <span>Open</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Favourite ${p.name}`}
                      onClick={() => {
                        const next = projects.map((item) =>
                          item.id === p.id ? { ...item, favourite: !item.favourite } : item
                        );
                        setProjects(next);
                        saveFreeProjects(next);
                      }}
                    >
                      <Star size={14} fill={p.favourite ? "currentColor" : "none"} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Duplicate ${p.name}`}
                      onClick={() => {
                        const copy = duplicateProject(p);
                        const next = [copy, ...projects];
                        setProjects(next);
                        saveFreeProjects(next);
                      }}
                    >
                      <Copy size={14} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={p.archived ? `Restore ${p.name}` : `Archive ${p.name}`}
                      onClick={() => {
                        const next = projects.map((item) =>
                          item.id === p.id ? { ...item, archived: !item.archived } : item
                        );
                        setProjects(next);
                        saveFreeProjects(next);
                      }}
                    >
                      <Archive size={14} />
                    </Button>
                    {confirmDeleteId === p.id ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          const next = projects.filter((item) => item.id !== p.id);
                          setProjects(next);
                          saveFreeProjects(next);
                          setConfirmDeleteId(null);
                        }}
                      >
                        Confirm delete
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete ${p.name}`}
                        onClick={() => setConfirmDeleteId(p.id)}
                      >
                        <Trash2 size={14} />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {filteredProjects.length === 0 && <p className="ui-help">No saved designs match this filter yet.</p>}
          </div>

          {assets.length > 0 && (
            <div className="fd-assets-footer">
              <h3 className="fd-heading">Local Asset Library ({assets.length})</h3>
              <div className="fd-row" style={{ flexWrap: "wrap" }}>
                {assets.map((a) => {
                  const refs = findAssetReferences(a.id, projects);
                  return (
                    <span key={a.id} className="ui-chip">
                      {a.name} ({refs.length} ref{refs.length === 1 ? "" : "s"})
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {subtab === "batch" && (
        <div className="fd-grid-page" data-testid="free-design-batch">
          <p className="ui-help">
            Detected tokens in "{doc.name}":{" "}
            {docTokens.length
              ? docTokens.map((t) => `{{${t}}}`).join(", ")
              : "None yet (insert a Variable or use {{sku}} in text/QR)."}
          </p>
          <div className="fd-batch-split">
            <div className="ui-card fd-batch-card">
              <h3 className="fd-heading">CSV Variable Batch</h3>
              <textarea
                className="ui-textarea"
                rows={6}
                value={batchCsv}
                onChange={(e) => setBatchCsv(e.target.value)}
                aria-label="CSV batch data"
              />
              <div className="fd-row" style={{ flexWrap: "wrap" }}>
                <span className="ui-help">
                  Valid rows: <strong>{parsedBatch.validRows.length}</strong> · Rejected:{" "}
                  <strong>{parsedBatch.rejectedRows.length}</strong>
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={parsedBatch.validRows.length === 0}
                  onClick={() => {
                    setPreviewRow(findLongestRowSample(parsedBatch.validRows));
                    setSubtab("canvas");
                  }}
                >
                  Preview longest values
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={parsedBatch.validRows.length === 0}
                  onClick={() => handleQueueBatchRows(parsedBatch.validRows)}
                >
                  Queue {parsedBatch.validRows.length} valid rows
                </Button>
              </div>
            </div>

            <div className="ui-card fd-batch-card">
              <h3 className="fd-heading">Location / Number Sequence</h3>
              <div className="fd-field-grid">
                <label className="fd-field">
                  <span>Prefix</span>
                  <input className="ui-input" value={seqPrefix} onChange={(e) => setSeqPrefix(e.target.value)} />
                </label>
                <label className="fd-field">
                  <span>Start</span>
                  <input
                    className="ui-input"
                    type="number"
                    value={seqStart}
                    onChange={(e) => setSeqStart(Number(e.target.value))}
                  />
                </label>
                <label className="fd-field">
                  <span>End</span>
                  <input
                    className="ui-input"
                    type="number"
                    value={seqEnd}
                    onChange={(e) => setSeqEnd(Number(e.target.value))}
                  />
                </label>
                <label className="fd-field">
                  <span>Zero pad</span>
                  <input
                    className="ui-input"
                    type="number"
                    min={0}
                    max={6}
                    value={seqPad}
                    onChange={(e) => setSeqPad(Number(e.target.value))}
                  />
                </label>
                <label className="fd-field">
                  <span>Copies each</span>
                  <input
                    className="ui-input"
                    type="number"
                    min={1}
                    max={100}
                    value={seqCopies}
                    onChange={(e) => setSeqCopies(Number(e.target.value))}
                  />
                </label>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() =>
                  handleQueueBatchRows(
                    generateSequenceRows({
                      prefix: seqPrefix,
                      start: seqStart,
                      end: seqEnd,
                      pad: seqPad,
                      copies: seqCopies,
                    })
                  )
                }
              >
                Queue sequence ({Math.max(0, seqEnd - seqStart + 1)} labels)
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

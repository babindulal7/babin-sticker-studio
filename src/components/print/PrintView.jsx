import React, { useState, useRef, useMemo } from "react";
import {
  Trash2,
  Scissors,
  Minus,
  Plus,
  X,
  Printer,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Download,
  FlaskConical,
} from "lucide-react";
import {
  C,
  TEMPLATES,
  resolveTemplateId,
  makeSequencedSku,
  blackOnThermal,
} from "../../config/tokens.js";
import { StickerRender } from "../sticker/StickerRender.jsx";
import { PlacedSticker } from "./PlacedSticker.jsx";
import { CutterMarks } from "./CutterMarks.jsx";
import { packSheets } from "../../utils/sheetPacking.js";
import { validateOsQueue } from "../../utils/osUnitImport.js";
import {
  ORIGIN_CORNERS,
  CUT_MARGIN_MM,
  CUT_BLEED_MM,
  CUT_GAP_MM,
  cutterKeepClear,
  buildSheetHpgl,
  buildSheetCutSvg,
  buildAlignmentTestHpgl,
  downloadTextFile,
} from "../../utils/cutterUtils.js";

// One label of each size, for a test print: check sizes, scanning and cutting before real stock.
const TEST_LABELS = [
  ["t1", "light"], ["t1l", "light"], ["t2", "light"], ["t2x", "light"], ["t2l", "light"],
  ["t2m", "light"], ["t3", "light"], ["t4", "light"], ["tc", "light"], ["t2x", "dark"], ["t2x", "warning"],
];

const readPref = (key, fallback) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};
const writePref = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* preference only */
  }
};
import {
  buildPrintDocumentHtml,
  executePrintHtml,
  getPaperDimensions,
  reservePrintWindow,
  rollPageName,
} from "../../utils/printUtils.js";

const cutterButton = {
  padding: "6px 8px",
  background: "var(--control)",
  border: `1px solid ${C.border}`,
  borderRadius: 5,
  color: C.white,
  fontSize: 11,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 5,
};

export function PrintView({
  queue,
  setQueue,
  showToast,
  isMobile,
  isPhone,
  settings,
}) {
  const [paperSize, setPaperSize] = useState(() => settings?.paperSize || "A4"); // "A4" | "Letter" | "Roll"
  const [themeOverride, setThemeOverride] = useState("auto"); // "auto" | "dark" | "light" | "warning"
  const [codeOverride, setCodeOverride] = useState("auto"); // "auto" | "qr" | "barcode" | "none"
  const [showCutMarks, setShowCutMarks] = useState(false);
  const [sheetGap, setSheetGap] = useState(1.5); // mm
  const [sheetMargin, setSheetMargin] = useState(5); // mm
  const [previewPage, setPreviewPage] = useState(0);
  const [previewZoom, setPreviewZoom] = useState(0.7);
  // Vinyl cutter sheets: registration marks, bleed and cut files
  const [cutterMode, setCutterModeState] = useState(() => readPref("babin_cutter_mode", "off") === "on");
  const [cutterCorner, setCutterCornerState] = useState(() => {
    const saved = readPref("babin_cutter_origin", "bottom-right");
    return ORIGIN_CORNERS[saved] ? saved : "bottom-right";
  });
  const setCutterMode = (on) => {
    setCutterModeState(on);
    writePref("babin_cutter_mode", on ? "on" : "off");
  };
  const setCutterCorner = (corner) => {
    setCutterCornerState(corner);
    writePref("babin_cutter_origin", corner);
  };

  const printRef = useRef(null);

  // Expand queue items with sequenced SKUs
  const stickerList = useMemo(() => {
    return queue.flatMap((entry) => {
      const count = Math.max(1, parseInt(entry.qty, 10) || 1);
      const seqConfig = entry.sequenceConfig || { enabled: false };
      return Array.from({ length: count }, (_, idx) => ({
        ...entry,
        item: {
          ...entry.item,
          sku: makeSequencedSku(entry.item?.sku, seqConfig, idx),
        },
        _uniqueId: `${entry.item?.sku || "item"}-${idx}-${Math.random()}`,
      }));
    });
  }, [queue]);

  // Paper Dimensions
  const paperDims = useMemo(() => {
    return getPaperDimensions(paperSize, stickerList[0]?.templateId);
  }, [paperSize, stickerList]);


  // 2D Bin Packing for Sheet mode (A4/Letter)
  const previewPages = useMemo(() => {
    if (paperSize === "Roll") {
      // In Roll Mode, each sticker gets its own dedicated single page
      return stickerList.map((entry) => ({
        items: [
          {
            entry,
            t: TEMPLATES[resolveTemplateId(entry.templateId)] || TEMPLATES.t3,
            x: 0,
            y: 0,
            w: (TEMPLATES[resolveTemplateId(entry.templateId)] || TEMPLATES.t3).w,
            h: (TEMPLATES[resolveTemplateId(entry.templateId)] || TEMPLATES.t3).h,
            rotated: false,
          },
        ],
      }));
    }

    // A4 / Letter: pack as many labels per sheet as fit, turning some 90 degrees when that
    // saves paper. Cutter sheets keep the four marks and the ruler clear, and space the
    // labels so each coloured label can print a little past its cut line.
    const cutting = cutterMode;
    const { pages } = packSheets(
      stickerList.map((entry) => {
        const templateId = resolveTemplateId(entry.templateId);
        const t = TEMPLATES[templateId] || TEMPLATES.t3;
        return { entry, t, w: t.w, h: t.h };
      }),
      {
        pageW: paperDims.w,
        pageH: paperDims.h,
        margin: cutting ? CUT_MARGIN_MM : sheetMargin,
        gap: cutting ? Math.max(CUT_GAP_MM, sheetGap) : sheetGap,
        keepClear: cutting ? cutterKeepClear(paperDims.w, paperDims.h) : [],
        allowRotate: true,
      }
    );
    return pages.map((page) => ({
      items: page.items.map((pl) => ({ ...pl, entry: pl.item.entry, t: pl.item.t })),
    }));
  }, [stickerList, paperSize, paperDims, sheetMargin, sheetGap, cutterMode]);

  // Compare the final geometry against the requested label count, and protect OS tags
  // even when the queue was restored from a local backup or contains legacy rows.
  const preflightError = useMemo(() => {
    try {
      validateOsQueue(queue, stickerList);
      const placed = previewPages.reduce((n, page) => n + page.items.length, 0);
      if (placed !== stickerList.length) return "Some labels cannot fit the selected media. Adjust layout before printing or cutting.";
      return "";
    } catch (error) {
      return error.message || "Invalid OS label queue.";
    }
  }, [queue, stickerList, previewPages]);

  const totalPages = Math.max(1, previewPages.length);
  const activePageIdx = Math.min(previewPage, totalPages - 1);
  const currentPage = previewPages[activePageIdx];

  // One placed label on a sheet, in px (k = px per mm).
  const renderPlaced = (placed, key, k) => (
    <PlacedSticker
      key={key}
      placed={placed}
      k={k}
      bleed={cutterMode ? CUT_BLEED_MM : 0}
      entry={placed.entry}
      theme={themeOverride !== "auto" ? themeOverride : placed.entry.options?.theme || "light"}
      codeType={codeOverride !== "auto" ? codeOverride : placed.entry.options?.codeType || "qr"}
      logoPlacement={placed.entry.options?.logoPlacement || settings?.logoPlacement || "left"}
      fontScale={placed.entry.options?.fontScale || settings?.fontScale || "standard"}
      showCutMarks={showCutMarks && !cutterMode}
      outline={!cutterMode}
      settings={settings}
    />
  );

  const cutPages = () =>
    previewPages.map((page) => ({
      items: page.items.map((pl) => ({ x: pl.x, y: pl.y, w: pl.w, h: pl.h, templateId: pl.t.id, labelH: pl.t.h })),
    }));
  const downloadCutFiles = (kind) => {
    if (preflightError) { showToast(preflightError, "error"); return; }
    const pages = cutPages();
    if (!pages.length || !pages[0].items.length) {
      showToast("Add stickers to the queue first.", "error");
      return;
    }
    const opts = { pageW: paperDims.w, pageH: paperDims.h, corner: cutterCorner };
    pages.forEach((page, i) => {
      const name = `babin-cut-sheet-${i + 1}-of-${pages.length}`;
      if (kind === "svg") downloadTextFile(`${name}.svg`, buildSheetCutSvg(page, opts), "image/svg+xml");
      else downloadTextFile(`${name}.plt`, buildSheetHpgl(page, opts), "application/octet-stream");
    });
    showToast(`${pages.length} cut ${pages.length === 1 ? "file" : "files"} saved, one per sheet`);
  };
  const addTestLabels = () => {
    setQueue([
      ...queue,
      ...TEST_LABELS.map(([templateId, theme]) => {
        const t = TEMPLATES[templateId];
        return {
          templateId,
          qty: 1,
          item: { sku: `TEST-${t.w}X${t.h}`, name: `Test label ${t.size}`, category: "Camera" },
          options: { theme, codeType: "qr" },
        };
      }),
    ]);
    showToast("Test labels added: one of each size, plus a black and a yellow 51 x 25");
  };

  // Print function
  const handlePrint = async () => {
    if (preflightError) { showToast(preflightError, "error"); return; }
    if (stickerList.length === 0) {
      showToast("Print queue is empty. Add stickers from Designer or Library first.", "error");
      return;
    }

    if (!printRef.current) {
      showToast("Print contents not ready yet, please wait a moment.", "error");
      return;
    }

    const reservedWin = reservePrintWindow();
    const isElectron = Boolean(typeof window !== "undefined" && window.desktopPrint?.isElectron);

    const html = buildPrintDocumentHtml({
      contentHtml: printRef.current.innerHTML,
      paperSize,
      paperDims,
      sheetMargin,
      title: `Print Stickers - ${settings?.brand || "Babin Rentals"} (${stickerList.length} Labels)`,
      brandName: settings?.brand || "Babin Rentals",
      autoClose: true,
      suppressWindowPrint: isElectron,
      rollTemplateIds: stickerList.map((entry) => entry.templateId),
    });

    const res = await executePrintHtml(
      html,
      `Print Stickers - ${settings?.brand || "Babin Rentals"}`,
      reservedWin
    );

    if (!res.ok) {
      showToast(res.error || "Failed to launch print dialog", "error");
    } else if (res.cancelled) {
      showToast("Print cancelled");
    }
  };

  return (
    <div style={{ flex: 1, display: "flex", overflow: "hidden", background: C.bg }}>
      {/* Left: Queue Table & Settings (Width: 420px) */}
      <div
        style={{
          width: isMobile ? "100%" : 420,
          borderRight: `1px solid ${C.border}`,
          background: "var(--surface)",
          display: "flex",
          flexDirection: "column",
          flexShrink: 0,
        }}
      >
        {/* Queue Header */}
        <div
          style={{
            padding: "14px 16px",
            borderBottom: `1px solid ${C.border}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: C.white }}>
              Print Queue ({stickerList.length} Labels)
            </div>
            <div style={{ fontSize: 11, color: C.muted }}>
              {queue.length} equipment entries queued
            </div>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
          <button
            onClick={addTestLabels}
            title="Add one label of each size to check printing, scanning and cutting"
            style={{
              background: "none",
              border: `1px solid ${C.border}`,
              color: C.muted,
              padding: "4px 8px",
              borderRadius: 4,
              fontSize: 11,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            <FlaskConical size={12} />
            Test labels
          </button>
          {queue.length > 0 && (
            <button
              onClick={() => {
                if (window.confirm("Clear all items from the print queue?")) {
                  setQueue([]);
                  showToast("Print queue cleared");
                }
              }}
              style={{
                background: "none",
                border: `1px solid ${C.border}`,
                color: C.muted,
                padding: "4px 8px",
                borderRadius: 4,
                fontSize: 11,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <Trash2 size={12} />
              Clear All
            </button>
          )}
          </div>
        </div>

        {/* Paper & Layout Options */}
        <div
          style={{
            padding: 12,
            background: "var(--surface2)",
            borderBottom: `1px solid ${C.border}`,
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 8,
          }}
        >
          <div>
            <label style={{ display: "block", fontSize: 10, fontWeight: 700, color: C.muted, textTransform: "uppercase", marginBottom: 3 }}>
              Paper Format
            </label>
            <select
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value)}
              style={{
                width: "100%",
                padding: "6px 8px",
                background: "var(--control)",
                border: `1px solid ${C.border}`,
                borderRadius: 5,
                color: C.white,
                fontSize: 11,
                outline: "none",
              }}
            >
              <option value="A4">A4 Sheet (Sheet Packing)</option>
              <option value="Letter">US Letter Sheet</option>
              <option value="Roll">Thermal Roll (1 Label/Page)</option>
            </select>
          </div>

          <div>
            <label style={{ display: "block", fontSize: 10, fontWeight: 700, color: C.muted, textTransform: "uppercase", marginBottom: 3 }}>
              Visual Theme Override
            </label>
            <select
              value={themeOverride}
              onChange={(e) => setThemeOverride(e.target.value)}
              style={{
                width: "100%",
                padding: "6px 8px",
                background: "var(--control)",
                border: `1px solid ${C.border}`,
                borderRadius: 5,
                color: C.white,
                fontSize: 11,
                outline: "none",
              }}
            >
              <option value="auto">Per-item Theme</option>
              <option value="dark">Force Black</option>
              <option value="light">Force White</option>
              <option value="warning">Force Yellow (hazard)</option>
            </select>
          </div>

          {blackOnThermal(paperSize, themeOverride !== "auto" ? [themeOverride] : queue.map((e) => e.options?.theme || "light")) && (
            <div role="alert" style={{ fontSize: 11, lineHeight: 1.4, padding: "6px 8px", borderRadius: 5, border: `1px solid ${C.border}`, color: C.white }}>
              <strong>Black stickers: print on the A4 printer.</strong> A thermal roll prints a full black fill patchy and wears the print head.
            </div>
          )}

          {paperSize !== "Roll" && (
            <>
              <div>
                <label style={{ display: "block", fontSize: 10, fontWeight: 700, color: C.muted, textTransform: "uppercase", marginBottom: 3 }}>
                  Sticker Gap: {sheetGap} mm
                </label>
                <input
                  type="range"
                  min="0"
                  max="5"
                  step="0.5"
                  value={sheetGap}
                  onChange={(e) => setSheetGap(parseFloat(e.target.value))}
                  style={{ width: "100%" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: 10, fontWeight: 700, color: C.muted, textTransform: "uppercase", marginBottom: 3 }}>
                  Crop Cut Marks
                </label>
                <button
                  onClick={() => setShowCutMarks(!showCutMarks)}
                  style={{
                    width: "100%",
                    padding: "6px 8px",
                    background: showCutMarks ? "var(--tint-blue)" : "var(--control)",
                    border: `1px solid ${showCutMarks ? C.cyan : C.border}`,
                    borderRadius: 5,
                    color: showCutMarks ? C.cyan : C.muted,
                    fontSize: 11,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 5,
                  }}
                >
                  <Scissors size={12} />
                  {showCutMarks ? "Cut Guides ON" : "Cut Guides OFF"}
                </button>
              </div>

              <div style={{ gridColumn: "1 / -1", display: "grid", gap: 6, paddingTop: 4, borderTop: `1px solid ${C.border}` }}>
                <button
                  onClick={() => setCutterMode(!cutterMode)}
                  aria-pressed={cutterMode}
                  style={{
                    width: "100%",
                    padding: "7px 8px",
                    background: cutterMode ? "var(--tint-blue)" : "var(--control)",
                    border: `1px solid ${cutterMode ? C.cyan : C.border}`,
                    borderRadius: 5,
                    color: cutterMode ? C.cyan : C.white,
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                  }}
                >
                  <Scissors size={12} />
                  {cutterMode ? "Vinyl cutter sheet: marks ON" : "Vinyl cutter sheet: marks OFF"}
                </button>

                {cutterMode && (
                  <>
                    <label style={{ fontSize: 10, fontWeight: 700, color: C.muted, textTransform: "uppercase" }} htmlFor="cutter-origin">
                      Cutter origin mark
                    </label>
                    <select
                      id="cutter-origin"
                      value={cutterCorner}
                      onChange={(e) => setCutterCorner(e.target.value)}
                      style={{ width: "100%", padding: "6px 8px", background: "var(--control)", border: `1px solid ${C.border}`, borderRadius: 5, color: C.white, fontSize: 11, outline: "none" }}
                    >
                      {Object.entries(ORIGIN_CORNERS).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                      <button onClick={() => downloadCutFiles("plt")} style={cutterButton}>
                        <Download size={12} /> Cut file (.plt)
                      </button>
                      <button onClick={() => downloadCutFiles("svg")} style={cutterButton}>
                        <Download size={12} /> Cut file (.svg)
                      </button>
                      <button
                        onClick={() => downloadTextFile("babin-cutter-alignment-test.plt", buildAlignmentTestHpgl(), "application/octet-stream")}
                        style={{ ...cutterButton, gridColumn: "1 / -1" }}
                      >
                        <Download size={12} /> Alignment test (.plt)
                      </button>
                    </div>
                    <details style={{ fontSize: 11, lineHeight: 1.45, color: C.muted }}>
                      <summary style={{ cursor: "pointer", color: C.white, fontWeight: 700 }}>How to print and cut</summary>
                      <ol style={{ margin: "6px 0 0 16px", padding: 0 }}>
                        <li>Print the sheet at 100% (Actual size, no scaling). The ruler at the bottom must measure 100 mm.</li>
                        <li>Load the sheet straight, with the edge named in the origin setting going in first.</li>
                        <li>On the cutter, press Pause, move the blade with the arrow keys until its tip sits on the centre of the ORIGIN mark, and set the origin.</li>
                        <li>First time only: send the alignment test with low force. Its two short cuts should lie on the X and Y arms of the ORIGIN mark. If not, change the origin setting.</li>
                        <li>Press Test on a spare corner to set the force so the blade cuts the sticker but not the backing, then send the cut file for that sheet.</li>
                      </ol>
                    </details>
                  </>
                )}
              </div>
            </>
          )}
        </div>

        {/* Queued Items List */}
        <div style={{ flex: 1, overflowY: "auto", padding: 8 }}>
          {queue.length === 0 ? (
            <div style={{ padding: 40, textAlign: "center", color: C.muted, fontSize: 12 }}>
              Your print queue is empty.
              <br />
              <br />
              Go to <strong>Library</strong> or <strong>Designer</strong> to add stickers here.
            </div>
          ) : (
            queue.map((entry, idx) => {
              const t = TEMPLATES[resolveTemplateId(entry.templateId)] || TEMPLATES.t3;
              return (
                <div
                  key={idx}
                  style={{
                    padding: "10px 12px",
                    background: "var(--surface2)",
                    border: `1px solid ${C.border}`,
                    borderRadius: 8,
                    marginBottom: 6,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: C.white, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {entry.item?.name}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3 }}>
                      <span style={{ fontSize: 11, fontFamily: "'BR Inter', sans-serif", color: C.yellow }}>
                        {entry.item?.sku}
                      </span>
                      <span style={{ fontSize: 10, color: C.muted }}>• {t.name} ({t.size})</span>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                    {/* Quantity controls */}
                    <div style={{ display: "flex", alignItems: "center" }}>
                      <button
                        onClick={() => {
                          const qty = parseInt(entry.qty, 10) || 1;
                          if (qty > 1) {
                            setQueue(queue.map((q, i) => (i === idx ? { ...q, qty: qty - 1 } : q)));
                          } else {
                            setQueue(queue.filter((_, i) => i !== idx));
                          }
                        }}
                        style={{
                          padding: "3px 6px",
                          background: "var(--control2)",
                          border: `1px solid ${C.border}`,
                          color: C.white,
                          borderRadius: "4px 0 0 4px",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                        }}
                        title="Decrease quantity"
                      >
                        <Minus size={11} />
                      </button>
                      <span style={{ padding: "2px 8px", background: "var(--control)", borderTop: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}`, fontSize: 11, color: C.white, fontWeight: 700 }}>
                        {parseInt(entry.qty, 10) || 1}
                      </span>
                      <button
                        onClick={() => {
                          const qty = parseInt(entry.qty, 10) || 1;
                          setQueue(queue.map((q, i) => (i === idx ? { ...q, qty: qty + 1 } : q)));
                        }}
                        style={{
                          padding: "3px 6px",
                          background: "var(--control2)",
                          border: `1px solid ${C.border}`,
                          color: C.white,
                          borderRadius: "0 4px 4px 0",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                        }}
                        disabled={Boolean(entry.item?.osUnitId)}
                        title={entry.item?.osUnitId ? "OS unit: remove and reimport for a deliberate reprint" : "Increase quantity"}
                      >
                        <Plus size={11} />
                      </button>
                    </div>

                    <button
                      onClick={() => setQueue(queue.filter((_, i) => i !== idx))}
                      style={{ background: "none", border: "none", color: C.muted, cursor: "pointer", display: "flex", alignItems: "center", padding: 3 }}
                      title="Remove from queue"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Print Button Footer */}
        <div style={{ padding: 14, borderTop: `1px solid ${C.border}`, background: "var(--surface)" }}>
          {preflightError && <div role="alert" style={{ color: C.white, marginBottom: 8 }}>{preflightError}</div>}
          <button
            onClick={handlePrint}
            disabled={stickerList.length === 0 || Boolean(preflightError)}
            style={{
              width: "100%",
              padding: "12px",
              background: stickerList.length > 0 ? C.red : "var(--control2)",
              border: "none",
              borderRadius: 8,
              color: "#FFFFFF",
              fontSize: 14,
              fontWeight: 800,
              cursor: stickerList.length > 0 ? "pointer" : "not-allowed",
              boxShadow: stickerList.length > 0 ? "0 4px 14px rgba(215,25,32,0.4)" : "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            }}
          >
            <Printer size={16} /> Print {stickerList.length} Stickers ({totalPages} {paperSize === "Roll" ? "Labels" : "Pages"})
          </button>
        </div>
      </div>

      {/* Right: Print Sheet & Roll Visual Preview */}
      {!isMobile && (
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            background: "var(--canvas)",
            overflow: "hidden",
          }}
        >
          {/* Top Pagination & Zoom controls */}
          <div
            style={{
              padding: "10px 16px",
              borderBottom: `1px solid ${C.border}`,
              background: "var(--surface)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 12, color: C.muted }}>
                {paperSize === "Roll" ? `Label ${activePageIdx + 1} of ${totalPages}` : `Page ${activePageIdx + 1} of ${totalPages}`}
              </span>
              <div style={{ display: "flex", gap: 4 }}>
                <button
                  onClick={() => setPreviewPage((p) => Math.max(0, p - 1))}
                  disabled={activePageIdx === 0}
                  style={{
                    padding: "4px 8px",
                    background: "var(--control)",
                    border: `1px solid ${C.border}`,
                    color: activePageIdx === 0 ? "var(--disabled)" : C.white,
                    borderRadius: 4,
                    fontSize: 11,
                    cursor: activePageIdx === 0 ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                  }}
                  title="Previous page"
                >
                  <ChevronLeft size={13} />
                </button>
                <button
                  onClick={() => setPreviewPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={activePageIdx >= totalPages - 1}
                  style={{
                    padding: "4px 8px",
                    background: "var(--control)",
                    border: `1px solid ${C.border}`,
                    color: activePageIdx >= totalPages - 1 ? "var(--disabled)" : C.white,
                    borderRadius: 4,
                    fontSize: 11,
                    cursor: activePageIdx >= totalPages - 1 ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                  }}
                  title="Next page"
                >
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                onClick={() => setPreviewZoom((z) => Math.max(0.6, z - 0.15))}
                style={{ padding: "4px 8px", background: "var(--control)", border: `1px solid ${C.border}`, color: C.white, borderRadius: 4, cursor: "pointer", display: "flex", alignItems: "center" }}
                title="Zoom out"
              >
                <ZoomOut size={13} />
              </button>
              <span style={{ fontSize: 11, color: C.muted }}>{Math.round(previewZoom * 100)}%</span>
              <button
                onClick={() => setPreviewZoom((z) => Math.min(2.0, z + 0.15))}
                style={{ padding: "4px 8px", background: "var(--control)", border: `1px solid ${C.border}`, color: C.white, borderRadius: 4, cursor: "pointer", display: "flex", alignItems: "center" }}
                title="Zoom in"
              >
                <ZoomIn size={13} />
              </button>
            </div>
          </div>

          {/* Visual Sheet Canvas */}
          <div
            style={{
              flex: 1,
              overflow: "auto",
              padding: 30,
              display: "flex",
              backgroundImage: "radial-gradient(var(--dot) 1px, transparent 1px)",
              backgroundSize: "20px 20px",
            }}
          >
            {stickerList.length === 0 ? (
              <div style={{ color: C.muted, fontSize: 13, margin: "auto" }}>No stickers to display</div>
            ) : paperSize === "Roll" ? (
              // Continuous Roll Single Label Preview
              <div
                style={{
                  transform: `scale(${previewZoom * 1.5})`,
                  transformOrigin: "center center",
                  margin: "auto",
                  boxShadow: "0 15px 40px rgba(0,0,0,0.25)",
                  borderRadius: 6,
                }}
              >
                {currentPage?.items?.[0] && (
                  <StickerRender
                    templateId={currentPage.items[0].entry.templateId}
                    item={currentPage.items[0].entry.item}
                    scale={3.78}
                    theme={themeOverride !== "auto" ? themeOverride : currentPage.items[0].entry.options?.theme || "light"}
                    codeType={codeOverride !== "auto" ? codeOverride : currentPage.items[0].entry.options?.codeType || "qr"}
                    logoPlacement={currentPage.items[0].entry.options?.logoPlacement || settings?.logoPlacement || "left"}
                    fontScale={currentPage.items[0].entry.options?.fontScale || settings?.fontScale || "standard"}
                    showCutMarks={showCutMarks}
                    settings={settings}
                  />
                )}
              </div>
            ) : (
              // A4 / Letter Sheet Preview
              <div
                style={{
                  width: paperDims.w * 3.78 * previewZoom,
                  height: paperDims.h * 3.78 * previewZoom,
                  backgroundColor: "#FFFFFF",
                  margin: "auto",
                  flexShrink: 0,
                  boxShadow: "0 20px 50px rgba(0,0,0,0.25)",
                  position: "relative",
                  boxSizing: "border-box",
                }}
              >
                {currentPage?.items?.map((placed, pIdx) => renderPlaced(placed, pIdx, 3.78 * previewZoom))}
                {cutterMode && (
                  <CutterMarks
                    pageW={paperDims.w}
                    pageH={paperDims.h}
                    corner={cutterCorner}
                    width={paperDims.w * 3.78 * previewZoom}
                    height={paperDims.h * 3.78 * previewZoom}
                    sheetNo={activePageIdx + 1}
                    sheetCount={totalPages}
                    cutLines={(currentPage?.items || []).map((pl) => ({ x: pl.x, y: pl.y, w: pl.w, h: pl.h, templateId: pl.t.id, labelH: pl.t.h }))}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Offscreen Staging Container Rendered for Printing Extraction */}
      <div
        style={{
          position: "fixed",
          left: -99999,
          top: -99999,
          pointerEvents: "none",
          opacity: 0,
        }}
      >
        <div ref={printRef}>
          {previewPages.map((page, pIdx) => {
            if (paperSize === "Roll") {
              const item = page.items[0];
              if (!item) return null;
              return (
                <div key={pIdx} className="roll-label" style={{ page: rollPageName(item.entry.templateId) }}>
                  <StickerRender
                    templateId={item.entry.templateId}
                    item={item.entry.item}
                    scale={3.7795} // 96 DPI exact conversion
                    theme={themeOverride !== "auto" ? themeOverride : item.entry.options?.theme || "light"}
                    codeType={codeOverride !== "auto" ? codeOverride : item.entry.options?.codeType || "qr"}
                    logoPlacement={item.entry.options?.logoPlacement || settings?.logoPlacement || "left"}
                    fontScale={item.entry.options?.fontScale || settings?.fontScale || "standard"}
                    showCutMarks={showCutMarks}
                    settings={settings}
                  />
                </div>
              );
            }

            return (
              <div key={pIdx} className="page-sheet" style={{ padding: 0 }}>
                {page.items.map((placed, itemIdx) => renderPlaced(placed, itemIdx, 3.7795))}
                {cutterMode && (
                  <CutterMarks
                    pageW={paperDims.w}
                    pageH={paperDims.h}
                    corner={cutterCorner}
                    width={`${paperDims.w}mm`}
                    height={`${paperDims.h}mm`}
                    sheetNo={pIdx + 1}
                    sheetCount={previewPages.length}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default PrintView;

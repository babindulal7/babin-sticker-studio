import React, { useEffect, useId, useState } from "react";
import { C } from "../../config/tokens.js";
import { storeLoad, storeSave } from "../../utils/storage.js";
import { MIN_PIECE_MM } from "../../utils/jobPlanner.js";

// Partly used sticker sheets: mark the used parts of a sheet on a grid (or enter the size of a
// trimmed piece) so the next job fills only the free part. Saved sheets can be loaded again.

export const SAVED_SHEETS_KEY = "babin_sticker_saved_sheets";
const CELL_MM = 15;
const CELL_PX = 18;
// Phone sizes: touch targets at least 32 px, and larger grid cells that scroll sideways.
const CELL_PX_PHONE = 32;
const TOUCH_MIN_PX = 32;

/** Grid cells (row-major booleans) to rectangles in mm: one rectangle per run of used cells in a row. */
export function cellsToRects(cells, cols, rows, pageW, pageH, cellMm = CELL_MM) {
  const rects = [];
  for (let r = 0; r < rows; r++) {
    let start = -1;
    for (let c = 0; c <= cols; c++) {
      const on = c < cols && cells[r * cols + c];
      if (on && start < 0) start = c;
      if (!on && start >= 0) {
        const x = start * cellMm;
        const y = r * cellMm;
        rects.push({
          x,
          y,
          w: Math.min(pageW, c * cellMm) - x,
          h: Math.min(pageH, (r + 1) * cellMm) - y,
        });
        start = -1;
      }
    }
  }
  return rects;
}

/** Rectangles back to grid cells: a cell is used if any rectangle covers part of it. */
export function rectsToCells(rects, cols, rows, cellMm = CELL_MM) {
  const cells = new Array(cols * rows).fill(false);
  rects.forEach((rect) => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cellMm;
        const y = r * cellMm;
        if (rect.x < x + cellMm && x < rect.x + rect.w && rect.y < y + cellMm && y < rect.y + rect.h)
          cells[r * cols + c] = true;
      }
    }
  });
  return cells;
}

/**
 * Where printing starts on a partly used sheet: the square in `row` and `col`, both counted from 1 at the
 * top left. Returns { ok, index } (the square's place in reading order) or { ok: false, error }.
 */
export function startSquare(row, col, cols, rows) {
  const r = Number(row);
  const c = Number(col);
  if (!Number.isInteger(r) || r < 1 || r > rows)
    return { ok: false, error: `Row must be a whole number from 1 to ${rows}.` };
  if (!Number.isInteger(c) || c < 1 || c > cols)
    return { ok: false, error: `Column must be a whole number from 1 to ${cols}.` };
  return { ok: true, index: (r - 1) * cols + (c - 1) };
}

/** Grid cells (row-major booleans) with every square before the start square marked used, or null when the start is off the grid. */
export function cellsBeforeStart(cols, rows, row, col, existing = []) {
  const start = startSquare(row, col, cols, rows);
  if (!start.ok) return null;
  return Array.from({ length: cols * rows }, (_, i) => Boolean(existing[i]) || i < start.index);
}

/**
 * The saved sheets that stay when a sheet is saved: every one except a sheet of the same name, paper and orientation.
 * A sheet of the same name for another paper or orientation is a different sheet, so it is kept.
 */
export function sheetsKeptWhenSaving(saved, name, paperSize, orientation = "portrait") {
  return (Array.isArray(saved) ? saved : []).filter(
    (s) => !(s?.name === name && s?.paperSize === paperSize && (s.orientation || "portrait") === orientation)
  );
}

/** The saved sheets for this paper and orientation. A sheet saved before orientations existed is a portrait one. */
export function savedSheetsFor(saved, paperSize, orientation = "portrait") {
  return (Array.isArray(saved) ? saved : []).filter(
    (s) => s?.paperSize === paperSize && (s.orientation || "portrait") === orientation
  );
}

/**
 * value: null (fresh sheets) or { mode: "refeed", used, confirmedSafe } or
 *        { mode: "trimmed", pageW, pageH, confirmedSafe }.
 * pageW and pageH are the sheet as it is laid (a landscape sheet is wider than it is tall).
 */
export function SheetReuseEditor({
  value,
  onChange,
  pageW,
  pageH,
  paperSize,
  orientation = "portrait",
  showToast,
  isPhone = false,
}) {
  const cols = Math.ceil(pageW / CELL_MM);
  const rows = Math.ceil(pageH / CELL_MM);
  const cellPx = isPhone ? CELL_PX_PHONE : CELL_PX;
  const [saved, setSaved] = useState([]);
  const [name, setName] = useState("");
  const [dragValue, setDragValue] = useState(null);
  const [start, setStart] = useState({ row: "", col: "" });
  const [startError, setStartError] = useState("");
  const baseId = useId();
  const pieceHelpId = `${baseId}-piece-help`;

  useEffect(() => {
    let alive = true;
    storeLoad(SAVED_SHEETS_KEY).then((list) => alive && setSaved(Array.isArray(list) ? list : []));
    return () => {
      alive = false;
    };
  }, []);

  // A drag ends when the mouse button is released anywhere, not only over the grid.
  useEffect(() => {
    const endDrag = () => setDragValue(null);
    window.addEventListener("mouseup", endDrag);
    return () => window.removeEventListener("mouseup", endDrag);
  }, []);

  const on = Boolean(value);
  const mode = value?.mode || "refeed";
  const cells = rectsToCells(value?.used || [], cols, rows);
  const anyMarked = cells.some(Boolean);

  const setCells = (next) => onChange({ ...value, mode: "refeed", used: cellsToRects(next, cols, rows, pageW, pageH) });
  const toggleCell = (i, to) => {
    const next = cells.slice();
    next[i] = to;
    setCells(next);
  };
  // Presets add to the cells already marked, so hand-marked cells are never overwritten.
  const preset = (fn) => setCells(cells.map((used, i) => used || fn(Math.floor(i / cols), i % cols)));
  // Printing starts at the given square: everything before it (reading across each row, from the top) is used.
  const markBeforeStart = () => {
    const next = cellsBeforeStart(cols, rows, start.row, start.col, cells);
    if (!next) {
      setStartError(startSquare(start.row, start.col, cols, rows).error);
      return;
    }
    setStartError("");
    setCells(next);
  };
  const clearCells = () => {
    if (!anyMarked) return;
    if (!window.confirm("Clear every marked cell on this sheet?")) return;
    setCells(cells.map(() => false));
  };
  const saveList = (list) => {
    setSaved(list);
    storeSave(SAVED_SHEETS_KEY, list);
  };
  const toggleOn = (checked) => {
    if (checked) {
      onChange({ mode: "refeed", used: [], confirmedSafe: false });
      return;
    }
    const hasEntry =
      (value?.used?.length ?? 0) > 0 || (value?.mode === "trimmed" && Boolean(value.pageW || value.pageH));
    if (hasEntry && !window.confirm("Untick this? The marked cells or trimmed piece size will be cleared.")) return;
    onChange(null);
  };
  const nextFreeName = () => {
    const taken = new Set(saved.map((s) => s.name));
    let n = saved.length + 1;
    while (taken.has(`Sheet ${n}`)) n++;
    return `Sheet ${n}`;
  };
  const saveCurrent = () => {
    const label = name.trim() || nextFreeName();
    const replacing = savedSheetsFor(saved, paperSize, orientation).some((s) => s.name === label);
    if (replacing && !window.confirm(`A saved sheet named "${label}" already exists. Replace it?`)) return;
    const { confirmedSafe: _confirmedSafe, ...shape } = value;
    saveList([
      ...sheetsKeptWhenSaving(saved, label, paperSize, orientation),
      { name: label, paperSize, orientation, ...shape, savedAt: new Date().toISOString() },
    ]);
    setName("");
    showToast?.(replacing ? `Replaced "${label}"` : `Saved "${label}"`);
  };
  const loadSaved = (s) =>
    onChange({
      mode: s.mode,
      used: s.used,
      pageW: s.pageW,
      pageH: s.pageH,
      confirmedSafe: false,
    });
  const deleteSaved = (s) => {
    if (!window.confirm(`Delete the saved sheet "${s.name}"? This cannot be undone.`)) return;
    saveList(saved.filter((x) => x !== s));
  };

  const touch = isPhone ? { minHeight: TOUCH_MIN_PX } : null;
  const box = { fontSize: 11, color: C.white, lineHeight: 1.45 };
  const btn = {
    padding: "4px 8px",
    background: "var(--control)",
    border: `1px solid ${C.border}`,
    borderRadius: 5,
    color: C.white,
    fontSize: 11,
    cursor: "pointer",
    ...touch,
  };
  const input = { ...btn, cursor: "text", width: 70 };

  return (
    <div
      style={{
        gridColumn: "1 / -1",
        display: "grid",
        gap: 6,
        paddingTop: 4,
        borderTop: `1px solid ${C.border}`,
      }}
    >
      <label style={{ ...box, display: "flex", alignItems: "center", gap: 6, fontWeight: 700 }}>
        <input type="checkbox" checked={on} onChange={(e) => toggleOn(e.target.checked)} />
        First sheet is partly used
      </label>
      {on && (
        <>
          <div style={{ display: "flex", gap: 10, ...box }}>
            <label>
              <input
                type="radio"
                name="reuse-mode"
                checked={mode === "refeed"}
                onChange={() => onChange({ mode: "refeed", used: [], confirmedSafe: false })}
              />{" "}
              Used {paperSize} sheet, fed again
            </label>
            <label>
              <input
                type="radio"
                name="reuse-mode"
                checked={mode === "trimmed"}
                onChange={() => onChange({ mode: "trimmed", pageW: 105, pageH: 148, confirmedSafe: false })}
              />{" "}
              Trimmed piece
            </label>
          </div>

          {mode === "refeed" ? (
            <>
              <div style={{ ...box, color: C.muted }}>
                Click or drag over the parts already used or peeled. Each square is {CELL_MM} mm. Top of the grid is the
                top of the sheet.
                {isPhone ? " On a narrow screen, the grid scrolls sideways." : ""}
              </div>
              <div style={{ maxWidth: "100%", overflowX: "auto" }}>
                <div
                  role="group"
                  aria-label="Used areas of the sheet"
                  style={{
                    display: "grid",
                    gridTemplateColumns: `repeat(${cols}, ${cellPx}px)`,
                    gap: 1,
                    width: "fit-content",
                    background: C.border,
                    border: `1px solid ${C.border}`,
                    userSelect: "none",
                  }}
                >
                  {cells.map((used, i) => (
                    <button
                      key={i}
                      type="button"
                      aria-label={`Row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}: ${used ? "used" : "free"}`}
                      aria-pressed={used}
                      onMouseDown={() => {
                        setDragValue(!used);
                        toggleCell(i, !used);
                      }}
                      onMouseEnter={() => dragValue !== null && used !== dragValue && toggleCell(i, dragValue)}
                      onKeyDown={(e) => {
                        if (e.key === " " || e.key === "Enter") {
                          e.preventDefault();
                          toggleCell(i, !used);
                        }
                      }}
                      style={{
                        width: cellPx,
                        height: cellPx,
                        padding: 0,
                        border: "none",
                        cursor: "pointer",
                        background: used ? "repeating-linear-gradient(45deg, #555 0 3px, #999 3px 6px)" : "#FFFFFF",
                      }}
                    />
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                <button type="button" style={btn} onClick={() => preset((r) => r < Math.round(rows / 2))}>
                  Top half used
                </button>
                <button type="button" style={btn} onClick={() => preset((r) => r < Math.round(rows / 3))}>
                  Top third used
                </button>
                <button type="button" style={btn} onClick={() => preset((_, c) => c < Math.round(cols / 2))}>
                  Left half used
                </button>
                <button type="button" style={btn} onClick={clearCells}>
                  Clear
                </button>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, ...box }}>
                <span>Start printing at row</span>
                <input
                  aria-label="Start row"
                  type="number"
                  min={1}
                  max={rows}
                  value={start.row}
                  onChange={(e) => {
                    setStart((s) => ({ ...s, row: e.target.value }));
                    setStartError("");
                  }}
                  style={input}
                />
                <span>column</span>
                <input
                  aria-label="Start column"
                  type="number"
                  min={1}
                  max={cols}
                  value={start.col}
                  onChange={(e) => {
                    setStart((s) => ({ ...s, col: e.target.value }));
                    setStartError("");
                  }}
                  style={input}
                />
                <button type="button" style={btn} onClick={markBeforeStart}>
                  Mark squares before this as used
                </button>
              </div>
              {startError && (
                <div role="alert" style={{ ...box, color: C.red }}>
                  {startError}
                </div>
              )}
            </>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 6, ...box }}>
              Piece size
              <input
                aria-label="Piece width in mm"
                aria-describedby={pieceHelpId}
                type="number"
                min={MIN_PIECE_MM.w}
                max={pageW}
                value={value.pageW ?? ""}
                onChange={(e) => onChange({ ...value, pageW: e.target.value })}
                style={input}
              />
              x
              <input
                aria-label="Piece height in mm"
                aria-describedby={pieceHelpId}
                type="number"
                min={MIN_PIECE_MM.h}
                max={pageH}
                value={value.pageH ?? ""}
                onChange={(e) => onChange({ ...value, pageH: e.target.value })}
                style={input}
              />
              mm
            </div>
          )}

          <div id={pieceHelpId} style={{ ...box, color: C.muted }}>
            {mode === "refeed"
              ? "Only the inkjet can take a used sheet, and only if the backing lies flat. Never feed used sheets through the thermal printer."
              : `Set the printer's paper size to the piece size, and feed it straight against the guide. The printer needs at least ${MIN_PIECE_MM.w} x ${MIN_PIECE_MM.h} mm.`}
          </div>
          <label style={{ ...box, display: "flex", alignItems: "flex-start", gap: 6 }}>
            <input
              type="checkbox"
              checked={Boolean(value.confirmedSafe)}
              onChange={(e) => onChange({ ...value, confirmedSafe: e.target.checked })}
            />
            The backing is flat, nothing is peeling, and no label is lifted or missing near the edge that goes in first.
          </label>

          <div style={{ display: "flex", gap: 4 }}>
            <input
              aria-label="Name for this sheet"
              placeholder="Name, e.g. Shelf sheet 3"
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={{ ...input, width: "auto", flex: 1 }}
            />
            <button type="button" style={btn} onClick={saveCurrent}>
              Save sheet
            </button>
          </div>
          {savedSheetsFor(saved, paperSize, orientation).map((s) => (
            <div key={s.name} style={{ display: "flex", alignItems: "center", gap: 4, ...box }}>
              <span style={{ flex: 1 }}>{s.name}</span>
              <button type="button" style={btn} aria-label={`Load ${s.name}`} onClick={() => loadSaved(s)}>
                Load
              </button>
              <button type="button" style={btn} aria-label={`Delete ${s.name}`} onClick={() => deleteSaved(s)}>
                Delete
              </button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

export default SheetReuseEditor;

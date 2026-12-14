import React, { useEffect, useRef, useState } from "react";
import { storeLoadChecked, storeSave } from "../../utils/storage.js";
import { MIN_PIECE_MM } from "../../utils/jobPlanner.js";
import { Button, InlineAlert } from "../common/index.js";

// Partly used sticker sheets: mark the used parts of a sheet on a grid (or enter the size of a
// trimmed piece) so the next job fills only the free part. Saved sheets can be loaded again.

export const SAVED_SHEETS_KEY = "babin_sticker_saved_sheets";
export const CELL_MM = 15;
// Phone grid cells are larger so a touch can hit them; the grid scrolls sideways when it is wider than the screen.
const CELL_PX = 18;
const CELL_PX_PHONE = 32;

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

export const SAVED_SHEETS_READ_ERROR =
  "The saved sheets could not be read, so nothing is written over them. Sheets saved now last only until this page is reloaded.";

/**
 * The saved-sheets list from a checked read (storeLoadChecked): { ok, list, error }.
 * A failed read, or a saved value that is not a list, is not ok: the list is empty for this session and the
 * stored value must not be written back over, because it still holds the sheets.
 */
export function readSavedSheets(result) {
  const value = result?.value;
  if (result?.ok && (value == null || Array.isArray(value))) {
    return { ok: true, list: Array.isArray(value) ? value : [], error: "" };
  }
  return { ok: false, list: [], error: SAVED_SHEETS_READ_ERROR };
}

// A touch that moves more than this many pixels is a scroll, not a tap.
export const TAP_SLOP_PX = 10;
/** True when a touch has moved far enough from where it began to count as a scroll rather than a tap. */
export function isTapMove(from, to, slop = TAP_SLOP_PX) {
  return Math.hypot(to.x - from.x, to.y - from.y) > slop;
}

/**
 * Whether a touch is a tap, which may also scroll the grid. That is a touch on a coarse primary pointer, as on phones
 * and tablets. Elsewhere, such as a laptop with a touch screen, the grid cannot scroll under touch, so a touch drag
 * paints, as a mouse or a pen does.
 */
export function touchTapsAndScrolls(pointerType, coarsePointer) {
  return pointerType === "touch" && coarsePointer;
}

// Whether the primary pointer is coarse. Where the browser cannot say, it counts as coarse, which keeps the tap behaviour.
function primaryPointerIsCoarse() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(pointer: coarse)").matches;
}

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

// The grid cell under a pointer. Pointer capture keeps move events on the grid, so the cell is found by position.
function cellIndexAt(x, y) {
  if (typeof document === "undefined" || !document.elementFromPoint) return null;
  const hit = document.elementFromPoint(x, y)?.closest?.("[data-cell]");
  return hit ? Number(hit.dataset.cell) : null;
}

/**
 * value: null (fresh sheets) or { mode: "refeed", used, confirmedSafe } or
 *        { mode: "trimmed", pageW, pageH, confirmedSafe }.
 * pageW and pageH are the sheet as it is laid (a landscape sheet is wider than it is tall).
 *
 * The lattice is one composite widget: a group of toggle buttons (aria-pressed) with a single tab stop (roving
 * tabindex), arrow keys move, Space or Enter toggles, Shift with an arrow marks the cells passed over. Mouse and pen
 * paint by dragging; a touch toggles the square it taps, and a touch that moves is a scroll. The cells are marked
 * data-hit-exempt in the audit, because the one tab stop is the target.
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
  // Whether the stored list has been read successfully. Until it has, nothing is written over it.
  const [savedReady, setSavedReady] = useState(false);
  const [savedReadError, setSavedReadError] = useState("");
  const [name, setName] = useState("");
  const [dragValue, setDragValue] = useState(null);
  const [focusIndex, setFocusIndex] = useState(0);
  const [start, setStart] = useState({ row: "", col: "" });
  const [startError, setStartError] = useState("");
  const cellRefs = useRef([]);
  // The touch that may still be a tap: where it began, which square it is over, and whether it has moved.
  const tapRef = useRef(null);

  useEffect(() => {
    let alive = true;
    storeLoadChecked(SAVED_SHEETS_KEY).then((result) => {
      if (!alive) return;
      const read = readSavedSheets(result);
      setSaved(read.list);
      setSavedReady(read.ok);
      setSavedReadError(read.error);
    });
    return () => {
      alive = false;
    };
  }, []);

  // A drag ends when the pointer or mouse button is released anywhere, not only over the grid.
  useEffect(() => {
    const stopDrag = () => setDragValue(null);
    window.addEventListener("pointerup", stopDrag);
    window.addEventListener("mouseup", stopDrag);
    return () => {
      window.removeEventListener("pointerup", stopDrag);
      window.removeEventListener("mouseup", stopDrag);
    };
  }, []);

  const on = Boolean(value);
  const mode = value?.mode || "refeed";
  const cells = rectsToCells(value?.used || [], cols, rows);
  const anyMarked = cells.some(Boolean);
  const tabStop = clamp(focusIndex, 0, Math.max(0, cols * rows - 1));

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
  // The list is always kept in memory for this session. It is written only after a successful read of the stored list.
  const saveList = (list) => {
    setSaved(list);
    if (savedReady) storeSave(SAVED_SHEETS_KEY, list);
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
    const taken = new Set(saved.map((s) => s?.name));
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

  const focusCell = (i) => {
    setFocusIndex(i);
    cellRefs.current[i]?.focus();
  };
  const onCellKeyDown = (e, i) => {
    const row = Math.floor(i / cols);
    const col = i % cols;
    let to;
    switch (e.key) {
      case " ":
      case "Enter":
        e.preventDefault();
        toggleCell(i, !cells[i]);
        return;
      case "ArrowUp":
        to = clamp(row - 1, 0, rows - 1) * cols + col;
        break;
      case "ArrowDown":
        to = clamp(row + 1, 0, rows - 1) * cols + col;
        break;
      case "ArrowLeft":
        to = row * cols + clamp(col - 1, 0, cols - 1);
        break;
      case "ArrowRight":
        to = row * cols + clamp(col + 1, 0, cols - 1);
        break;
      case "Home":
        to = row * cols;
        break;
      case "End":
        to = row * cols + cols - 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    if (e.shiftKey) {
      const next = cells.slice();
      next[i] = true;
      next[to] = true;
      setCells(next);
    }
    focusCell(to);
  };

  // Mouse and pen paint by dragging, and so does touch where the primary pointer is not coarse. On a coarse screen a
  // touch is a tap: it toggles the square it lifts on, unless it moved (a scroll).
  const onGridPointerDown = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const i = cellIndexAt(e.clientX, e.clientY);
    if (i === null) return;
    if (touchTapsAndScrolls(e.pointerType, primaryPointerIsCoarse())) {
      tapRef.current = { pointerId: e.pointerId, i, x: e.clientX, y: e.clientY, moved: false };
      setFocusIndex(i);
      return;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragValue(!cells[i]);
    toggleCell(i, !cells[i]);
    setFocusIndex(i);
  };
  const onGridPointerMove = (e) => {
    const tap = tapRef.current;
    if (tap && tap.pointerId === e.pointerId) {
      if (isTapMove(tap, { x: e.clientX, y: e.clientY })) tap.moved = true;
      return;
    }
    if (dragValue === null) return;
    const i = cellIndexAt(e.clientX, e.clientY);
    if (i !== null && cells[i] !== dragValue) toggleCell(i, dragValue);
  };
  const onGridPointerUp = (e) => {
    const tap = tapRef.current;
    if (tap && tap.pointerId === e.pointerId) {
      tapRef.current = null;
      if (!tap.moved) toggleCell(tap.i, !cells[tap.i]);
      return;
    }
    setDragValue(null);
  };
  const endDrag = () => {
    tapRef.current = null;
    setDragValue(null);
  };

  return (
    <div className="prt-reuse" style={{ "--prt-cell": `${cellPx}px` }}>
      <label className="ui-check">
        <input type="checkbox" checked={on} onChange={(e) => toggleOn(e.target.checked)} />
        First sheet is partly used
      </label>
      <details className="prt-subdisclosure" open={on}>
        <summary>Used areas</summary>
        <div className="prt-disclosure-body">
          {!on && (
            <p className="prt-mute">Tick &ldquo;First sheet is partly used&rdquo; above to mark the used squares.</p>
          )}
          {on && (
            <>
              <div className="prt-stack">
                <label className="ui-check">
                  <input
                    type="radio"
                    name="reuse-mode"
                    checked={mode === "refeed"}
                    onChange={() => onChange({ mode: "refeed", used: [], confirmedSafe: false })}
                  />
                  Used {paperSize} sheet, fed again
                </label>
                <label className="ui-check">
                  <input
                    type="radio"
                    name="reuse-mode"
                    checked={mode === "trimmed"}
                    onChange={() => onChange({ mode: "trimmed", pageW: 105, pageH: 148, confirmedSafe: false })}
                  />
                  Trimmed piece
                </label>
              </div>

              {mode === "refeed" ? (
                <>
                  <p id="sheet-reuse-help" className="prt-mute">
                    Click, tap or drag over the parts already used or peeled. Each square is {CELL_MM} mm. Top of the
                    grid is the top of the sheet. With the keyboard, use the arrow keys, then Space to mark a square.
                    Shift with an arrow marks the squares you pass.
                    {isPhone ? " On a narrow screen, tap each square. Dragging scrolls the grid." : ""}
                  </p>
                  <div className="prt-lattice-wrap">
                    <div
                      role="group"
                      aria-label="Used areas of the sheet"
                      aria-describedby="sheet-reuse-help"
                      data-hit-exempt=""
                      className="prt-lattice"
                      style={{ "--prt-cols": cols }}
                      onPointerDown={onGridPointerDown}
                      onPointerMove={onGridPointerMove}
                      onPointerUp={onGridPointerUp}
                      onPointerCancel={endDrag}
                      onLostPointerCapture={endDrag}
                    >
                      {Array.from({ length: rows }, (_, r) => (
                        <div key={r} className="prt-lattice-row">
                          {Array.from({ length: cols }, (_, c) => {
                            const i = r * cols + c;
                            const used = cells[i];
                            return (
                              <button
                                type="button"
                                key={c}
                                data-cell={i}
                                data-used={used ? "true" : "false"}
                                aria-pressed={used}
                                ref={(el) => {
                                  cellRefs.current[i] = el;
                                }}
                                tabIndex={i === tabStop ? 0 : -1}
                                aria-label={`Row ${r + 1}, column ${c + 1}: ${used ? "used" : "free"}`}
                                className="prt-cell"
                                onFocus={() => setFocusIndex(i)}
                                onKeyDown={(e) => onCellKeyDown(e, i)}
                              />
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="prt-legend" aria-hidden="true">
                    <span>
                      <span className="prt-swatch" data-used="false" />
                      Free
                    </span>
                    <span>
                      <span className="prt-swatch" data-used="true" />
                      Used
                    </span>
                  </div>
                  <div className="prt-presets">
                    <Button variant="secondary" size="sm" onClick={() => preset((r) => r < Math.round(rows / 2))}>
                      Top half used
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => preset((r) => r < Math.round(rows / 3))}>
                      Top third used
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => preset((_, c) => c < Math.round(cols / 2))}>
                      Left half used
                    </Button>
                    <Button variant="ghost" size="sm" onClick={clearCells} disabled={!anyMarked}>
                      Clear
                    </Button>
                  </div>
                  <div className="prt-start">
                    <span>Start printing at row</span>
                    <input
                      className="ui-input prt-start-input"
                      aria-label="Start row"
                      type="number"
                      min={1}
                      max={rows}
                      value={start.row}
                      onChange={(e) => {
                        setStart((s) => ({ ...s, row: e.target.value }));
                        setStartError("");
                      }}
                    />
                    <span>column</span>
                    <input
                      className="ui-input prt-start-input"
                      aria-label="Start column"
                      type="number"
                      min={1}
                      max={cols}
                      value={start.col}
                      onChange={(e) => {
                        setStart((s) => ({ ...s, col: e.target.value }));
                        setStartError("");
                      }}
                    />
                    <Button variant="secondary" size="sm" onClick={markBeforeStart}>
                      Mark squares before this as used
                    </Button>
                  </div>
                  {startError && <InlineAlert tone="error">{startError}</InlineAlert>}
                </>
              ) : (
                <div className="prt-piece">
                  <span>Piece size</span>
                  <input
                    className="ui-input"
                    aria-label="Piece width in mm"
                    aria-describedby="sheet-reuse-piece-help"
                    type="number"
                    min={MIN_PIECE_MM.w}
                    max={pageW}
                    value={value.pageW ?? ""}
                    onChange={(e) => onChange({ ...value, pageW: e.target.value })}
                  />
                  <span>x</span>
                  <input
                    className="ui-input"
                    aria-label="Piece height in mm"
                    aria-describedby="sheet-reuse-piece-help"
                    type="number"
                    min={MIN_PIECE_MM.h}
                    max={pageH}
                    value={value.pageH ?? ""}
                    onChange={(e) => onChange({ ...value, pageH: e.target.value })}
                  />
                  <span>mm</span>
                </div>
              )}

              <p className="prt-mute" id="sheet-reuse-piece-help">
                {mode === "refeed"
                  ? "Only the inkjet can take a used sheet, and only if the backing lies flat. Never feed used sheets through the thermal printer."
                  : `Set the printer's paper size to the piece size, and feed it straight against the guide. The printer needs at least ${MIN_PIECE_MM.w} x ${MIN_PIECE_MM.h} mm.`}
              </p>
              <label className="ui-check">
                <input
                  type="checkbox"
                  checked={Boolean(value.confirmedSafe)}
                  onChange={(e) => onChange({ ...value, confirmedSafe: e.target.checked })}
                />
                The backing is flat, nothing is peeling, and no label is lifted or missing near the edge that goes in
                first.
              </label>

              {savedReadError && <InlineAlert tone="error">{savedReadError}</InlineAlert>}
              <div className="prt-saved">
                <input
                  className="ui-input"
                  aria-label="Name for this sheet"
                  placeholder="Name, e.g. Shelf sheet 3"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <Button variant="secondary" onClick={saveCurrent}>
                  Save sheet
                </Button>
              </div>
              {savedSheetsFor(saved, paperSize, orientation).map((s) => (
                <div key={s.name} className="prt-saved">
                  <span>{s.name}</span>
                  <Button variant="secondary" size="sm" ariaLabel={`Load ${s.name}`} onClick={() => loadSaved(s)}>
                    Load
                  </Button>
                  <Button variant="danger" size="sm" ariaLabel={`Delete ${s.name}`} onClick={() => deleteSaved(s)}>
                    Delete
                  </Button>
                </div>
              ))}
            </>
          )}
        </div>
      </details>
    </div>
  );
}

export default SheetReuseEditor;

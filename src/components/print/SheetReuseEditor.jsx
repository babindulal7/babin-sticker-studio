import React, { useEffect, useRef, useState } from "react";
import { storeLoad, storeSave } from "../../utils/storage.js";
import { MIN_PIECE_MM } from "../../utils/jobPlanner.js";
import { Button } from "../common/index.js";

// Partly used sticker sheets: mark the used parts of a sheet on a grid (or enter the size of a
// trimmed piece) so the next job fills only the free part. Saved sheets can be loaded again.

export const SAVED_SHEETS_KEY = "babin_sticker_saved_sheets";
export const CELL_MM = 15;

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
 *
 * The lattice is one composite widget: a single tab stop (roving tabindex), arrow keys move, Space or Enter
 * toggles, Shift with an arrow marks the cells passed over. Pointer and touch paint by dragging. The cells
 * are marked data-hit-exempt in the audit, because the one tab stop is the target.
 */
export function SheetReuseEditor({ value, onChange, pageW, pageH, paperSize, showToast }) {
  const cols = Math.ceil(pageW / CELL_MM);
  const rows = Math.ceil(pageH / CELL_MM);
  const [saved, setSaved] = useState([]);
  const [name, setName] = useState("");
  const [dragValue, setDragValue] = useState(null);
  const [focusIndex, setFocusIndex] = useState(0);
  const cellRefs = useRef([]);

  useEffect(() => {
    let alive = true;
    storeLoad(SAVED_SHEETS_KEY).then((list) => alive && setSaved(Array.isArray(list) ? list : []));
    return () => {
      alive = false;
    };
  }, []);

  const on = Boolean(value);
  const mode = value?.mode || "refeed";
  const cells = rectsToCells(value?.used || [], cols, rows);
  const tabStop = clamp(focusIndex, 0, Math.max(0, cols * rows - 1));

  const setCells = (next) => onChange({ ...value, mode: "refeed", used: cellsToRects(next, cols, rows, pageW, pageH) });
  const toggleCell = (i, to) => {
    const next = cells.slice();
    next[i] = to;
    setCells(next);
  };
  const preset = (fn) => setCells(cells.map((_, i) => fn(Math.floor(i / cols), i % cols)));
  const saveList = (list) => {
    setSaved(list);
    storeSave(SAVED_SHEETS_KEY, list);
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

  const onGridPointerDown = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const i = cellIndexAt(e.clientX, e.clientY);
    if (i === null) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragValue(!cells[i]);
    toggleCell(i, !cells[i]);
    setFocusIndex(i);
  };
  const onGridPointerMove = (e) => {
    if (dragValue === null) return;
    const i = cellIndexAt(e.clientX, e.clientY);
    if (i !== null && cells[i] !== dragValue) toggleCell(i, dragValue);
  };
  const endDrag = () => setDragValue(null);

  return (
    <div className="prt-reuse">
      <label className="ui-check">
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => onChange(e.target.checked ? { mode: "refeed", used: [], confirmedSafe: false } : null)}
        />
        First sheet is partly used
      </label>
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
                Click, tap or drag over the parts already used or peeled. Each square is {CELL_MM} mm. Top of the grid
                is the top of the sheet. With the keyboard, use the arrow keys, then Space to mark a square. Shift with
                an arrow marks the squares you pass.
              </p>
              <div className="prt-lattice-wrap">
                <div
                  role="grid"
                  aria-label="Used areas of the sheet"
                  aria-describedby="sheet-reuse-help"
                  data-hit-exempt=""
                  className="prt-lattice"
                  style={{ "--prt-cols": cols }}
                  onPointerDown={onGridPointerDown}
                  onPointerMove={onGridPointerMove}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onLostPointerCapture={endDrag}
                >
                  {Array.from({ length: rows }, (_, r) => (
                    <div role="row" key={r} className="prt-lattice-row">
                      {Array.from({ length: cols }, (_, c) => {
                        const i = r * cols + c;
                        const used = cells[i];
                        return (
                          <div
                            key={c}
                            role="gridcell"
                            data-cell={i}
                            data-used={used ? "true" : "false"}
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
                <Button variant="ghost" size="sm" onClick={() => preset(() => false)}>
                  Clear
                </Button>
              </div>
            </>
          ) : (
            <div className="prt-piece">
              <span>Piece size</span>
              <input
                className="ui-input"
                aria-label="Piece width in mm"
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
                type="number"
                min={MIN_PIECE_MM.h}
                max={pageH}
                value={value.pageH ?? ""}
                onChange={(e) => onChange({ ...value, pageH: e.target.value })}
              />
              <span>mm</span>
            </div>
          )}

          <p className="prt-mute">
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
            The backing is flat, nothing is peeling, and no label is lifted or missing near the edge that goes in first.
          </label>

          <div className="prt-saved">
            <input
              className="ui-input"
              aria-label="Name for this sheet"
              placeholder="Name, e.g. Shelf sheet 3"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button
              variant="secondary"
              onClick={() => {
                const label = name.trim() || `Sheet ${saved.length + 1}`;
                const { confirmedSafe: _confirmedSafe, ...shape } = value;
                saveList([
                  ...saved.filter((s) => s.name !== label),
                  { name: label, paperSize, ...shape, savedAt: new Date().toISOString() },
                ]);
                setName("");
                showToast?.(`Saved "${label}"`);
              }}
            >
              Save sheet
            </Button>
          </div>
          {saved
            .filter((s) => s.paperSize === paperSize)
            .map((s) => (
              <div key={s.name} className="prt-saved">
                <span>{s.name}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  ariaLabel={`Load ${s.name}`}
                  onClick={() =>
                    onChange({
                      mode: s.mode,
                      used: s.used,
                      pageW: s.pageW,
                      pageH: s.pageH,
                      confirmedSafe: false,
                    })
                  }
                >
                  Load
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  ariaLabel={`Delete ${s.name}`}
                  onClick={() => saveList(saved.filter((x) => x.name !== s.name))}
                >
                  Delete
                </Button>
              </div>
            ))}
        </>
      )}
    </div>
  );
}

export default SheetReuseEditor;

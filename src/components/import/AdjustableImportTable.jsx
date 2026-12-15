import React, { useEffect, useRef, useState } from "react";
import { Button } from "../common/Button.jsx";

const DENSITIES = ["compact", "standard", "comfortable"];

function normalizeLayout(value, columns) {
  return {
    density: DENSITIES.includes(value?.density) ? value.density : "standard",
    widths: Object.fromEntries(
      columns.map(({ id, width, min = 100, max = 640 }) => {
        const saved = value?.widths?.[id];
        return [id, Number.isFinite(saved) ? Math.max(min, Math.min(max, Math.round(saved))) : width];
      })
    ),
  };
}

/** Display-only table controls. Import selection, mapping and validation remain owned by ImportView. */
export function AdjustableImportTable({
  tableId,
  columns,
  caption,
  className = "",
  wrapClass = "",
  isPhone,
  children,
}) {
  const storageKey = `bsa.ui.import-table.${tableId}.v1`;
  const [layout, setLayout] = useState(() => {
    try {
      return normalizeLayout(JSON.parse(window.localStorage.getItem(storageKey)), columns);
    } catch {
      return normalizeLayout(null, columns);
    }
  });
  const wrapper = useRef(null);
  const drag = useRef(null);
  const current = normalizeLayout(layout, columns);
  const minWidth = columns.reduce((sum, column) => sum + current.widths[column.id], 0);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(layout));
    } catch {
      // Preferences are optional and must not block importing.
    }
  }, [layout, storageKey]);

  const resize = (column, width) => {
    const next = Math.max(column.min ?? 100, Math.min(column.max ?? 640, Math.round(width)));
    setLayout((prev) => ({ ...prev, widths: { ...prev.widths, [column.id]: next } }));
  };

  const fit = () => {
    if (!wrapper.current) return;
    const widths = Object.fromEntries(columns.map((column) => [column.id, column.min ?? 100]));
    let room = Math.max(0, wrapper.current.clientWidth - columns.reduce((sum, column) => sum + widths[column.id], 0));
    for (const column of columns) {
      const extra = Math.min(room, column.width - widths[column.id]);
      widths[column.id] += extra;
      room -= extra;
    }
    setLayout((prev) => ({ ...prev, widths: { ...prev.widths, ...widths } }));
  };

  const handle = (column) => (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- A focusable ARIA splitter is interactive.
    <span
      className="lib-column-resize"
      role="separator"
      aria-label={`Resize ${column.label} column`}
      aria-orientation="vertical"
      aria-valuemin={column.min ?? 100}
      aria-valuemax={column.max ?? 640}
      aria-valuenow={current.widths[column.id]}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard operation requires focus.
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.focus();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          id: column.id,
          pointerId: event.pointerId,
          x: event.clientX,
          width: current.widths[column.id],
        };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (start?.id === column.id && start.pointerId === event.pointerId) {
          resize(column, start.width + event.clientX - start.x);
        }
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onDoubleClick={() => resize(column, column.width)}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 40 : 10;
        const width = current.widths[column.id];
        const keyboardWidths = {
          ArrowLeft: width - step,
          ArrowRight: width + step,
          Home: column.min ?? 100,
          End: column.max ?? 640,
        };
        const next = keyboardWidths[event.key];
        if (next !== undefined) {
          event.preventDefault();
          resize(column, next);
        }
      }}
    />
  );
  return (
    <>
      {!isPhone && (
        <div className="imp-layout-controls" role="group" aria-label={`${tableId} table layout`}>
          <label>
            Row density
            <select
              className="lib-density-select"
              value={current.density}
              onChange={(event) => setLayout((prev) => ({ ...prev, density: event.target.value }))}
            >
              {DENSITIES.map((density) => (
                <option key={density} value={density}>
                  {density[0].toUpperCase() + density.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <Button size="sm" variant="secondary" onClick={fit}>
            Fit columns
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setLayout(normalizeLayout(null, columns))}>
            Reset layout
          </Button>
        </div>
      )}
      <div className={`ui-table-wrap ${wrapClass}`.trim()} ref={wrapper}>
        <table
          className={`ui-table ${className} ${isPhone ? "" : "imp-adjustable-table"}`.trim()}
          data-density={isPhone ? undefined : current.density}
          style={isPhone ? undefined : { minWidth }}
        >
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.id}
                  scope="col"
                  className={column.className}
                  style={isPhone ? undefined : { width: current.widths[column.id] }}
                >
                  {column.header ?? column.label}
                  {!isPhone && !column.fixed && handle(column)}
                </th>
              ))}
            </tr>
          </thead>
          {children}
        </table>
      </div>
    </>
  );
}

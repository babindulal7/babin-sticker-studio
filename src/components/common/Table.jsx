import React, { useState, useMemo, useRef, useEffect } from "react";
import { C } from "../../config/tokens.js";
import { Icon, CONCEPT_ICONS } from "./Icon.jsx";

/**
 * Column definition for the table.
 * @typedef {Object} Column
 * @property {string} key - Unique key for the column
 * @property {string} header - Column header text
 * @property {(row: any) => React.ReactNode} [render] - Custom render function
 * @property {string} [accessor] - Property path to access data (alternative to render)
 * @property {number|string} [width] - Column width
 * @property {"left"|"center"|"right"} [align="left"] - Text alignment
 * @property {boolean} [sortable=false] - Enable sorting
 * @property {boolean} [sticky=false] - Sticky column (for horizontal scroll)
 */

/**
 * Sortable, selectable, accessible data table.
 * @param {Object} props
 * @param {Column[]} props.columns - Column definitions
 * @param {any[]} props.data - Row data
 * @property {string} props.rowKey - Unique key property for each row
 * @property {string[]} [props.selectedKeys=[]] - Selected row keys
 * @property {(keys: string[]) => void} [props.onSelectionChange] - Selection change handler
 * @property {boolean} [props.selectable=false] - Enable row selection
 * @property {string} [props.sortKey] - Currently sorted column key
 * @property {"asc"|"desc"} [props.sortDirection="asc"] - Sort direction
 * @property {(key: string, direction: "asc"|"desc") => void} [props.onSort] - Sort handler
 * @property {boolean} [props.loading=false] - Show loading state
 * @property {string} [props.emptyMessage="No data"] - Empty state message
 * @property {(row: any) => React.ReactNode} [props.rowActions] - Action buttons per row
 * @property {boolean} [props.striped=true] - Zebra striping
 * @property {boolean} [props.hoverable=true] - Hover highlight
 * @property {number} [props.maxHeight] - Max height with vertical scroll
 */
export function Table({
  columns,
  data,
  rowKey = "id",
  selectedKeys = [],
  onSelectionChange,
  selectable = false,
  sortKey,
  sortDirection = "asc",
  onSort,
  loading = false,
  emptyMessage = "No data",
  rowActions,
  striped = true,
  hoverable = true,
  maxHeight,
}) {
  const [hoveredKey, setHoveredKey] = useState(null);
  const selectAllRef = useRef(null);

  const isSelected = (key) => selectedKeys.includes(key);
  const isAllSelected = data.length > 0 && data.every((row) => isSelected(row[rowKey]));
  const isIndeterminate = data.length > 0 && data.some((row) => isSelected(row[rowKey])) && !isAllSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = isIndeterminate;
    }
  }, [isIndeterminate]);

  // Always call useMemo - the sorting logic handles missing sortKey/onSort internally
  const sortedData = useMemo(() => {
    if (!sortKey || !onSort) return data;
    return [...data].sort((a, b) => {
      const aVal = a[sortKey];
      const bVal = b[sortKey];
      if (aVal === bVal) return 0;
      const dir = sortDirection === "asc" ? 1 : -1;
      return aVal > bVal ? dir : -dir;
    });
  }, [data, sortKey, sortDirection, onSort]);

  const handleSelectAll = () => {
    if (!onSelectionChange) return;
    if (isAllSelected) {
      onSelectionChange([]);
    } else {
      onSelectionChange(data.map((row) => row[rowKey]));
    }
  };

  const handleRowSelect = (key) => {
    if (!onSelectionChange) return;
    const newKeys = isSelected(key) ? selectedKeys.filter((k) => k !== key) : [...selectedKeys, key];
    onSelectionChange(newKeys);
  };

  if (loading) {
    return (
      <div style={{ ...tableContainerStyle(maxHeight), position: "relative", minHeight: maxHeight || 120 }}>
        <div
          role="status"
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            background: "var(--card)",
            border: `1px solid ${C.border}`,
            borderRadius: 8,
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 16,
              height: 16,
              border: `2px solid ${C.border}`,
              borderTopColor: C.red,
              borderRadius: "50%",
              animation: "spin 0.8s linear infinite",
              flexShrink: 0,
            }}
          />
          <div style={{ color: C.muted, fontSize: 14 }}>Loading...</div>
        </div>
      </div>
    );
  }

  return (
    <div style={tableContainerStyle(maxHeight)}>
      <table style={tableStyle}>
        <thead style={theadStyle}>
          <tr style={headerRowStyle}>
            {selectable && (
              <th style={{ ...thStyle, width: 48, textAlign: "center", padding: "10px 8px" }}>
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={handleSelectAll}
                  aria-label={isAllSelected ? "Deselect all" : "Select all"}
                  style={{ width: 16, height: 16, cursor: "pointer", accentColor: C.red }}
                />
              </th>
            )}
            {columns.map((col) => {
              const isSortable = Boolean(col.sortable && onSort);
              const isActive = isSortable && sortKey === col.key;
              const ariaSort = !isSortable
                ? undefined
                : isActive
                  ? sortDirection === "asc"
                    ? "ascending"
                    : "descending"
                  : "none";
              return (
                <th
                  key={col.key}
                  aria-sort={ariaSort}
                  style={{
                    ...thStyle,
                    width: col.width,
                    textAlign: col.align || "left",
                    userSelect: "none",
                    position: col.sticky ? "sticky" : undefined,
                    left: col.sticky ? 0 : undefined,
                    zIndex: col.sticky ? 1 : undefined,
                  }}
                >
                  {isSortable ? (
                    <button
                      type="button"
                      onClick={() => onSort(col.key, isActive && sortDirection === "asc" ? "desc" : "asc")}
                      style={{
                        ...sortButtonStyle,
                        justifyContent: col.align || "left",
                        textAlign: col.align || "left",
                      }}
                    >
                      <span>{col.header}</span>
                      {isActive ? (
                        <Icon
                          as={sortDirection === "asc" ? CONCEPT_ICONS.sortAsc : CONCEPT_ICONS.sortDesc}
                          size="xs"
                          style={{ color: C.red }}
                        />
                      ) : (
                        <Icon as={CONCEPT_ICONS.sortAsc} size="xs" style={{ color: C.muted, opacity: 0.35 }} />
                      )}
                    </button>
                  ) : (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        justifyContent: col.align || "left",
                      }}
                    >
                      <span>{col.header}</span>
                    </div>
                  )}
                </th>
              );
            })}
            {rowActions && <th style={{ ...thStyle, width: 80, textAlign: "center" }}>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {sortedData.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length + (selectable ? 1 : 0) + (rowActions ? 1 : 0)}
                style={{
                  ...tdStyle,
                  textAlign: "center",
                  padding: 40,
                  color: C.muted,
                }}
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            sortedData.map((row, rowIndex) => {
              const key = row[rowKey];
              const isRowSelected = isSelected(key);
              const isRowHovered = hoveredKey === key;

              return (
                <tr
                  key={key}
                  style={{
                    ...trStyle,
                    background: isRowSelected
                      ? "rgba(215,25,32,0.1)"
                      : isRowHovered && hoverable
                        ? "var(--wash)"
                        : striped && rowIndex % 2 === 1
                          ? "rgba(0,0,0,0.15)"
                          : "transparent",
                    transition: "background .15s",
                  }}
                  onMouseEnter={() => hoverable && setHoveredKey(key)}
                  onMouseLeave={() => hoverable && setHoveredKey(null)}
                >
                  {selectable && (
                    <td style={{ ...tdStyle, textAlign: "center", padding: "10px 8px" }}>
                      <input
                        type="checkbox"
                        checked={isRowSelected}
                        onChange={() => handleRowSelect(key)}
                        aria-label={isRowSelected ? `Deselect row ${key}` : `Select row ${key}`}
                        style={{ width: 16, height: 16, cursor: "pointer", accentColor: C.red }}
                      />
                    </td>
                  )}
                  {columns.map((col) => (
                    <td key={col.key} style={{ ...tdStyle, textAlign: col.align || "left", width: col.width }}>
                      {col.render ? col.render(row) : col.accessor ? row[col.accessor] : row[col.key]}
                    </td>
                  ))}
                  {rowActions && <td style={{ ...tdStyle, textAlign: "center", padding: "8px" }}>{rowActions(row)}</td>}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

function tableContainerStyle(maxHeight) {
  return {
    overflowX: "auto",
    overflowY: maxHeight ? "auto" : "hidden",
    maxHeight,
    border: `1px solid ${C.border}`,
    borderRadius: 8,
    background: "var(--card)",
  };
}

const tableStyle = {
  width: "100%",
  borderCollapse: "collapse",
  fontSize: 13,
};

const theadStyle = {
  background: "var(--control)",
};

const headerRowStyle = {
  borderBottom: `1px solid ${C.border}`,
};

const thStyle = {
  padding: "10px 12px",
  textAlign: "left",
  fontSize: 11,
  fontWeight: 700,
  color: C.muted,
  textTransform: "uppercase",
  letterSpacing: "0.08em",
  whiteSpace: "nowrap",
  borderBottom: `1px solid ${C.border}`,
};

// Sortable header label: a native button, so it takes keyboard focus and Enter/Space,
// styled to look like the plain header text it replaces. Its focus ring is the browser default.
const sortButtonStyle = {
  display: "flex",
  alignItems: "center",
  gap: 6,
  width: "100%",
  padding: 0,
  margin: 0,
  background: "none",
  border: "none",
  color: "inherit",
  font: "inherit",
  textTransform: "inherit",
  letterSpacing: "inherit",
  cursor: "pointer",
};

const trStyle = {
  borderBottom: `1px solid ${C.border}`,
  verticalAlign: "middle",
};

const tdStyle = {
  padding: "10px 12px",
  color: C.white,
  verticalAlign: "middle",
};

/**
 * Pagination component for table.
 */
export function TablePagination({
  currentPage = 1,
  totalPages,
  pageSize = 25,
  totalItems,
  onPageChange,
  onPageSizeChange,
  showPageSize = true,
  isPhone = false,
}) {
  const pages = useMemo(() => {
    if (totalPages <= 1) return [];
    const result = [];
    const maxVisible = 5;
    let start = Math.max(1, currentPage - Math.floor(maxVisible / 2));
    const end = Math.min(totalPages, start + maxVisible - 1);

    if (end - start + 1 < maxVisible) {
      start = Math.max(1, end - maxVisible + 1);
    }

    for (let i = start; i <= end; i++) {
      result.push(i);
    }
    return result;
  }, [currentPage, totalPages]);

  if (totalPages <= 1) return null;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "12px 16px",
        borderTop: `1px solid ${C.border}`,
        background: "var(--control)",
        borderRadius: "0 0 8px 8px",
        flexWrap: "wrap",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <span style={{ fontSize: 13, color: C.muted }}>
          Showing {(currentPage - 1) * pageSize + 1} to {Math.min(currentPage * pageSize, totalItems)} of {totalItems}
        </span>
        {showPageSize && (
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange?.(Number(e.target.value))}
            aria-label="Rows per page"
            style={{
              padding: "6px 10px",
              background: "var(--surface2)",
              border: `1px solid ${C.border}`,
              borderRadius: 6,
              color: C.white,
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            {[10, 25, 50, 100].map((size) => (
              <option key={size} value={size}>
                {size} per page
              </option>
            ))}
          </select>
        )}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <button
          onClick={() => onPageChange?.(1)}
          disabled={currentPage === 1}
          aria-label="First page"
          title="First page"
          style={paginationButtonStyle(currentPage === 1, isPhone)}
        >
          ««
        </button>
        <button
          onClick={() => onPageChange?.(currentPage - 1)}
          disabled={currentPage === 1}
          aria-label="Previous page"
          title="Previous page"
          style={paginationButtonStyle(currentPage === 1, isPhone)}
        >
          «
        </button>
        {pages.map((page) => (
          <button
            key={page}
            onClick={() => onPageChange?.(page)}
            aria-label={page === currentPage ? `Page ${page}, current` : `Page ${page}`}
            aria-current={page === currentPage ? "page" : undefined}
            style={{
              ...paginationButtonStyle(false, isPhone),
              ...(page === currentPage ? { background: C.red, color: "#FFFFFF", borderColor: C.red } : {}),
            }}
          >
            {page}
          </button>
        ))}
        <button
          onClick={() => onPageChange?.(currentPage + 1)}
          disabled={currentPage === totalPages}
          aria-label="Next page"
          title="Next page"
          style={paginationButtonStyle(currentPage === totalPages, isPhone)}
        >
          »
        </button>
        <button
          onClick={() => onPageChange?.(totalPages)}
          disabled={currentPage === totalPages}
          aria-label="Last page"
          title="Last page"
          style={paginationButtonStyle(currentPage === totalPages, isPhone)}
        >
          »»
        </button>
      </div>
    </div>
  );
}

function paginationButtonStyle(disabled, isPhone = false) {
  const hitSize = isPhone ? 36 : 32;
  return {
    padding: "6px 10px",
    background: disabled ? "var(--control)" : "var(--surface2)",
    border: `1px solid ${C.border}`,
    borderRadius: 6,
    color: disabled ? C.disabled : C.white,
    fontSize: 12,
    fontWeight: 600,
    cursor: disabled ? "not-allowed" : "pointer",
    minWidth: hitSize,
    minHeight: hitSize,
    transition: "all .15s",
  };
}

export default Table;

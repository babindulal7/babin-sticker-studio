import React, { useEffect, useRef, useState } from "react";
import {
  Boxes,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  Palette,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { CATEGORIES, suggestTemplate, TEMPLATES, labelCountFor } from "../../config/tokens.js";
import {
  Button,
  CategoryTypeBadge,
  ConfirmDialog,
  EmptyState,
  IconButton,
  Menu,
  Skeleton,
  StatusChip,
  Tabs,
} from "../common/index.js";
import { exportItemsToExcel, exportItemsToCsv } from "../../utils/exportUtils.js";
import { batchFromSelection } from "../../utils/designerBatch.js";
import { ItemModal } from "./ItemModal.jsx";

const STORAGE_KEY = "bsa.ui.library";
const STATUS_TABS = [
  { id: "all", label: "All" },
  { id: "unprinted", label: "Not printed" },
  { id: "printed", label: "Printed" },
  { id: "reprint", label: "Needs reprint" },
];
const STATUS_IDS = STATUS_TABS.map((tab) => tab.id);
const NO_QUEUED_KEYS = new Set();
const XLSX_NAME = "BabinRentals-Inventory.xlsx";
const CSV_NAME = "BabinRentals-Inventory.csv";

// Selection is keyed by id, or by SKU for items that have no id (as before).
const keyOf = (item) => item.id || item.sku;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const matchesStatus = (item, status) =>
  status === "all" ||
  (status === "printed" && item.isPrinted) ||
  (status === "unprinted" && !item.isPrinted) ||
  (status === "reprint" && item.needsReprint);

const matchesSearch = (item, query) =>
  !query ||
  (item.name && item.name.toLowerCase().includes(query)) ||
  (item.sku && item.sku.toLowerCase().includes(query)) ||
  (item.category && item.category.toLowerCase().includes(query));

// Search, category and print state survive a trip to the Designer. sessionStorage only: UI preference, not data.
// Every access is in an effect, so server rendering never touches window.
function readSavedView() {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    const value = raw ? JSON.parse(raw) : null;
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

function writeSavedView(patch) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...(readSavedView() || {}), ...patch }));
  } catch {
    // Storage can be blocked; the view still works without remembering its filters.
  }
}

/**
 * The item library: search, filter by category and print state, select rows and act on them together.
 * Selection never reaches rows the filters hide, so a bulk action can only touch what is on screen.
 */
export function LibraryView({
  items,
  setItems,
  onOpenDesigner,
  onOpenDesignerBatch,
  onAddToQueue,
  showToast,
  isPhone,
  onOpenPrintQueue,
  loaded = true,
  queuedKeys = NO_QUEUED_KEYS,
  onOpenImport,
}) {
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [itemModal, setItemModal] = useState(null); // null when closed, otherwise { item: null | item }
  const [confirm, setConfirm] = useState(null); // null, or { kind: "delete", keys, count } | { kind: "queue" }
  const [hydrated, setHydrated] = useState(false);
  const scrollRef = useRef(null);
  const scrollPosRef = useRef(null);
  const pendingScrollRef = useRef(0);
  const headerCheckRef = useRef(null);

  const query = search.trim().toLowerCase();
  const inCategory = items.filter((item) => catFilter === "All" || item.category === catFilter);
  const filtered = inCategory.filter((item) => matchesStatus(item, statusFilter) && matchesSearch(item, query));
  const tabCounts = {
    all: inCategory.length,
    unprinted: inCategory.filter((item) => !item.isPrinted).length,
    printed: inCategory.filter((item) => item.isPrinted).length,
    reprint: inCategory.filter((item) => item.needsReprint).length,
  };
  const categoryCounts = items.reduce((counts, item) => {
    counts[item.category] = (counts[item.category] || 0) + 1;
    return counts;
  }, {});

  const selectedVisible = filtered.filter((item) => selectedIds.has(keyOf(item)));
  const selectedCount = selectedVisible.length;
  const allVisibleSelected = filtered.length > 0 && selectedCount === filtered.length;
  const someVisibleSelected = selectedCount > 0 && !allVisibleSelected;
  const hasRows = filtered.length > 0;

  // Labels still to print: never printed, or marked worn.
  const toPrintItems = items.filter((item) => item.needsReprint || !item.isPrinted);
  const toPrintLabels = toPrintItems.reduce((sum, item) => sum + labelCountFor(item), 0);

  const activeFilters = [
    catFilter !== "All" && { key: "cat", label: catFilter, kind: "category", clear: () => setCatFilter("All") },
    query && { key: "search", label: search.trim(), kind: "search", clear: () => setSearch("") },
    statusFilter !== "all" && {
      key: "status",
      label: STATUS_TABS.find((tab) => tab.id === statusFilter)?.label,
      kind: "print state",
      clear: () => setStatusFilter("all"),
    },
  ].filter(Boolean);

  // Selection follows the visible rows: when a filter hides a selected item, it is dropped from the selection.
  const visibleSignature = JSON.stringify(filtered.map(keyOf));
  useEffect(() => {
    const visible = new Set(JSON.parse(visibleSignature));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set();
      for (const key of prev) {
        if (visible.has(key)) next.add(key);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [visibleSignature]);

  // Restore the saved view once, in an effect. The save below waits for hydrated, so the defaults never overwrite it.
  useEffect(() => {
    const saved = readSavedView();
    if (saved) {
      if (typeof saved.search === "string") setSearch(saved.search);
      if (CATEGORIES.includes(saved.category)) setCatFilter(saved.category);
      if (STATUS_IDS.includes(saved.status)) setStatusFilter(saved.status);
      if (typeof saved.scrollTop === "number") pendingScrollRef.current = saved.scrollTop;
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    writeSavedView({ search, category: catFilter, status: statusFilter });
  }, [hydrated, search, catFilter, statusFilter]);

  // Once the rows exist and the filters are applied, return to the scroll position the user left.
  useEffect(() => {
    const el = scrollRef.current;
    if (!hydrated || !loaded || !el || !pendingScrollRef.current) return;
    el.scrollTop = pendingScrollRef.current;
    pendingScrollRef.current = 0;
  }, [hydrated, loaded, hasRows]);

  // Remember the scroll position when the user leaves the Library. Only a real scroll is saved.
  useEffect(
    () => () => {
      if (scrollPosRef.current !== null) writeSavedView({ scrollTop: scrollPosRef.current });
    },
    []
  );

  // Indeterminate state cannot be set in markup; it is set on the element after each render.
  useEffect(() => {
    if (headerCheckRef.current) headerCheckRef.current.indeterminate = someVisibleSelected;
  });

  // Escape clears the selection, unless a dialog is open (the dialog owns Escape then).
  useEffect(() => {
    if (selectedCount === 0 || itemModal || confirm) return undefined;
    function onKeyDown(event) {
      if (event.key !== "Escape" || document.querySelector('[aria-modal="true"]')) return;
      setSelectedIds(new Set());
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selectedCount, itemModal, confirm]);

  const onScroll = (event) => {
    scrollPosRef.current = event.currentTarget.scrollTop;
  };

  const isQueued = (item) =>
    (item.id != null && queuedKeys.has(String(item.id))) || (item.sku != null && queuedKeys.has(String(item.sku)));

  const toggleSelect = (key) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const toggleSelectAll = () => setSelectedIds(allVisibleSelected ? new Set() : new Set(filtered.map(keyOf)));

  const clearFilters = () => {
    setSearch("");
    setCatFilter("All");
    setStatusFilter("all");
  };

  // One numbered label per unit owned: a quantity of 3 queues CAM-FX3-01, -02 and -03.
  // The App shows the success or "already queued" message itself, so this does not toast.
  const queueItem = (item) => {
    const count = labelCountFor(item);
    const sequence = count > 1 ? { enabled: true } : null;
    return (
      Number(
        onAddToQueue(item, suggestTemplate(item.category, item.name), count, sequence, null, { wholeSet: true })
      ) || 0
    );
  };

  // Opens every selected item in the Designer together. The selection is cleared, as the queue actions do.
  const handleBulkDesign = () => {
    const batch = batchFromSelection(items, new Set(selectedVisible.map(keyOf)));
    if (batch.length === 0) return;
    setSelectedIds(new Set());
    onOpenDesignerBatch(batch, suggestTemplate(batch[0].category, batch[0].name));
  };

  const handleBulkQueue = (openPrint) => {
    if (selectedVisible.length === 0) return;
    const labels = selectedVisible.reduce((sum, item) => sum + queueItem(item), 0);
    showToast(labels ? `Added ${labels} label(s) to print queue` : "Those labels are already in the print queue");
    setSelectedIds(new Set());
    if (openPrint === true && onOpenPrintQueue) onOpenPrintQueue();
  };

  const confirmQueueUnprinted = () => {
    const labels = toPrintItems.reduce((sum, item) => sum + queueItem(item), 0);
    showToast(
      labels
        ? `Added ${labels} label(s) for unprinted or worn items to print queue`
        : "Those labels are already in the print queue"
    );
    setConfirm(null);
  };

  const handleBulkMarkPrinted = (printed) => {
    const keys = new Set(selectedVisible.map(keyOf));
    setItems((prev) =>
      prev.map((i) =>
        keys.has(keyOf(i)) ? { ...i, isPrinted: printed, ...(printed ? { needsReprint: false } : {}) } : i
      )
    );
    showToast(`Marked ${keys.size} items as ${printed ? "printed" : "unprinted"}`);
    setSelectedIds(new Set());
  };

  const confirmDelete = () => {
    const keys = new Set(confirm.keys);
    setItems((prev) => prev.filter((i) => !keys.has(keyOf(i))));
    showToast(`Deleted ${keys.size} items`);
    setSelectedIds(new Set());
    setConfirm(null);
  };

  const exportRows = (kind) => {
    const done = kind === "excel" ? exportItemsToExcel(filtered) : exportItemsToCsv(filtered);
    if (done)
      showToast(`Exported ${plural(filtered.length, "item", "items")} to ${kind === "excel" ? XLSX_NAME : CSV_NAME}`);
  };

  const openAdd = () => setItemModal({ item: null });
  const openEdit = (item) => setItemModal({ item });

  const exportItems = [
    {
      id: "excel",
      label: hasRows ? "Export to Excel" : "Export to Excel (no rows)",
      icon: FileSpreadsheet,
      disabled: !hasRows,
      onSelect: () => exportRows("excel"),
    },
    {
      id: "csv",
      label: hasRows ? "Export to CSV" : "Export to CSV (no rows)",
      icon: Download,
      disabled: !hasRows,
      onSelect: () => exportRows("csv"),
    },
  ];

  const statusChips = (item, queued) => {
    const chips = [];
    if (item.needsReprint)
      chips.push(
        <StatusChip key="print" tone="amber">
          Needs reprint
        </StatusChip>
      );
    else if (item.isPrinted)
      chips.push(
        <StatusChip key="print" tone="green">
          Printed
        </StatusChip>
      );
    else
      chips.push(
        <StatusChip key="print" tone="gray">
          Not printed
        </StatusChip>
      );
    if (queued)
      chips.push(
        <StatusChip key="queue" tone="blue">
          In queue
        </StatusChip>
      );
    return <div className="lib-chips">{chips}</div>;
  };

  // Phones give the queue action 56 px (the page's main verb there); tables keep the compact 44 px form.
  const queueButton = (item, queued, { tall = false, className } = {}) => (
    <Button
      data-testid="queue-item"
      variant="secondary"
      size={tall ? "md" : "sm"}
      tall={tall}
      className={className}
      disabled={queued}
      leftIcon={queued ? <CheckCircle2 size={16} /> : <Plus size={16} />}
      onClick={() => queueItem(item)}
    >
      {queued ? "Added" : "Add to queue"}
    </Button>
  );

  const renderRow = (item) => {
    const key = keyOf(item);
    const checked = selectedIds.has(key);
    const suggested = suggestTemplate(item.category, item.name);
    const tpl = TEMPLATES[suggested];
    const queued = isQueued(item);
    return (
      <tr key={key} data-selected={checked ? "true" : undefined}>
        <td className="lib-col-check">
          <label className="lib-hit">
            <span className="sr-only">Select {item.name}</span>
            <input type="checkbox" checked={checked} onChange={() => toggleSelect(key)} />
          </label>
        </td>
        <td className="lib-sku">{item.sku}</td>
        <td>
          <div className="lib-name" title={item.name}>
            {item.name}
          </div>
          <div className="lib-cat-inline">
            <CategoryTypeBadge category={item.category} name={item.name} compact neutral />
          </div>
        </td>
        <td className="lib-col-cat">
          <CategoryTypeBadge category={item.category} name={item.name} compact />
        </td>
        <td className="lib-col-size">
          {tpl ? (
            <>
              {tpl.name} · {tpl.size}
            </>
          ) : null}
        </td>
        <td>{statusChips(item, queued)}</td>
        <td className="lib-col-actions">
          <div className="lib-row-actions">
            <Button
              variant="ghost"
              size="sm"
              className="lib-wide-only"
              leftIcon={<Palette size={16} />}
              onClick={() => onOpenDesigner(item, suggested)}
            >
              Design
            </Button>
            {queueButton(item, queued)}
            <IconButton ariaLabel={`Edit ${item.name}`} className="lib-wide-only" onClick={() => openEdit(item)}>
              <Edit3 size={16} aria-hidden="true" focusable="false" />
            </IconButton>
            <div className="lib-narrow-only">
              <Menu
                label="More"
                ariaLabel={`More actions for ${item.name}`}
                items={[
                  { id: "design", label: "Design", icon: Palette, onSelect: () => onOpenDesigner(item, suggested) },
                  { id: "edit", label: "Edit", icon: Edit3, onSelect: () => openEdit(item) },
                ]}
              />
            </div>
          </div>
        </td>
      </tr>
    );
  };

  const renderCard = (item) => {
    const key = keyOf(item);
    const checked = selectedIds.has(key);
    const suggested = suggestTemplate(item.category, item.name);
    const tpl = TEMPLATES[suggested];
    const queued = isQueued(item);
    return (
      <div key={key} className="ui-rowcard lib-card" data-selected={checked ? "true" : undefined}>
        <label className="lib-hit">
          <span className="sr-only">Select {item.name}</span>
          <input type="checkbox" checked={checked} onChange={() => toggleSelect(key)} />
        </label>
        <div className="lib-card-main">
          <div className="lib-card-name" title={item.name}>
            {item.name}
          </div>
          <div className="lib-sku">{item.sku}</div>
          {tpl && (
            <div className="lib-card-meta">
              {tpl.name} · {tpl.size}
              {labelCountFor(item) > 1 ? ` · ${labelCountFor(item)} units` : ""}
            </div>
          )}
          {statusChips(item, queued)}
          <div className="lib-card-actions">
            {queueButton(item, queued, { tall: true, className: "lib-card-queue" })}
            <Button
              variant="secondary"
              leftIcon={<Palette size={16} />}
              onClick={() => onOpenDesigner(item, suggested)}
            >
              Design
            </Button>
            <IconButton ariaLabel={`Edit ${item.name}`} onClick={() => openEdit(item)}>
              <Edit3 size={18} aria-hidden="true" focusable="false" />
            </IconButton>
          </div>
        </div>
      </div>
    );
  };

  const bulkBar = (
    <div className="lib-bulk" role="region" aria-label="Selection actions">
      <p className="lib-bulk-count" role="status">
        {selectedCount} selected
      </p>
      <div className="lib-bulk-actions">
        <Button variant="secondary" onClick={() => setSelectedIds(new Set())}>
          Clear
        </Button>
        <Button variant="secondary" leftIcon={<Palette size={16} />} onClick={handleBulkDesign}>
          Design {selectedCount} selected
        </Button>
        <Button variant="primary" leftIcon={<Plus size={16} />} onClick={() => handleBulkQueue(false)}>
          Add to Print Queue
        </Button>
        <Menu
          label="More"
          ariaLabel="More selection actions"
          items={[
            { id: "add-open", label: "Add and open Print Queue", icon: Plus, onSelect: () => handleBulkQueue(true) },
            {
              id: "mark-printed",
              label: "Mark printed",
              icon: CheckCircle2,
              group: "Print state",
              onSelect: () => handleBulkMarkPrinted(true),
            },
            {
              id: "mark-unprinted",
              label: "Mark unprinted",
              icon: Clock,
              group: "Print state",
              onSelect: () => handleBulkMarkPrinted(false),
            },
          ]}
        />
        <span className="lib-bulk-sep" aria-hidden="true" />
        <Button
          variant="danger"
          leftIcon={<Trash2 size={16} />}
          onClick={() =>
            setConfirm({ kind: "delete", keys: selectedVisible.map(keyOf), count: selectedVisible.length })
          }
        >
          Delete
        </Button>
      </div>
    </div>
  );

  const addPrimary = !(isPhone && selectedCount > 0);

  let body;
  if (!loaded) {
    body = <Skeleton height={56} count={6} gap={8} />;
  } else if (!hasRows) {
    body = (
      <div role="status">
        {items.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title="No items yet."
            actions={
              <>
                <Button variant="primary" leftIcon={<Plus size={16} />} onClick={openAdd}>
                  Add item
                </Button>
                {onOpenImport && (
                  <Button variant="secondary" onClick={onOpenImport}>
                    Import a spreadsheet
                  </Button>
                )}
              </>
            }
          >
            Add an item by hand, or import a spreadsheet to fill the library.
          </EmptyState>
        ) : (
          <EmptyState
            icon={Search}
            title={query ? `No items match "${search.trim()}".` : "No items match these filters."}
            actions={
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        )}
      </div>
    );
  } else if (isPhone) {
    body = (
      <div className="lib-cards" ref={scrollRef} onScroll={onScroll}>
        {filtered.map(renderCard)}
      </div>
    );
  } else {
    body = (
      <div className="ui-table-wrap" ref={scrollRef} onScroll={onScroll}>
        <table className="ui-table lib-table">
          <caption className="sr-only">Equipment library, {plural(filtered.length, "item", "items")} shown</caption>
          <thead>
            <tr>
              <th scope="col" className="lib-col-check">
                <label className="lib-hit">
                  <span className="sr-only">Select all {filtered.length} shown</span>
                  <input ref={headerCheckRef} type="checkbox" checked={allVisibleSelected} onChange={toggleSelectAll} />
                </label>
              </th>
              <th scope="col">SKU</th>
              <th scope="col">Item</th>
              <th scope="col" className="lib-col-cat">
                Category
              </th>
              <th scope="col" className="lib-col-size">
                Recommended size
              </th>
              <th scope="col">Status</th>
              <th scope="col" className="lib-col-actions">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>{filtered.map(renderRow)}</tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="lib">
      <div className="lib-head">
        {selectedCount > 0 && !isPhone ? (
          bulkBar
        ) : (
          <div className="lib-row">
            <p className="lib-count">
              Showing {filtered.length} of {plural(items.length, "item", "items")}
            </p>
            <div className="lib-actions">
              <Menu label="Export" icon={Download} items={exportItems} />
              <Menu
                label="More"
                items={[
                  {
                    id: "queue-unprinted",
                    label: `Queue unprinted & worn (${toPrintItems.length})`,
                    icon: Plus,
                    disabled: toPrintItems.length === 0,
                    onSelect: () => setConfirm({ kind: "queue" }),
                  },
                ]}
              />
              <Button
                data-testid="add-item"
                variant={addPrimary ? "primary" : "secondary"}
                leftIcon={<Plus size={16} />}
                onClick={openAdd}
              >
                Add item
              </Button>
            </div>
          </div>
        )}

        <Tabs
          ariaLabel="Print state"
          items={STATUS_TABS.map((tab) => ({ ...tab, count: tabCounts[tab.id] }))}
          value={statusFilter}
          onChange={setStatusFilter}
        />

        <div className="lib-tools">
          <div className="ui-search lib-search">
            <Search size={18} aria-hidden="true" focusable="false" />
            <input
              type="text"
              inputMode="search"
              enterKeyHint="search"
              className="ui-input"
              aria-label="Search library"
              placeholder="Search name, SKU or category"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button type="button" className="ui-search-clear" aria-label="Clear search" onClick={() => setSearch("")}>
                <X size={18} aria-hidden="true" focusable="false" />
              </button>
            )}
          </div>
          <select
            className="ui-select lib-cat"
            aria-label="Category"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
          >
            <option value="All">All categories ({items.length})</option>
            {CATEGORIES.filter((c) => c !== "All").map((c) => (
              <option key={c} value={c}>
                {c} ({categoryCounts[c] || 0})
              </option>
            ))}
          </select>
        </div>

        {activeFilters.length > 0 && (
          <div className="lib-active">
            <span>{plural(activeFilters.length, "filter", "filters")} applied</span>
            {activeFilters.map((filter) => (
              <button
                key={filter.key}
                type="button"
                className="ui-chip"
                aria-label={`Remove ${filter.kind} filter: ${filter.label}`}
                onClick={filter.clear}
              >
                {filter.label}
                <X size={14} aria-hidden="true" focusable="false" />
              </button>
            ))}
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear all
            </Button>
          </div>
        )}
      </div>

      <div className="lib-scroll">{body}</div>

      {selectedCount > 0 && isPhone && <div className="lib-dock">{bulkBar}</div>}

      {itemModal && (
        <ItemModal
          isOpen
          onClose={() => setItemModal(null)}
          item={itemModal.item}
          existingItems={items}
          onSave={(savedItem) => {
            const editing = itemModal.item;
            if (editing) {
              setItems((prev) => prev.map((i) => (keyOf(i) === keyOf(editing) ? savedItem : i)));
              showToast("Item updated successfully");
            } else {
              setItems((prev) => [savedItem, ...prev]);
              showToast("New item created successfully");
            }
            setItemModal(null);
          }}
        />
      )}

      {confirm?.kind === "delete" && (
        <ConfirmDialog
          isOpen
          onClose={() => setConfirm(null)}
          onConfirm={confirmDelete}
          title={`Delete ${plural(confirm.count, "item", "items")}?`}
          message="This cannot be undone. Printed history is kept."
          cancelText="Keep items"
          confirmText={`Delete ${plural(confirm.count, "item", "items")}`}
          variant="danger"
        />
      )}

      {confirm?.kind === "queue" && (
        <ConfirmDialog
          isOpen
          onClose={() => setConfirm(null)}
          onConfirm={confirmQueueUnprinted}
          title="Add to Print Queue?"
          message={`Add ${plural(toPrintItems.length, "item", "items")} (about ${plural(toPrintLabels, "label", "labels")}) to the Print Queue? Scope: whole library.`}
          cancelText="Cancel"
          confirmText="Add to Print Queue"
          variant="primary"
        />
      )}
    </div>
  );
}

export default LibraryView;

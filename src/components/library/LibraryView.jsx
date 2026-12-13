import React, { useState, useEffect } from "react";
import {
  C,
  STORE_KEYS,
  suggestTemplate,
  TEMPLATES,
  TEMPLATE_IDS,
  SIZE_GROUPS,
  uid,
  labelCountFor,
} from "../../config/tokens.js";
import { CategoryTypeBadge, CategoryTypeIcon } from "../common/Icons.jsx";
import { CONCEPT_ICONS, Icon } from "../common/Icon.jsx";
import { Modal } from "../common/Modal.jsx";
import { CustomSizeEditor } from "./CustomSizeEditor.jsx";
import { isCustomTemplateId, parseCustomTemplate } from "../../utils/customTemplate.js";
import { exportItemsToExcel, exportItemsToCsv } from "../../utils/exportUtils.js";
import {
  preferredSizes,
  libraryCategories,
  normalizeBatchPreference,
  quickEditMetadata,
  togglePreferredSize,
  rowQueueRequest,
} from "../../utils/libraryBatch.js";
import { batchFromSelection } from "../../utils/designerBatch.js";
import { InlineField } from "./InlineField.jsx";
import { ProductSizeAdvisory } from "./ProductSizeAdvisory.jsx";
import { storeLoadChecked, storeSave } from "../../utils/storage.js";
import { isOsUnit } from "../../utils/osUnitImport.js";
import { makeSku, takenSkus } from "../../utils/skuGenerator.js";

// A quantity typed into the item form: whole number, never below 1.
const parseQuantity = (text) => {
  const n = parseInt(text, 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
};

// The outline of a label's shape, for its size chip: rectangle, square, circle or oval.
const shapeOf = (t) =>
  t.shape === "circle" ? "circle" : t.shape === "oval" ? "oval" : t.w === t.h ? "square" : "rect";

// A size chip's text. Round and square chips name their shape, since the dimensions alone do not show it.
const chipText = (t) => {
  if (t.custom) return t.shape === "circle" ? `Custom ${t.w} mm` : `Custom ${t.w}×${t.h}`;
  if (t.shape === "circle") return `Round ${t.w}`;
  if (t.shape === "oval") return `Oval ${t.w}×${t.h}`;
  if (t.w === t.h) return `Square ${t.w}`;
  return `${t.w}×${t.h}`;
};

function ShapeGlyph({ shape }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.2, "aria-hidden": "true" };
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" style={{ marginRight: 4, verticalAlign: "-1px" }}>
      {shape === "circle" && <circle cx="5" cy="5" r="4" {...common} />}
      {shape === "oval" && <ellipse cx="5" cy="5" rx="4.5" ry="2.6" {...common} />}
      {shape === "square" && <rect x="1.5" y="1.5" width="7" height="7" {...common} />}
      {shape === "rect" && <rect x="0.8" y="2.7" width="8.4" height="4.6" {...common} />}
    </svg>
  );
}

// Column headings that sort the list, and the value each one sorts by.
const SORT_COLUMNS = {
  SKU: "sku",
  "Equipment Name": "name",
  Category: "category",
  Qty: "qty",
  Status: "status",
};

const sortValue = (item, key) => {
  if (key === "qty") return labelCountFor(item);
  if (key === "status") return item.needsReprint ? 2 : item.isPrinted ? 1 : 0; // not printed, printed, needs reprint
  if (key === "name") return String(item.name ?? "");
  if (key === "category") return String(item.category ?? "");
  return String(item.sku ?? "");
};

// Sorts a copy of the list by one column. Equal values keep their order, so the list stays steady when reversed.
export function sortItems(list, { key, dir }) {
  if (!key) return list;
  const sign = dir === "desc" ? -1 : 1;
  return list
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const x = sortValue(a.item, key);
      const y = sortValue(b.item, key);
      const order =
        typeof x === "number" ? x - y : x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" });
      return order !== 0 ? order * sign : a.index - b.index;
    })
    .map(({ item }) => item);
}

export function LibraryView({
  items,
  setItems,
  onOpenDesigner,
  onOpenDesignerBatch,
  onAddToQueue,
  onAddLibraryBatch,
  showToast,
  isPhone,
  settings,
  onOpenPrintQueue,
}) {
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("All");
  const [categoriesOpen, setCategoriesOpen] = useState(true);
  const [customEdit, setCustomEdit] = useState(null); // { item, id } where id is null for a new custom size
  const [openSizeRows, setOpenSizeRows] = useState(new Set()); // rows showing every size, not only the chosen ones
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sort, setSort] = useState({ key: null, dir: "asc" });
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "printed" | "unprinted"
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [batchTarget, setBatchTarget] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [batchSizes, setBatchSizes] = useState([]);
  const [batchQty, setBatchQty] = useState({});
  const [batchMode, setBatchMode] = useState("copies");
  const [savedBatch, setSavedBatch] = useState(null);
  const [prefReady, setPrefReady] = useState(false);
  const [prefError, setPrefError] = useState("");
  const [quickEdit, setQuickEdit] = useState(null);
  const [quickError, setQuickError] = useState("");
  const categories = libraryCategories(items);

  useEffect(() => {
    let live = true;
    storeLoadChecked(STORE_KEYS.libraryBatchPreference).then((r) => {
      if (!live) return;
      if (!r.ok) {
        setPrefError(r.error);
        return;
      }
      const pref = normalizeBatchPreference(r.value);
      if (r.value !== null && !pref) {
        setPrefError("Saved batch preference is invalid. Existing data has been left untouched.");
        return;
      }
      setSavedBatch(pref);
      setPrefReady(true);
    });
    return () => {
      live = false;
    };
  }, []);

  const beginQuickEdit = (item) => {
    if (isOsUnit(item)) return;
    setQuickEdit({
      id: item.id,
      sku: item.sku,
      name: item.name || "",
      category: item.category || "Other",
      quantity: labelCountFor(item),
    });
    setQuickError("");
  };

  const commitQuickEdit = () => {
    try {
      const item = items.find((i) => i.id === quickEdit?.id && i.sku === quickEdit?.sku);
      if (!item) throw Error("Equipment identity has changed. Reopen the editor.");
      const changed = quickEditMetadata(item, quickEdit);
      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id && i.sku === item.sku
            ? { ...i, name: changed.name, category: changed.category, quantity: changed.quantity }
            : i
        )
      );
      setQuickEdit(null);
      showToast("Equipment details updated. Existing queued artwork is unchanged.");
    } catch (error) {
      setQuickError(error.message);
    }
  };

  const batchItems = batchTarget === null ? [] : items.filter((i) => batchTarget.includes(i.id || i.sku));

  const openSizes = (rows) => {
    if (!rows.length) return;
    setBatchTarget(rows.map((i) => i.id || i.sku));
    const pref = rows.length > 1 ? savedBatch : null;
    setBatchSizes(rows.length === 1 ? preferredSizes(rows[0]) : pref?.sizes || []);
    setBatchQty(pref?.quantities || {});
    setBatchMode(pref?.mode || "copies");
  };

  const toggleSize = (id) =>
    setBatchSizes((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const qtyFor = (id) => batchQty[id] ?? 1;
  const validQty = (id) => {
    const n = Number(qtyFor(id));
    return Number.isInteger(n) && n >= 1 && n <= 500;
  };

  const rememberBatch = async () => {
    if (!prefReady) return;
    const pref = normalizeBatchPreference({
      sizes: batchSizes,
      mode: batchMode,
      quantities: batchMode === "copies" ? Object.fromEntries(batchSizes.map((id) => [id, Number(qtyFor(id))])) : {},
    });
    if (!pref) {
      showToast("Choose valid sizes and quantities first.", "error");
      return;
    }
    const saved = await storeSave(STORE_KEYS.libraryBatchPreference, pref);
    if (saved.ok) {
      setSavedBatch(pref);
      showToast("Bulk size and quantity defaults saved.");
    } else {
      showToast(saved.error || "Could not save bulk defaults.", "error");
    }
  };

  const batchInvalid =
    !batchItems.length ||
    batchItems.some(isOsUnit) ||
    !batchSizes.length ||
    (batchMode === "inventory" && batchSizes.length !== 1) ||
    (batchMode === "copies" ? !batchSizes.every(validQty) : batchItems.some((i) => labelCountFor(i) > 500));
  const batchTotal =
    batchMode === "copies"
      ? batchItems.length * batchSizes.reduce((n, id) => n + (Number(qtyFor(id)) || 0), 0)
      : batchItems.reduce((n, i) => n + labelCountFor(i), 0) * batchSizes.length;

  const submitSizes = (open) => {
    if (batchInvalid) return;
    const requests = batchItems.map((item) => ({
      item,
      sizes: batchSizes,
      mode: batchMode,
      quantities: Object.fromEntries(batchSizes.map((id) => [id, Number(qtyFor(id))])),
    }));
    if (onAddLibraryBatch?.(requests)) {
      setBatchTarget(null);
      setSelectedIds(new Set());
      if (open) onOpenPrintQueue?.();
    }
  };

  const saveSizes = () => {
    if (batchItems.length !== 1 || !batchSizes.length || batchItems.some(isOsUnit)) return;
    const key = batchItems[0].id || batchItems[0].sku;
    setItems((prev) =>
      prev.map((i) => ((i.id || i.sku) === key ? { ...i, preferredStickerSizes: [...batchSizes] } : i))
    );
    showToast("Preferred sticker sizes saved.");
  };

  // Filter items
  const toggleSort = (key) =>
    setSort((prev) => (prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));

  const filtered = sortItems(
    items.filter((item) => {
      const matchCat =
        catFilter === "All" ||
        String(item.category ?? "")
          .trim()
          .toLowerCase() === catFilter.toLowerCase();
      const matchStatus =
        statusFilter === "all" ||
        (statusFilter === "printed" && item.isPrinted) ||
        (statusFilter === "unprinted" && !item.isPrinted) ||
        (statusFilter === "reprint" && item.needsReprint);
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        (item.name && item.name.toLowerCase().includes(q)) ||
        (item.sku && item.sku.toLowerCase().includes(q)) ||
        (item.category && item.category.toLowerCase().includes(q));
      return matchCat && matchStatus && matchSearch;
    }),
    sort
  );

  const allSelected = filtered.length > 0 && filtered.every((i) => selectedIds.has(i.id || i.sku));
  const visibleIds = new Set(filtered.map((i) => i.id || i.sku));
  const hiddenSelected = [...selectedIds].filter((id) => !visibleIds.has(id)).length;

  const toggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of visibleIds) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const toggleSelect = (id) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  // One numbered label per unit owned: a quantity of 3 queues CAM-FX3-01, -02 and -03.
  // A row with one saved size queues in that size; with several, in each of them.
  const queueItem = (item) => {
    const count = labelCountFor(item);
    const sequence = count > 1 ? { enabled: true } : null;
    return onAddToQueue(item, preferredSizes(item)[0], count, sequence, null, { wholeSet: true });
  };

  // Returns how many labels were added, or null if the batch was refused (the app has said why).
  // The multi-size batch goes first: it replaces the queue, and the single-size adds build on it.
  const queueRows = (rows) => {
    // Custom sizes are preview only for now. Checked first, so no row of the batch is queued.
    if (rows.some((i) => preferredSizes(i).some((id) => isCustomTemplateId(id)))) {
      showToast("Custom sizes are preview only for now. Remove them from the row to queue it.", "error");
      return null;
    }
    const multi = rows.filter((i) => preferredSizes(i).length > 1);
    let added = 0;
    if (multi.length) {
      const result = onAddLibraryBatch?.(multi.map(rowQueueRequest), { quiet: true });
      if (!result) return null;
      added += result.added;
    }
    // Every other row is still queued. A refused row has already said why, so the result is null for the caller.
    let refused = false;
    for (const item of rows) {
      if (preferredSizes(item).length !== 1) continue;
      const result = queueItem(item);
      if (result === false) refused = true;
      else added += result;
    }
    return refused ? null : added;
  };

  const handleQueueOne = (item) => {
    const added = queueRows([item]);
    if (added === null) return;
    const sizes = preferredSizes(item).length;
    if (!added) showToast(`${item.name} is already in the print queue`);
    else if (sizes > 1) showToast(`Added ${added} labels of ${item.name} in ${sizes} sizes`);
    else showToast(added > 1 ? `Added ${added} numbered labels of ${item.name}` : `Added ${item.name} to print queue`);
  };

  // Opens every selected item in the Designer together. The selection is cleared, as the queue actions do.
  const handleBulkDesign = () => {
    const batch = batchFromSelection(items, selectedIds);
    if (batch.length === 0) return;
    setSelectedIds(new Set());
    onOpenDesignerBatch(batch, suggestTemplate(batch[0].category, batch[0].name));
  };

  const handleBulkQueue = (openPrint) => {
    const toQueue = items.filter((i) => selectedIds.has(i.id || i.sku));
    if (toQueue.length === 0) return;
    const labels = queueRows(toQueue);
    if (labels === null) return;
    showToast(labels ? `Added ${labels} label(s) to print queue` : "Those labels are already in the print queue");
    setSelectedIds(new Set());
    if (openPrint === true && onOpenPrintQueue) onOpenPrintQueue();
  };

  // Labels still to print: never printed, or marked worn. One button queues them all.
  const toPrintItems = items.filter((i) => i.needsReprint || !i.isPrinted);
  const handleQueueToPrint = () => {
    if (toPrintItems.length === 0) return;
    const labels = queueRows(toPrintItems);
    if (labels === null) return;
    showToast(
      labels
        ? `Added ${labels} label(s) for unprinted or worn items to print queue`
        : "Those labels are already in the print queue"
    );
  };

  // A size chip on a row turns that size on or off for the item, and is remembered with it.
  const setRowSize = (item, templateId) => {
    try {
      const before = preferredSizes(item);
      const sizes = togglePreferredSize(item, templateId);
      if (sizes.length === before.length && sizes.every((id, n) => id === before[n])) {
        showToast("Keep at least one size. Choose another size first.", "error");
        return;
      }
      const key = item.id || item.sku;
      setItems((prev) => prev.map((i) => ((i.id || i.sku) === key ? { ...i, preferredStickerSizes: sizes } : i)));
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  // Adds a custom size to a row, or swaps the edited one for its new geometry. A row keeps each size once.
  const saveCustomSize = (item, newId, oldId = null) => {
    const current = preferredSizes(item);
    if (newId !== oldId && current.includes(newId)) {
      showToast("That custom size is already on this row.", "error");
      return;
    }
    const sizes = oldId ? current.map((s) => (s === oldId ? newId : s)) : [...current, newId];
    const key = item.id || item.sku;
    setItems((prev) => prev.map((i) => ((i.id || i.sku) === key ? { ...i, preferredStickerSizes: sizes } : i)));
    setCustomEdit(null);
    showToast(
      oldId ? "Custom size updated. It is preview only for now." : "Custom size added. It is preview only for now."
    );
  };

  // Takes a custom size off a row. The row keeps at least one size, as with the standard ones.
  const removeCustomSize = (item, id) => {
    const sizes = preferredSizes(item).filter((s) => s !== id);
    if (!sizes.length) {
      showToast("Keep at least one size. Choose another size first.", "error");
      return;
    }
    const key = item.id || item.sku;
    setItems((prev) => prev.map((i) => ((i.id || i.sku) === key ? { ...i, preferredStickerSizes: sizes } : i)));
  };

  // Saves one edited field from the table. Only that field changes on the item.
  const commitField = (item, patch) => {
    try {
      const changed = quickEditMetadata(item, {
        name: item.name,
        category: item.category || "Other",
        quantity: labelCountFor(item),
        ...patch,
      });
      const fields = Object.fromEntries(Object.keys(patch).map((k) => [k, changed[k]]));
      setItems((prev) => prev.map((i) => (i.id === item.id && i.sku === item.sku ? { ...i, ...fields } : i)));
      return true;
    } catch (error) {
      showToast(error.message, "error");
      return false;
    }
  };

  const toggleSizeRow = (key) =>
    setOpenSizeRows((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  // A row lists only its chosen sizes, as plain labels, so it stays one line tall. "+N" opens the full set to change.
  const renderSizeChips = (item) => {
    const rowKey = item.id || item.sku;
    const chosen = preferredSizes(item);
    const suggested = suggestTemplate(item.category, item.name);
    const groupIds = SIZE_GROUPS.map((g) => g.templateId);
    const allIds = [...groupIds, ...chosen.filter((id) => !groupIds.includes(id))];
    const locked = isOsUnit(item);
    const open = !locked && openSizeRows.has(rowKey);
    const ids = open ? allIds : allIds.filter((id) => chosen.includes(id));
    const hiddenCount = allIds.length - chosen.length;
    return (
      <div
        role="group"
        aria-label={`Sticker sizes for ${item.sku}`}
        style={{ display: "flex", flexWrap: "wrap", gap: 4, minWidth: open ? 230 : 116, maxWidth: 230 }}
      >
        {ids.map((id) => {
          const custom = isCustomTemplateId(id);
          const t = custom ? parseCustomTemplate(id) : TEMPLATES[id];
          const label = (
            <>
              <ShapeGlyph shape={shapeOf(t)} />
              {chipText(t)}
              {id === suggested ? " ★" : ""}
            </>
          );
          const title = `${t.name} (${t.size})${id === suggested ? " · suggested" : ""}${locked ? " · set by Rental OS" : ""}${custom ? " · preview only" : ""}`;
          if (!open) {
            return (
              <span key={id} className="library-size-chip library-size-chosen" title={title}>
                {label}
              </span>
            );
          }
          return (
            <span key={id} style={{ display: "inline-flex", gap: 2 }}>
              <button
                type="button"
                className="library-size-chip"
                aria-pressed={chosen.includes(id)}
                aria-label={`${t.name} for ${item.sku}`}
                title={title}
                onClick={() => setRowSize(item, id)}
              >
                {label}
              </button>
              {custom && (
                <>
                  <button
                    type="button"
                    className="library-size-chip"
                    aria-label={`Edit ${t.name} for ${item.sku}`}
                    onClick={() => setCustomEdit({ item, id })}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="library-size-chip"
                    aria-label={`Remove ${t.name} for ${item.sku}`}
                    onClick={() => removeCustomSize(item, id)}
                  >
                    ×
                  </button>
                </>
              )}
            </span>
          );
        })}
        {open && (
          <button
            type="button"
            className="library-size-chip"
            data-testid="add-custom-size"
            aria-label={`Add a custom size for ${item.sku}`}
            onClick={() => setCustomEdit({ item, id: null })}
          >
            + Custom Size
          </button>
        )}
        {!locked && (
          <button
            key="toggle-sizes"
            type="button"
            className="library-size-chip"
            aria-expanded={open}
            aria-label={`${open ? "Show fewer" : "Change"} sizes for ${item.sku}`}
            title={open ? "Show only the chosen sizes" : "Show every size"}
            onClick={() => toggleSizeRow(rowKey)}
          >
            {open ? "Less" : hiddenCount > 0 ? `+${hiddenCount}` : "Change"}
          </button>
        )}
      </div>
    );
  };

  const handleBulkMarkPrinted = (printed) => {
    setItems((prev) =>
      prev.map((i) =>
        selectedIds.has(i.id || i.sku) ? { ...i, isPrinted: printed, ...(printed ? { needsReprint: false } : {}) } : i
      )
    );
    showToast(`Marked ${selectedIds.size} items as ${printed ? "printed" : "unprinted"}`);
    setSelectedIds(new Set());
  };

  const cardButton = {
    flex: 1,
    padding: 10,
    background: "var(--control)",
    color: C.white,
    border: `1px solid ${C.border}`,
    borderRadius: 6,
    fontSize: 13,
    cursor: "pointer",
  };

  const renderQuickFields = (item) =>
    quickEdit?.id === item.id && quickEdit?.sku === item.sku ? (
      <div data-testid="quick-edit-fields" style={{ display: "grid", gap: 5, minWidth: 0 }}>
        <label style={{ fontSize: 11 }}>
          Name
          <input
            aria-label="Quick edit name"
            style={{ width: "100%", boxSizing: "border-box" }}
            value={quickEdit.name}
            onChange={(e) => setQuickEdit((prev) => ({ ...prev, name: e.target.value }))}
          />
        </label>
        <label style={{ fontSize: 11 }}>
          Category
          <input
            aria-label="Quick edit category"
            list="library-category-options"
            style={{ width: "100%", boxSizing: "border-box" }}
            value={quickEdit.category}
            onChange={(e) => setQuickEdit((prev) => ({ ...prev, category: e.target.value }))}
          />
        </label>
        <label style={{ fontSize: 11 }}>
          Inventory quantity
          <input
            aria-label="Quick edit quantity"
            type="number"
            min="1"
            max="500"
            style={{ width: 70 }}
            value={quickEdit.quantity}
            onChange={(e) => setQuickEdit((prev) => ({ ...prev, quantity: e.target.value }))}
          />
        </label>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          <button type="button" style={{ ...cardButton, padding: 5 }} onClick={commitQuickEdit}>
            Save details
          </button>
          <button type="button" style={{ ...cardButton, padding: 5 }} onClick={() => setQuickEdit(null)}>
            Cancel
          </button>
        </div>
        {quickError && (
          <span role="alert" style={{ fontSize: 11, color: C.red }}>
            {quickError}
          </span>
        )}
      </div>
    ) : null;

  const renderCard = (item) => {
    const idKey = item.id || item.sku;
    const checked = selectedIds.has(idKey);
    const suggested = suggestTemplate(item.category, item.name);
    const status = item.needsReprint ? "Reprint needed" : item.isPrinted ? "Printed" : "Not printed";
    return (
      <div
        key={idKey}
        style={{
          background: checked ? "var(--wash)" : "var(--surface)",
          border: `1px solid ${C.border}`,
          borderRadius: 8,
          padding: 12,
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
          <input
            type="checkbox"
            checked={checked}
            onChange={() => toggleSelect(idKey)}
            aria-label={`Select ${item.name}`}
            style={{ marginTop: 4 }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            {renderQuickFields(item) || (
              <div style={{ fontSize: 14, fontWeight: 700, color: C.white }}>{item.name}</div>
            )}
            <div style={{ fontSize: 12, color: C.yellow, fontWeight: 600, marginTop: 2 }}>{item.sku}</div>
          </div>
          <CategoryTypeBadge category={item.category} name={item.name} compact />
        </div>
        {renderSizeChips(item)}
        <div style={{ fontSize: 12, color: C.muted }}>
          {status}
          {labelCountFor(item) > 1 ? ` · ${labelCountFor(item)} units` : ""}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            data-testid="queue-item"
            aria-label={`Add ${item.name} to print queue`}
            onClick={() => handleQueueOne(item)}
            style={{
              ...cardButton,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              background: C.red,
              border: "none",
              color: "#FFFFFF",
              fontWeight: 700,
            }}
          >
            <Icon as={CONCEPT_ICONS.queue} />
            Queue
          </button>
          <button onClick={() => openSizes([item])} style={cardButton}>
            Sizes
          </button>
          {!isOsUnit(item) && (
            <button onClick={() => beginQuickEdit(item)} style={cardButton}>
              Quick edit
            </button>
          )}
          <button aria-label={`Design ${item.name}`} onClick={() => onOpenDesigner(item, suggested)} style={cardButton}>
            Design
          </button>
          <button
            aria-label={`Edit ${item.name}`}
            onClick={() => {
              setEditingItem(item);
              setShowAddModal(true);
            }}
            style={cardButton}
          >
            Edit
          </button>
        </div>
      </div>
    );
  };

  const handleBulkDelete = () => {
    if (!window.confirm(`Delete ${selectedIds.size} selected items from inventory?`)) return;
    setItems((prev) => prev.filter((i) => !selectedIds.has(i.id || i.sku)));
    showToast(`Deleted ${selectedIds.size} items`);
    setSelectedIds(new Set());
  };

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        background: C.bg,
      }}
    >
      <datalist id="library-category-options">
        {categories
          .filter((c) => c !== "All")
          .map((c) => (
            <option key={c} value={c} />
          ))}
      </datalist>
      <div
        className="studio-library"
        data-testid="library-workspace"
        data-batch={batchTarget !== null}
        data-filters={filtersOpen || selectedIds.size > 0}
        style={{
          transition: "grid-template-columns 200ms ease",
          ...(!isPhone && !sidebarOpen ? { gridTemplateColumns: "0px minmax(0,1fr)" } : {}),
        }}
      >
        <aside
          id="library-sidebar"
          className="studio-library-sidebar"
          data-testid="library-controls"
          aria-label="Library controls"
          style={!isPhone && !sidebarOpen ? { visibility: "hidden" } : undefined}
        >
          <button
            type="button"
            className="studio-library-toggle"
            aria-expanded={filtersOpen || batchTarget !== null || selectedIds.size > 0}
            onClick={() => {
              if (batchTarget !== null) setBatchTarget(null);
              else setFiltersOpen((v) => !v);
            }}
          >
            Filters & actions
          </button>
          <div className="studio-library-filters" style={batchTarget !== null ? { display: "none" } : undefined}>
            {/* Filters and search */}
            <div
              style={{
                padding: isPhone ? 12 : 16,
                borderBottom: `1px solid ${C.border}`,
                background: "var(--surface)",
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <div
                className="studio-filter-tools"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                {/* Search box */}
                <div style={{ position: "relative", flex: 1, minWidth: 220, maxWidth: 400 }}>
                  <span
                    style={{
                      position: "absolute",
                      left: 10,
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: C.muted,
                      display: "flex",
                      alignItems: "center",
                    }}
                  >
                    <Icon as={CONCEPT_ICONS.search} />
                  </span>
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    aria-label="Search equipment"
                    placeholder="Search equipment by SKU or name..."
                    style={{
                      width: "100%",
                      padding: "8px 12px 8px 32px",
                      background: "var(--control)",
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      color: C.white,
                      fontSize: 13,
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                {/* Action buttons */}
                <div className="studio-filter-actions" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button
                    onClick={() => exportItemsToExcel(filtered)}
                    style={{
                      padding: "8px 12px",
                      background: "var(--tint-green)",
                      border: `1px solid color-mix(in srgb, ${C.green} 27%, transparent)`,
                      color: C.green,
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                    title="Export filtered equipment to Excel spreadsheet"
                  >
                    <Icon as={CONCEPT_ICONS.exportExcel} />
                    Export Excel
                  </button>
                  <button
                    onClick={() => exportItemsToCsv(filtered)}
                    style={{
                      padding: "8px 12px",
                      background: "var(--control)",
                      border: `1px solid ${C.border}`,
                      color: C.white,
                      borderRadius: 6,
                      fontSize: 12,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                    title="Export filtered equipment to CSV"
                  >
                    <Icon as={CONCEPT_ICONS.exportCsv} />
                    Export CSV
                  </button>
                  <button
                    data-testid="add-item"
                    onClick={() => {
                      setEditingItem(null);
                      setShowAddModal(true);
                    }}
                    style={{
                      padding: "8px 16px",
                      background: C.red,
                      border: "none",
                      color: "#FFFFFF",
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <Icon as={CONCEPT_ICONS.add} />
                    Add Item
                  </button>
                </div>
              </div>

              {/* Category controls */}
              <div
                className="studio-category-list"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  overflowX: "auto",
                  paddingBottom: 2,
                }}
              >
                <button
                  type="button"
                  aria-expanded={categoriesOpen}
                  data-testid="category-toggle"
                  onClick={() => setCategoriesOpen((open) => !open)}
                  style={{
                    padding: "4px 12px",
                    borderRadius: 6,
                    fontSize: 12,
                    fontWeight: 700,
                    background: "var(--control)",
                    color: C.white,
                    border: `1px solid ${C.border}`,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <span>Categories{catFilter !== "All" ? `: ${catFilter}` : ""}</span>
                  <span aria-hidden="true">{categoriesOpen ? "▾" : "▸"}</span>
                </button>
                {categories.map((cat) => {
                  const active = catFilter === cat;
                  return (
                    <button
                      key={cat}
                      aria-pressed={active}
                      onClick={() => setCatFilter(cat)}
                      style={{
                        padding: "4px 12px",
                        borderRadius: 20,
                        fontSize: 12,
                        fontWeight: active ? 700 : 500,
                        background: active ? C.red : "var(--control)",
                        color: active ? "#FFFFFF" : C.muted,
                        border: `1px solid ${active ? C.red : C.border}`,
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                        flexShrink: 0,
                        ...(categoriesOpen ? {} : { display: "none" }),
                      }}
                    >
                      {cat}
                    </button>
                  );
                })}

                <div
                  style={{
                    marginLeft: "auto",
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    flexShrink: 0,
                  }}
                >
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label="Filter by print state"
                    style={{
                      padding: "4px 8px",
                      background: "var(--control)",
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      color: C.white,
                      fontSize: 11,
                    }}
                  >
                    <option value="all">All Print States</option>
                    <option value="unprinted">⏳ Not Printed Yet</option>
                    <option value="printed">✓ Printed</option>
                    <option value="reprint">⚠ Needs reprint</option>
                  </select>
                  <button
                    onClick={handleQueueToPrint}
                    disabled={toPrintItems.length === 0}
                    title="Add every item not printed yet or marked as needing a reprint to the print queue"
                    style={{
                      padding: "4px 10px",
                      background: "var(--control)",
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      color: toPrintItems.length ? C.white : C.muted,
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: toPrintItems.length ? "pointer" : "default",
                      whiteSpace: "nowrap",
                    }}
                  >
                    Queue unprinted & worn ({toPrintItems.length})
                  </button>
                </div>
              </div>
            </div>

            {/* Selected actions */}
            {selectedIds.size > 0 && (
              <div
                className="studio-library-selection"
                style={{
                  background: "var(--tint-blue)",
                  borderBottom: `1px solid color-mix(in srgb, ${C.blue} 27%, transparent)`,
                  padding: "8px 16px",
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div style={{ fontSize: 13, color: C.white, fontWeight: 600 }}>
                  {selectedIds.size} item{selectedIds.size > 1 ? "s" : ""} selected
                  {hiddenSelected > 0 && (
                    <span>
                      {" "}
                      · {hiddenSelected} hidden by filters{" "}
                      <button
                        style={{ ...cardButton, flex: "none", padding: 4, fontSize: 11 }}
                        onClick={() => setSelectedIds((prev) => new Set([...prev].filter((id) => visibleIds.has(id))))}
                      >
                        Clear hidden selection
                      </button>
                    </span>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <button
                    onClick={handleBulkDesign}
                    style={{
                      padding: "6px 12px",
                      background: "var(--control2)",
                      color: C.white,
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Design {selectedIds.size} selected
                  </button>
                  <button
                    onClick={() => handleBulkQueue(false)}
                    style={{
                      padding: "6px 12px",
                      background: C.red,
                      color: "#FFFFFF",
                      border: "none",
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 5,
                    }}
                  >
                    <Icon as={CONCEPT_ICONS.queue} size="xs" />
                    Add to Print Queue
                  </button>
                  <button
                    onClick={() => openSizes(items.filter((i) => selectedIds.has(i.id || i.sku)))}
                    style={{ ...cardButton, flex: "none", padding: "6px 10px", fontSize: 12 }}
                  >
                    Choose sizes for selected
                  </button>
                  <button
                    onClick={() => handleBulkQueue(true)}
                    style={{
                      padding: "6px 12px",
                      background: "var(--control2)",
                      color: C.white,
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Add & Open Print Queue
                  </button>
                  <button
                    onClick={() => handleBulkMarkPrinted(true)}
                    style={{
                      padding: "6px 10px",
                      background: "rgba(50,208,116,0.15)",
                      border: `1px solid color-mix(in srgb, ${C.green} 27%, transparent)`,
                      color: C.green,
                      borderRadius: 6,
                      fontSize: 11,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <Icon as={CONCEPT_ICONS.printed} size="xs" />
                    Mark Printed
                  </button>
                  <button
                    onClick={() => handleBulkMarkPrinted(false)}
                    style={{
                      padding: "6px 10px",
                      background: "var(--wash)",
                      border: `1px solid ${C.border}`,
                      color: C.muted,
                      borderRadius: 6,
                      fontSize: 11,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <Icon as={CONCEPT_ICONS.notPrinted} size="xs" />
                    Mark Unprinted
                  </button>
                  <button
                    onClick={handleBulkDelete}
                    style={{
                      padding: "6px 10px",
                      background: "rgba(215,25,32,0.1)",
                      border: `1px solid color-mix(in srgb, ${C.red} 27%, transparent)`,
                      color: C.red,
                      borderRadius: 6,
                      fontSize: 11,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <Icon as={CONCEPT_ICONS.remove} size="xs" />
                    Delete
                  </button>
                </div>
              </div>
            )}
          </div>
          {batchTarget !== null && (
            <aside
              className="library-batch-panel"
              data-testid="library-batch-controls"
              aria-label="Sticker size controls"
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong>Choose sticker sizes</strong>
                <button
                  style={{ ...cardButton, flex: "none", padding: 6 }}
                  onClick={() => setBatchTarget(null)}
                  aria-label="Close size controls"
                >
                  <Icon as={CONCEPT_ICONS.close} />
                </button>
              </div>
              <p style={{ fontSize: 12, color: C.muted }}>
                {batchItems.length} equipment item(s) · {batchTotal} label(s)
              </p>
              {batchItems.length === 1 && !isOsUnit(batchItems[0]) && <ProductSizeAdvisory name={batchItems[0].name} />}
              <label style={{ display: "block", fontSize: 12 }}>
                Quantity mode
                <select
                  aria-label="Quantity mode"
                  value={batchMode}
                  onChange={(e) => setBatchMode(e.target.value)}
                  style={{ display: "block", width: "100%", marginTop: 4 }}
                >
                  <option value="copies">Copies of each asset SKU</option>
                  <option value="inventory">Numbered inventory units (one size)</option>
                  <option value="inventory-copies">Inventory quantity as same-SKU copies per size</option>
                </select>
              </label>
              <p style={{ fontSize: 11, color: C.muted }}>
                {batchMode === "copies"
                  ? "Every selected size keeps the same equipment SKU."
                  : batchMode === "inventory-copies"
                    ? "Uses each item’s own inventory quantity for every selected size. Copies share that item’s SKU."
                    : "Uses each item’s inventory quantity and numbers units. Choose exactly one size."}
              </p>
              {TEMPLATE_IDS.map((id) => (
                <div
                  key={id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "6px 0",
                    borderBottom: "1px solid " + C.border,
                  }}
                >
                  <label style={{ flex: 1, fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={batchSizes.includes(id)}
                      onChange={() => toggleSize(id)}
                      aria-label={"Select size " + TEMPLATES[id].name}
                    />{" "}
                    {TEMPLATES[id].name}
                    <span style={{ display: "block", marginLeft: 20, color: C.muted, fontSize: 11 }}>
                      {TEMPLATES[id].size}
                    </span>
                  </label>
                  {batchMode === "copies" && batchSizes.includes(id) && (
                    <input
                      type="number"
                      min="1"
                      max="500"
                      value={qtyFor(id)}
                      onChange={(e) => setBatchQty((prev) => ({ ...prev, [id]: e.target.value }))}
                      aria-label={"Copies of " + TEMPLATES[id].name}
                    />
                  )}
                </div>
              ))}
              {batchItems.some(isOsUnit) && (
                <p role="alert" style={{ color: C.yellow, fontSize: 12 }}>
                  Rental OS imported units must use their authoritative label workflow.
                </p>
              )}
              <div style={{ display: "grid", gap: 6, marginTop: 10 }}>
                {batchItems.length === 1 && (
                  <button
                    style={cardButton}
                    onClick={saveSizes}
                    disabled={!batchSizes.length || batchItems.some(isOsUnit)}
                  >
                    Save preferred sizes
                  </button>
                )}
                <button style={cardButton} onClick={rememberBatch} disabled={!prefReady || batchInvalid}>
                  Remember as bulk defaults
                </button>
                {prefError && (
                  <p role="status" style={{ fontSize: 11, color: C.yellow }}>
                    {prefError}
                  </p>
                )}
                <button
                  style={{ ...cardButton, background: C.red, color: "#fff" }}
                  disabled={batchInvalid}
                  onClick={() => submitSizes(false)}
                >
                  Queue {batchTotal} selected stickers
                </button>
                <button style={cardButton} disabled={batchInvalid} onClick={() => submitSizes(true)}>
                  Queue & open print
                </button>
              </div>
            </aside>
          )}
        </aside>
        <div className="library-list-content" data-testid="library-content">
          <div
            className="studio-library-summary"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-start",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            {!isPhone && (
              <button
                type="button"
                data-testid="sidebar-toggle"
                aria-expanded={sidebarOpen}
                aria-controls="library-sidebar"
                onClick={() => setSidebarOpen((open) => !open)}
                style={{
                  padding: "4px 10px",
                  background: "var(--control)",
                  color: C.white,
                  border: `1px solid ${C.border}`,
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                {sidebarOpen ? "◂ Hide panel" : "▸ Show panel"}
              </button>
            )}
            <div>
              <h1>Equipment Library</h1>
              <span style={{ fontSize: 11, color: C.muted }}>
                {filtered.length} of {items.length} items
              </span>
            </div>
            {selectedIds.size > 0 && <span style={{ fontSize: 12, color: C.blue }}>{selectedIds.size} selected</span>}
          </div>
          {/* Phones get cards; desktop keeps the table */}
          {isPhone ? (
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                padding: 10,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              {filtered.length === 0 && (
                <div style={{ padding: 40, textAlign: "center", color: C.muted, fontSize: 13 }}>
                  No equipment found.
                </div>
              )}
              {filtered.map(renderCard)}
            </div>
          ) : (
            <div className="studio-library-table">
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr
                    style={{
                      borderBottom: `1px solid ${C.border}`,
                      background: "var(--surface)",
                      position: "sticky",
                      top: 0,
                      zIndex: 5,
                    }}
                  >
                    <th style={{ padding: "12px 14px", width: 36, textAlign: "center" }}>
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleSelectAll}
                        aria-label="Select all visible items"
                      />
                    </th>
                    {["SKU", "Equipment Name", "Category", "Qty", "Sizes", "Status", "Actions"].map((h) => {
                      const key = SORT_COLUMNS[h];
                      const direction = sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : "none";
                      return (
                        <th
                          key={h}
                          aria-sort={key ? direction : undefined}
                          style={{
                            padding: "12px 14px",
                            textAlign: "left",
                            fontSize: 11,
                            fontWeight: 700,
                            color: C.muted,
                            textTransform: "uppercase",
                            letterSpacing: ".06em",
                          }}
                        >
                          {key ? (
                            <button
                              type="button"
                              data-testid={`sort-${key}`}
                              title={`Sort by ${h}`}
                              onClick={() => toggleSort(key)}
                              style={{
                                background: "none",
                                border: 0,
                                padding: 0,
                                font: "inherit",
                                color: sort.key === key ? C.white : "inherit",
                                textTransform: "inherit",
                                letterSpacing: "inherit",
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                              }}
                            >
                              {h}
                              <span aria-hidden="true">
                                {direction === "none" ? "" : direction === "ascending" ? "▲" : "▼"}
                              </span>
                            </button>
                          ) : (
                            h
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ padding: 60, textAlign: "center", color: C.muted, fontSize: 13 }}>
                        No equipment found matching criteria. Click "+ Add Item" or import a spreadsheet.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((item) => {
                      const idKey = item.id || item.sku;
                      const isChecked = selectedIds.has(idKey);
                      const suggested = suggestTemplate(item.category, item.name);

                      return (
                        <tr
                          key={idKey}
                          style={{
                            borderBottom: `1px solid ${C.border}`,
                            background: isChecked ? "var(--wash)" : "transparent",
                          }}
                        >
                          <td style={{ padding: "10px 14px", textAlign: "center" }}>
                            <input
                              aria-label={`Select ${item.name}`}
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelect(idKey)}
                            />
                          </td>
                          <td
                            style={{
                              padding: "10px 14px",
                              fontSize: 12,
                              fontFamily: "'BR Inter', sans-serif",
                              color: C.yellow,
                              fontWeight: 600,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {item.sku}
                          </td>
                          <td
                            style={{
                              padding: "10px 14px",
                              fontSize: 13,
                              fontWeight: 600,
                              color: C.white,
                              minWidth: 220,
                              width: "40%",
                            }}
                          >
                            {isOsUnit(item) ? (
                              item.name
                            ) : (
                              <InlineField
                                value={item.name}
                                ariaLabel={`Name of ${item.sku}`}
                                onCommit={(name) => commitField(item, { name })}
                              />
                            )}
                          </td>
                          <td style={{ padding: "10px 14px", minWidth: 140 }}>
                            {isOsUnit(item) ? (
                              <CategoryTypeBadge category={item.category} name={item.name} />
                            ) : (
                              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                <CategoryTypeIcon category={item.category} name={item.name} />
                                <InlineField
                                  value={item.category || "Other"}
                                  ariaLabel={`Category of ${item.sku}`}
                                  list="library-category-options"
                                  onCommit={(category) => commitField(item, { category })}
                                  style={{ fontSize: 12 }}
                                />
                              </div>
                            )}
                          </td>
                          <td style={{ padding: "10px 14px", fontSize: 13 }}>
                            {isOsUnit(item) ? (
                              labelCountFor(item)
                            ) : (
                              <InlineField
                                type="number"
                                width={64}
                                value={labelCountFor(item)}
                                ariaLabel={`Units owned of ${item.sku}`}
                                onCommit={(quantity) => commitField(item, { quantity })}
                              />
                            )}
                          </td>
                          <td style={{ padding: "10px 14px" }}>{renderSizeChips(item)}</td>
                          <td style={{ padding: "10px 14px", whiteSpace: "nowrap" }}>
                            {item.needsReprint ? (
                              <span
                                style={{
                                  fontSize: 11,
                                  color: C.yellow,
                                  background: "var(--tint-amber)",
                                  padding: "2px 8px",
                                  borderRadius: 4,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <Icon as={CONCEPT_ICONS.warning} size="xs" /> Reprint needed
                              </span>
                            ) : item.isPrinted ? (
                              <span
                                style={{
                                  fontSize: 11,
                                  color: C.green,
                                  background: "rgba(50,208,116,0.1)",
                                  padding: "2px 8px",
                                  borderRadius: 4,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <Icon as={CONCEPT_ICONS.printed} size="xs" /> Printed
                              </span>
                            ) : (
                              <span
                                style={{
                                  fontSize: 11,
                                  color: C.muted,
                                  background: "var(--wash)",
                                  padding: "2px 8px",
                                  borderRadius: 4,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <Icon as={CONCEPT_ICONS.notPrinted} size="xs" /> Not Printed
                              </span>
                            )}
                          </td>
                          <td style={{ padding: "10px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                              <button
                                data-testid="queue-item"
                                aria-label={`Add ${item.name} to print queue`}
                                onClick={() => handleQueueOne(item)}
                                style={{
                                  padding: "4px 10px",
                                  background: C.red,
                                  color: "#FFFFFF",
                                  border: "none",
                                  borderRadius: 4,
                                  fontSize: 11,
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <Icon as={CONCEPT_ICONS.queue} size="xs" /> Queue
                              </button>
                              <button
                                aria-label={`Design ${item.name}`}
                                onClick={() => onOpenDesigner(item, suggested)}
                                style={{
                                  padding: "4px 8px",
                                  background: "var(--control)",
                                  color: C.white,
                                  border: `1px solid ${C.border}`,
                                  borderRadius: 4,
                                  fontSize: 11,
                                  cursor: "pointer",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <Icon as={CONCEPT_ICONS.design} size="xs" /> Design
                              </button>
                              <button
                                onClick={() => openSizes([item])}
                                style={{ ...cardButton, flex: "none", padding: "4px 8px", fontSize: 11 }}
                              >
                                Sizes
                              </button>
                              <button
                                aria-label={`Edit ${item.name}`}
                                onClick={() => {
                                  setEditingItem(item);
                                  setShowAddModal(true);
                                }}
                                style={{
                                  padding: "4px 8px",
                                  background: "none",
                                  color: C.muted,
                                  border: `1px solid ${C.border}`,
                                  borderRadius: 4,
                                  fontSize: 11,
                                  cursor: "pointer",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <Icon as={CONCEPT_ICONS.edit} size="xs" /> Edit
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      {/* Add / Edit Modal */}
      {showAddModal && (
        <ItemModal
          isOpen={showAddModal}
          onClose={() => setShowAddModal(false)}
          item={editingItem}
          existingItems={items}
          onSave={(savedItem) => {
            if (editingItem) {
              setItems((prev) =>
                prev.map((i) => ((i.id || i.sku) === (editingItem.id || editingItem.sku) ? savedItem : i))
              );
              showToast("Item updated successfully");
            } else {
              setItems((prev) => [savedItem, ...prev]);
              showToast("New item created successfully");
            }
            setShowAddModal(false);
          }}
          settings={settings}
        />
      )}
      {customEdit && (
        <CustomSizeEditor
          initialId={customEdit.id}
          onClose={() => setCustomEdit(null)}
          onSave={(id) => saveCustomSize(customEdit.item, id, customEdit.id)}
        />
      )}
    </div>
  );
}

function ItemModal({ isOpen, onClose, item, existingItems = [], onSave }) {
  const [formData, setFormData] = useState(() => {
    if (item) return { ...item };
    return {
      id: uid(),
      name: "",
      sku: makeSku({ name: "", category: "Camera" }, takenSkus(existingItems)),
      category: "Camera",
      quantity: 1,
      notes: "",
      contents: "",
      needsReprint: false,
      isPrinted: false,
    };
  });
  // A new item's SKU is made from its name and category, and follows them until the SKU is typed over.
  const [skuIsAuto, setSkuIsAuto] = useState(() => !item);
  const withAutoSku = (next) =>
    skuIsAuto
      ? { ...next, sku: makeSku({ name: next.name, category: next.category }, takenSkus(existingItems)) }
      : next;
  // The quantity is kept as typed, so Backspace can clear the field; it is parsed on blur and on save.
  const [quantityText, setQuantityText] = useState(() => String(formData.quantity ?? 1));
  const [baseline] = useState(() => JSON.stringify(formData));

  if (!isOpen) return null;

  const isDirty = JSON.stringify(formData) !== baseline || quantityText !== String(formData.quantity ?? 1);

  // Backdrop, Escape, the header close and Cancel all come here. Unsaved typing is confirmed first.
  const requestClose = () => {
    if (isDirty && !window.confirm("Discard the unsaved changes to this item?")) return;
    onClose();
  };

  const handleSave = () => {
    const name = String(formData.name ?? "").trim();
    const sku = String(formData.sku ?? "").trim();
    if (!name || !sku) {
      alert("Please provide both name and SKU.");
      return;
    }
    // Every label's code is its SKU, so two items with one SKU would scan as the same item.
    const selfKey = item ? item.id || item.sku : null;
    const clash = existingItems.find(
      (other) =>
        (other.id || other.sku) !== selfKey &&
        String(other.sku ?? "")
          .trim()
          .toUpperCase() === sku.toUpperCase()
    );
    if (clash) {
      alert(`SKU ${sku} is already used by "${clash.name}". Give this item its own SKU.`);
      return;
    }
    const category = String(formData.category ?? "").trim();
    if (!category || category.toLowerCase() === "all" || category.length > 100) {
      alert("Enter a valid equipment category.");
      return;
    }
    onSave({ ...formData, name, sku, category, quantity: parseQuantity(quantityText) });
  };

  const suggestedSize = suggestTemplate(formData.category, formData.name);

  const inputStyle = {
    width: "100%",
    padding: "8px 12px",
    background: "var(--surface2)",
    border: `1px solid ${C.border}`,
    borderRadius: 6,
    color: C.white,
    fontSize: 13,
    boxSizing: "border-box",
  };

  const labelStyle = {
    display: "block",
    fontSize: 11,
    fontWeight: 700,
    color: C.muted,
    textTransform: "uppercase",
    marginBottom: 4,
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={requestClose}
      title={item ? "Edit Equipment Item" : "Create New Equipment Item"}
      size="md"
      footer={
        <>
          <button
            type="button"
            onClick={requestClose}
            style={{
              padding: "8px 16px",
              background: "none",
              border: `1px solid ${C.border}`,
              borderRadius: 6,
              color: C.white,
              cursor: "pointer",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            style={{
              padding: "8px 20px",
              background: C.red,
              border: "none",
              borderRadius: 6,
              color: "#FFFFFF",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Save Item
          </button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div>
          <label style={labelStyle} htmlFor="itemNameInput">
            Equipment Name *
          </label>
          <input
            id="itemNameInput"
            style={inputStyle}
            value={formData.name}
            data-testid="item-name-input"
            onChange={(e) => setFormData(withAutoSku({ ...formData, name: e.target.value }))}
            placeholder="e.g. Sony FX3 Cinema Line Camera Kit"
            // The item form is a modal data-entry surface: focusing the name field
            // on open lets keyboard users start typing straight away.
            data-autofocus
          />
        </div>

        <div>
          <label style={labelStyle} htmlFor="itemShortNameInput">
            Short Name (optional)
          </label>
          <input
            id="itemShortNameInput"
            style={inputStyle}
            value={formData.shortName || ""}
            onChange={(e) => setFormData({ ...formData, shortName: e.target.value })}
            placeholder="e.g. FX3 Camera Kit"
          />
          <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
            Printed instead of the name only when the full name would be cut off on the label.
          </div>
        </div>

        <div className="studio-modal-grid">
          <div>
            <label style={labelStyle} htmlFor="itemSkuInput">
              SKU Code *
            </label>
            <input
              id="itemSkuInput"
              style={{ ...inputStyle, fontFamily: "'BR Inter', sans-serif", color: C.yellow }}
              value={formData.sku}
              data-testid="item-sku-input"
              onChange={(e) => {
                setSkuIsAuto(false);
                setFormData({ ...formData, sku: e.target.value });
              }}
            />
            {skuIsAuto && (
              <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
                Made from the name and category. Type here to set your own.
              </div>
            )}
          </div>
          <div>
            <label style={labelStyle} htmlFor="itemCategoryInput">
              Category
            </label>
            <input
              id="itemCategoryInput"
              list="item-category-options"
              style={inputStyle}
              value={formData.category}
              maxLength={100}
              onChange={(e) => setFormData(withAutoSku({ ...formData, category: e.target.value }))}
            />
            <datalist id="item-category-options">
              {libraryCategories(existingItems)
                .filter((c) => c !== "All")
                .map((c) => (
                  <option key={c} value={c} />
                ))}
            </datalist>
          </div>
        </div>

        <div className="studio-modal-grid">
          <div>
            <label style={labelStyle} htmlFor="itemQuantityInput">
              Quantity
            </label>
            <input
              id="itemQuantityInput"
              type="number"
              min="1"
              style={inputStyle}
              value={quantityText}
              onChange={(e) => setQuantityText(e.target.value)}
              onBlur={() => setQuantityText(String(parseQuantity(quantityText)))}
            />
            <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
              Each unit gets its own numbered label (e.g. CAM-FX3-01, -02) when queued.
            </div>
          </div>
          <div>
            <span style={labelStyle}>Suggested Sticker Size</span>
            <div
              style={{
                ...inputStyle,
                background: "var(--surface)",
                color: C.white,
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
              }}
            >
              {TEMPLATES[suggestedSize]?.name} ({TEMPLATES[suggestedSize]?.size})
            </div>
          </div>
        </div>

        <div className="studio-modal-grid">
          <div>
            <label style={labelStyle} htmlFor="itemSerialInput">
              Serial Number (optional)
            </label>
            <input
              id="itemSerialInput"
              style={inputStyle}
              value={formData.serial_number || ""}
              onChange={(e) => setFormData({ ...formData, serial_number: e.target.value })}
              placeholder="e.g. 5012345"
            />
            <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
              Printed on labels 29 mm tall and up, for one unit only. Numbered units leave it off.
            </div>
          </div>
          <div>
            <label style={labelStyle} htmlFor="itemCableLengthInput">
              Cable Length (optional)
            </label>
            <input
              id="itemCableLengthInput"
              style={inputStyle}
              value={formData.cableLength || ""}
              onChange={(e) => setFormData({ ...formData, cableLength: e.target.value })}
              placeholder="e.g. 10 m"
            />
            <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>Printed large on cable flags.</div>
          </div>
        </div>

        <div>
          <label style={labelStyle} htmlFor="itemContentsInput">
            Case contents (optional, one line each)
          </label>
          <textarea
            id="itemContentsInput"
            style={{ ...inputStyle, minHeight: 64, resize: "vertical", fontFamily: "inherit" }}
            value={formData.contents || ""}
            onChange={(e) => setFormData({ ...formData, contents: e.target.value })}
            placeholder={"2 x V-Mount battery\n1 x charger\n1 x cable kit"}
          />
          <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
            Printed on Flight Case labels (100 x 45 mm) in place of the property line, with the total item count ("2 x"
            counts as 2).
          </div>
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: C.white }}>
          <input
            type="checkbox"
            checked={Boolean(formData.needsReprint)}
            onChange={(e) => setFormData({ ...formData, needsReprint: e.target.checked })}
          />
          Label is worn or damaged, needs reprint
        </label>
      </div>
    </Modal>
  );
}

export default LibraryView;

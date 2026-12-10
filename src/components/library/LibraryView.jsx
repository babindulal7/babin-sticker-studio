import React, { useState } from "react";
import { C, CATEGORIES, suggestTemplate, TEMPLATES, uid, labelCountFor } from "../../config/tokens.js";
import { CategoryTypeBadge } from "../common/Icons.jsx";
import { CONCEPT_ICONS, Icon } from "../common/Icon.jsx";
import { Modal } from "../common/Modal.jsx";
import { exportItemsToExcel, exportItemsToCsv } from "../../utils/exportUtils.js";
import { batchFromSelection } from "../../utils/designerBatch.js";

// A quantity typed into the item form: whole number, never below 1.
const parseQuantity = (text) => {
  const n = parseInt(text, 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
};

export function LibraryView({
  items,
  setItems,
  onOpenDesigner,
  onOpenDesignerBatch,
  onAddToQueue,
  showToast,
  isPhone,
  settings,
  onOpenPrintQueue,
}) {
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "printed" | "unprinted"
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  // Filter items
  const filtered = items.filter((item) => {
    const matchCat = catFilter === "All" || item.category === catFilter;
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
  });

  // Only rows the user can see count as selected. A selection made before a search or filter
  // change stays hidden and is left out of the banner count and every bulk action.
  const visibleKeys = new Set(filtered.map((i) => i.id || i.sku));
  const visibleSelectedIds = new Set([...selectedIds].filter((id) => visibleKeys.has(id)));
  const selectedCount = visibleSelectedIds.size;

  const allSelected = filtered.length > 0 && filtered.every((i) => selectedIds.has(i.id || i.sku));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set([...selectedIds].filter((id) => !visibleKeys.has(id))));
    } else {
      setSelectedIds(new Set([...selectedIds, ...visibleKeys]));
    }
  };

  const toggleSelect = (id) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  // One numbered label per unit owned: a quantity of 3 queues CAM-FX3-01, -02 and -03.
  const queueItem = (item) => {
    const count = labelCountFor(item);
    const sequence = count > 1 ? { enabled: true } : null;
    return onAddToQueue(item, suggestTemplate(item.category, item.name), count, sequence, null, { wholeSet: true });
  };

  const handleQueueOne = (item) => {
    const added = queueItem(item);
    if (!added) showToast(`${item.name} is already in the print queue`);
    else showToast(added > 1 ? `Added ${added} numbered labels of ${item.name}` : `Added ${item.name} to print queue`);
  };

  // Opens every selected item in the Designer together. The selection is cleared, as the queue actions do.
  const handleBulkDesign = () => {
    const batch = batchFromSelection(items, visibleSelectedIds);
    if (batch.length === 0) return;
    setSelectedIds(new Set());
    onOpenDesignerBatch(batch, suggestTemplate(batch[0].category, batch[0].name));
  };

  const handleBulkQueue = (openPrint) => {
    const toQueue = items.filter((i) => visibleSelectedIds.has(i.id || i.sku));
    if (toQueue.length === 0) return;
    const labels = toQueue.reduce((sum, item) => sum + queueItem(item), 0);
    showToast(labels ? `Added ${labels} label(s) to print queue` : "Those labels are already in the print queue");
    setSelectedIds(new Set());
    if (openPrint === true && onOpenPrintQueue) onOpenPrintQueue();
  };

  // Labels still to print: never printed, or marked worn. One button queues them all.
  const toPrintItems = items.filter((i) => i.needsReprint || !i.isPrinted);
  const handleQueueToPrint = () => {
    if (toPrintItems.length === 0) return;
    const labels = toPrintItems.reduce((sum, item) => sum + queueItem(item), 0);
    showToast(
      labels
        ? `Added ${labels} label(s) for unprinted or worn items to print queue`
        : "Those labels are already in the print queue"
    );
  };

  const handleBulkMarkPrinted = (printed) => {
    setItems((prev) =>
      prev.map((i) =>
        visibleSelectedIds.has(i.id || i.sku)
          ? { ...i, isPrinted: printed, ...(printed ? { needsReprint: false } : {}) }
          : i
      )
    );
    showToast(`Marked ${selectedCount} items as ${printed ? "printed" : "unprinted"}`);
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

  const renderCard = (item) => {
    const idKey = item.id || item.sku;
    const checked = selectedIds.has(idKey);
    const suggested = suggestTemplate(item.category, item.name);
    const tpl = TEMPLATES[suggested];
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
            <div style={{ fontSize: 14, fontWeight: 700, color: C.white }}>{item.name}</div>
            <div style={{ fontSize: 12, color: C.yellow, fontWeight: 600, marginTop: 2 }}>{item.sku}</div>
          </div>
          <CategoryTypeBadge category={item.category} name={item.name} compact />
        </div>
        <div style={{ fontSize: 12, color: C.muted }}>
          {tpl?.name} ({tpl?.size}) · {status}
          {labelCountFor(item) > 1 ? ` · ${labelCountFor(item)} units` : ""}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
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
    if (!window.confirm(`Delete ${selectedCount} selected items from inventory?`)) return;
    setItems((prev) => prev.filter((i) => !visibleSelectedIds.has(i.id || i.sku)));
    showToast(`Deleted ${selectedCount} items`);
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
      {/* Top Filter and Search Bar */}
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
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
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

        {/* Categories Bar. On phones the chips and the status controls wrap, so the status controls stay in view. */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            flexWrap: isPhone ? "wrap" : "nowrap",
            overflowX: isPhone ? "visible" : "auto",
            paddingBottom: 2,
          }}
        >
          {CATEGORIES.map((cat) => {
            const active = catFilter === cat;
            return (
              <button
                key={cat}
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
                }}
              >
                {cat}
              </button>
            );
          })}

          <div
            style={{
              marginLeft: isPhone ? 0 : "auto",
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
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

      {/* Selected Action Floating Banner */}
      {selectedCount > 0 && (
        <div
          style={{
            background: "var(--tint-blue)",
            borderBottom: `1px solid color-mix(in srgb, ${C.blue} 27%, transparent)`,
            padding: "8px 16px",
            display: "flex",
            flexDirection: isPhone ? "column" : "row",
            flexWrap: "wrap",
            alignItems: isPhone ? "stretch" : "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <div style={{ fontSize: 13, color: C.white, fontWeight: 600 }}>
            {selectedCount} item{selectedCount > 1 ? "s" : ""} selected
          </div>
          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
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
              Design {selectedCount} selected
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
            <div style={{ padding: 40, textAlign: "center", color: C.muted, fontSize: 13 }}>No equipment found.</div>
          )}
          {filtered.map(renderCard)}
        </div>
      ) : (
        <div style={{ flex: 1, overflowY: "auto" }}>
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
                {["SKU", "Equipment Name", "Category", "Recommended Size", "Status", "Actions"].map((h) => (
                  <th
                    key={h}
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
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 60, textAlign: "center", color: C.muted, fontSize: 13 }}>
                    No equipment found matching criteria. Click "+ Add Item" or import a spreadsheet.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const idKey = item.id || item.sku;
                  const isChecked = selectedIds.has(idKey);
                  const suggested = suggestTemplate(item.category, item.name);
                  const tpl = TEMPLATES[suggested];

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
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelect(idKey)}
                          aria-label={`Select ${item.name}`}
                        />
                      </td>
                      <td
                        style={{
                          padding: "10px 14px",
                          fontSize: 12,
                          fontFamily: "'BR Inter', sans-serif",
                          color: C.yellow,
                          fontWeight: 600,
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
                        }}
                      >
                        {item.name}
                      </td>
                      <td style={{ padding: "10px 14px" }}>
                        <CategoryTypeBadge category={item.category} name={item.name} />
                      </td>
                      <td style={{ padding: "10px 14px", fontSize: 12, color: C.muted }}>
                        <span style={{ color: C.white, fontWeight: 500 }}>{tpl?.name}</span> ({tpl?.size})
                      </td>
                      <td style={{ padding: "10px 14px" }}>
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
    </div>
  );
}

function ItemModal({ isOpen, onClose, item, existingItems = [], onSave }) {
  const [formData, setFormData] = useState(() => {
    if (item) return { ...item };
    return {
      id: uid(),
      name: "",
      sku: "ITEM-" + Math.floor(100 + Math.random() * 900),
      category: "Camera",
      quantity: 1,
      notes: "",
      contents: "",
      needsReprint: false,
      isPrinted: false,
    };
  });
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
    onSave({ ...formData, name, sku, quantity: parseQuantity(quantityText) });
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
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder="e.g. Sony FX3 Cinema Line Camera Kit"
            // The item form is a modal data-entry surface: focusing the name field
            // on open lets keyboard users start typing straight away.
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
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

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div>
            <label style={labelStyle} htmlFor="itemSkuInput">
              SKU Code *
            </label>
            <input
              id="itemSkuInput"
              style={{ ...inputStyle, fontFamily: "'BR Inter', sans-serif", color: C.yellow }}
              value={formData.sku}
              data-testid="item-sku-input"
              onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
            />
          </div>
          <div>
            <label style={labelStyle} htmlFor="itemCategoryInput">
              Category
            </label>
            <select
              id="itemCategoryInput"
              style={inputStyle}
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
            >
              {CATEGORIES.filter((c) => c !== "All").map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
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

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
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

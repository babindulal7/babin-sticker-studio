import React, { useRef, useState } from "react";
import { TEMPLATES, suggestTemplate, uid } from "../../config/tokens.js";
import { libraryCategories } from "../../utils/libraryBatch.js";
import { Button } from "../common/Button.jsx";
import { Field } from "../common/Field.jsx";
import { ConfirmDialog, Modal } from "../common/Modal.jsx";

const FORM_ID = "lib-item-form";
const FIELD_ORDER = ["name", "sku", "category", "quantity"];
const CATEGORY_MAX = 100;

function newItemDraft() {
  return {
    id: uid(),
    name: "",
    sku: "",
    category: "Camera",
    quantity: 1,
    notes: "",
    contents: "",
    needsReprint: false,
    isPrinted: false,
  };
}

/**
 * A whole number of 1 or more, or null. A blank field and "0" are errors; they are not quietly turned into 1.
 * @param {string|number} draft
 * @returns {number|null}
 */
export function parseQuantity(draft) {
  const text = String(draft ?? "").trim();
  if (!/^\d+$/.test(text)) return null;
  const value = Number(text);
  return value >= 1 ? value : null;
}

/**
 * Add or edit one library item. Validation is inline: each problem sits under its field, and the first
 * invalid field takes focus. Nothing is saved until every check passes.
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {() => void} props.onClose
 * @param {Object|null} props.item the item being edited, or null for a new one
 * @param {Array<Object>} [props.existingItems] every item, for the SKU-clash check
 * @param {(item: Object) => void} props.onSave receives the cleaned item
 */
export function ItemModal({ isOpen, onClose, item, existingItems = [], onSave }) {
  // What the form started with. Anything different from it is unsaved typing, and closing asks first.
  const [start] = useState(() => {
    const form = item ? { ...item } : newItemDraft();
    return { form, json: JSON.stringify(form), quantity: String(form.quantity ?? 1) };
  });
  const [formData, setFormData] = useState(start.form);
  const [quantityDraft, setQuantityDraft] = useState(start.quantity);
  const [errors, setErrors] = useState({});
  // The label-content group opens by itself when the item already has something in it.
  const [labelContentOpen] = useState(() =>
    Boolean(item && (item.shortName || item.serial_number || item.cableLength || item.contents))
  );
  const nameRef = useRef(null);
  const skuRef = useRef(null);
  const categoryRef = useRef(null);
  const quantityRef = useRef(null);
  const fieldRefs = { name: nameRef, sku: skuRef, category: categoryRef, quantity: quantityRef };

  const [discardOpen, setDiscardOpen] = useState(false);
  const isDirty = JSON.stringify(formData) !== start.json || quantityDraft !== start.quantity;
  // Backdrop, Escape, the header close and Cancel all come here. Unsaved typing is confirmed first, in the
  // dialog's own confirm rather than a native browser dialog.
  const requestClose = () => {
    if (isDirty) setDiscardOpen(true);
    else onClose();
  };

  const suggested = suggestTemplate(formData.category, formData.name);
  const suggestedTemplate = TEMPLATES[suggested];

  const clearError = (field) => setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  const setField = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    clearError(field);
  };

  function handleSubmit(event) {
    event.preventDefault();
    const name = String(formData.name ?? "").trim();
    const sku = String(formData.sku ?? "").trim();
    const category = String(formData.category ?? "").trim();
    const quantity = parseQuantity(quantityDraft);
    const next = {};

    if (!name) next.name = "Enter the name.";
    // "All" is the filter's word, not a category an item can have.
    if (!category || category.toLowerCase() === "all" || category.length > CATEGORY_MAX)
      next.category = "Enter a valid equipment category.";
    if (!sku) {
      next.sku = "Enter the SKU.";
    } else {
      // Every label's code is its SKU, so two items with one SKU would scan as the same item.
      const selfKey = item ? item.id || item.sku : null;
      const clash = existingItems.find(
        (other) =>
          (other.id || other.sku) !== selfKey &&
          String(other.sku ?? "")
            .trim()
            .toUpperCase() === sku.toUpperCase()
      );
      if (clash) next.sku = `That SKU is already used by "${clash.name}". Give this item its own SKU.`;
    }
    if (quantity === null) next.quantity = "Quantity must be 1 or more.";

    setErrors(next);
    const firstInvalid = FIELD_ORDER.find((field) => next[field]);
    if (firstInvalid) {
      fieldRefs[firstInvalid].current?.focus();
      return;
    }
    onSave({ ...formData, name, sku, category, quantity });
  }

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={requestClose}
        title={item ? "Edit equipment item" : "New equipment item"}
        size="md"
        initialFocus={nameRef}
        footer={
          <>
            <Button variant="secondary" onClick={requestClose}>
              Cancel
            </Button>
            <Button type="submit" form={FORM_ID}>
              Save Item
            </Button>
          </>
        }
      >
        <form id={FORM_ID} className="lib-form" onSubmit={handleSubmit} noValidate>
          <datalist id="item-category-options">
            {libraryCategories(existingItems)
              .filter((c) => c !== "All")
              .map((c) => (
                <option key={c} value={c} />
              ))}
          </datalist>
          <Field label="Equipment name" required error={errors.name}>
            <input
              ref={nameRef}
              className="ui-input"
              value={formData.name ?? ""}
              data-testid="item-name-input"
              placeholder="e.g. Sony FX3 Cinema Line Camera Kit"
              autoComplete="off"
              onChange={(e) => setField("name", e.target.value)}
            />
          </Field>

          <div className="lib-form-grid">
            <Field label="SKU code" required error={errors.sku}>
              <input
                ref={skuRef}
                className="ui-input"
                value={formData.sku ?? ""}
                data-testid="item-sku-input"
                placeholder="CAM-FX3-01"
                autoComplete="off"
                onChange={(e) => setField("sku", e.target.value)}
              />
            </Field>
            <Field
              label="Category"
              required
              error={errors.category}
              help="Pick one you already use, or type a new category."
            >
              <input
                ref={categoryRef}
                className="ui-input"
                list="item-category-options"
                value={formData.category ?? ""}
                data-testid="item-category-input"
                maxLength={CATEGORY_MAX}
                autoComplete="off"
                onChange={(e) => setField("category", e.target.value)}
              />
            </Field>
          </div>

          <div className="lib-form-grid">
            <Field
              label="Quantity"
              required
              error={errors.quantity}
              help="Each unit gets its own numbered label (e.g. CAM-FX3-01, -02) when queued."
            >
              <input
                ref={quantityRef}
                className="ui-input"
                inputMode="numeric"
                value={quantityDraft}
                onChange={(e) => {
                  setQuantityDraft(e.target.value);
                  clearError("quantity");
                }}
              />
            </Field>
          </div>
          <p className="ui-help lib-suggest">
            <strong>Suggested sticker size:</strong> {suggestedTemplate?.name} ({suggestedTemplate?.size})
          </p>

          <label className="ui-check">
            <input
              type="checkbox"
              checked={Boolean(formData.needsReprint)}
              onChange={(e) => setField("needsReprint", e.target.checked)}
            />
            <span>Label is worn or damaged, needs reprint</span>
          </label>

          <details className="ui-card lib-details" open={labelContentOpen}>
            <summary>Label content</summary>
            <div className="lib-details-body">
              <Field
                label="Short name (optional)"
                help="Printed instead of the name only when the full name would be cut off on the label."
              >
                <input
                  className="ui-input"
                  value={formData.shortName || ""}
                  placeholder="e.g. FX3 Camera Kit"
                  autoComplete="off"
                  onChange={(e) => setField("shortName", e.target.value)}
                />
              </Field>
              <Field
                label="Serial number (optional)"
                help="Printed on labels 29 mm tall and up, for one unit only. Numbered units leave it off."
              >
                <input
                  className="ui-input"
                  value={formData.serial_number || ""}
                  placeholder="e.g. 5012345"
                  autoComplete="off"
                  onChange={(e) => setField("serial_number", e.target.value)}
                />
              </Field>
              <Field label="Cable length (optional)" help="Printed large on cable flags.">
                <input
                  className="ui-input"
                  value={formData.cableLength || ""}
                  placeholder="e.g. 10 m"
                  autoComplete="off"
                  onChange={(e) => setField("cableLength", e.target.value)}
                />
              </Field>
              <Field
                label="Case contents (optional, one line each)"
                help={
                  'Printed on Flight Case labels (100 x 45 mm) in place of the property line, with the total item count ("2 x" counts as 2).'
                }
              >
                <textarea
                  className="ui-textarea"
                  value={formData.contents || ""}
                  placeholder={"2 x V-Mount battery\n1 x charger\n1 x cable kit"}
                  onChange={(e) => setField("contents", e.target.value)}
                />
              </Field>
            </div>
          </details>
        </form>
      </Modal>
      <ConfirmDialog
        isOpen={discardOpen}
        onClose={() => setDiscardOpen(false)}
        onConfirm={() => {
          setDiscardOpen(false);
          onClose();
        }}
        title="Discard the unsaved changes to this item?"
        message="Closing now loses what you typed in this item."
        cancelText="Keep editing"
        confirmText="Discard changes"
        variant="danger"
      />
    </>
  );
}

export default ItemModal;

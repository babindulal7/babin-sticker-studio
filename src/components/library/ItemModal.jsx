import React, { useRef, useState } from "react";
import { TEMPLATES, suggestTemplate, uid } from "../../config/tokens.js";
import { libraryCategories } from "../../utils/libraryBatch.js";
import { Button } from "../common/Button.jsx";
import { Field } from "../common/Field.jsx";
import { InlineAlert } from "../common/InlineAlert.jsx";
import { ConfirmDialog, Modal } from "../common/Modal.jsx";
import { makeSku, takenSkus } from "../../utils/skuGenerator.js";
import {
  DEFAULT_QR_BASE_URL,
  DEFAULT_QR_ROUTE_PREFIX,
  QR_RESOLVER_STATUS,
  buildDualPurposeQrUrl,
  collectKnownQrTokens,
  ensureItemQrIdentity,
  validateCustomQrUrl,
} from "../../utils/qrIdentity.js";
import { Select } from "../common/Input.jsx";

const ENTITY_TYPE_OPTIONS = [
  { value: "equipment_unit", label: "Equipment unit (tracked unit)" },
  { value: "equipment_product", label: "Equipment product (model-level)" },
  { value: "case", label: "Flight case / kit box" },
  { value: "rack", label: "Rack (internal location)" },
  { value: "shelf", label: "Shelf (internal location)" },
  { value: "location", label: "Storage location (internal)" },
];

const FORM_ID = "lib-item-form";
const FIELD_ORDER = ["name", "sku", "category", "quantity"];
const CATEGORY_MAX = 100;

function newItemDraft(existingItems) {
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
}

/**
 * True when the quantity draft is blank or zero. Such an item still saves, as 1, and the form says so
 * with a warning that stays on screen until the field changes. It is never a silent 1.
 * @param {string|number} draft
 * @returns {boolean}
 */
export function quantityNeedsWarning(draft) {
  const text = String(draft ?? "").trim();
  return text === "" || /^0+$/.test(text);
}

/**
 * The quantity to save: 1 for a blank or zero draft (with the warning above), a whole number of 1 or more
 * otherwise, or null for anything else (decimals, words, negatives). Null blocks saving.
 * @param {string|number} draft
 * @returns {number|null}
 */
export function parseQuantity(draft) {
  if (quantityNeedsWarning(draft)) return 1;
  const text = String(draft ?? "").trim();
  if (!/^\d+$/.test(text)) return null;
  return Number(text);
}

// The most labels one item may have. The queue allows the same 500 for a single size, so a larger item could
// not be printed in inventory mode.
export const MAX_ITEM_QUANTITY = 500;

/** The problem with a quantity from parseQuantity, or "" when it is valid. */
export function quantityProblem(quantity) {
  // null is anything that is not a plain number (for example "1,000"), so the message names the whole range.
  if (quantity === null) return `Quantity must be a whole number from 1 to ${MAX_ITEM_QUANTITY}.`;
  if (quantity > MAX_ITEM_QUANTITY) return `Quantity must be ${MAX_ITEM_QUANTITY} or fewer.`;
  return "";
}

/**
 * The permanent link shown on the item form, built from the saved QR address, route and resolver mode: the same
 * settings the Library search reads. Empty when the saved address is not valid for that mode.
 */
export function permanentQrLink(token, settings = null) {
  return buildDualPurposeQrUrl(token, {
    baseUrl: settings?.qrBaseUrl || DEFAULT_QR_BASE_URL,
    routePrefix: settings?.qrRoutePrefix || DEFAULT_QR_ROUTE_PREFIX,
    allowLocalhost: settings?.qrResolverStatus === QR_RESOLVER_STATUS.staging,
  });
}

/**
 * Add or edit one library item. Validation is inline: each problem sits under its field, and the first
 * invalid field takes focus. Nothing is saved until every check passes.
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {() => void} props.onClose
 * @param {Object|null} props.item the item being edited, or null for a new one
 * @param {Array<Object>} [props.existingItems] every item, for the SKU-clash check
 * @param {Object|null} [props.settings] the saved settings, for the QR base address and route
 * @param {(item: Object) => void} props.onSave receives the cleaned item
 */
export function ItemModal({ isOpen, onClose, item, existingItems = [], settings = null, onSave }) {
  // What the form started with. Anything different from it is unsaved typing, and closing asks first.
  const [start] = useState(() => {
    const form = item ? { ...item } : newItemDraft(existingItems);
    return { form, json: JSON.stringify(form), quantity: String(form.quantity ?? 1) };
  });
  const [formData, setFormData] = useState(start.form);
  // The quantity is kept as typed, so Backspace can clear the field; it is parsed on blur and on save.
  const [quantityDraft, setQuantityDraft] = useState(start.quantity);
  const [errors, setErrors] = useState({});
  // A new item's SKU is made from its name and category, and follows them until the SKU is typed over.
  const [skuIsAuto, setSkuIsAuto] = useState(() => !item);
  const autoSku = (form) => makeSku({ name: form.name, category: form.category }, takenSkus(existingItems));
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
  // Name and category also re-make the SKU while it is still automatic, so a stale clash message is cleared with it.
  const setAutoField = (field, value) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      return skuIsAuto ? { ...next, sku: autoSku(next) } : next;
    });
    clearError(field);
    if (skuIsAuto) clearError("sku");
  };
  // Typing into the SKU ends the automatic SKU for good.
  const setSku = (value) => {
    setSkuIsAuto(false);
    setField("sku", value);
  };
  // Blur turns a valid quantity into its plain form ("03" becomes "3"). A blank or zero draft is left
  // as typed, so its warning stays on screen until it is changed.
  const commitQuantity = () => {
    if (quantityNeedsWarning(quantityDraft)) return;
    const quantity = parseQuantity(quantityDraft);
    if (quantity !== null) setQuantityDraft(String(quantity));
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
    const quantityError = quantityProblem(quantity);
    if (quantityError) next.quantity = quantityError;

    setErrors(next);
    const firstInvalid = FIELD_ORDER.find((field) => next[field]);
    if (firstInvalid) {
      fieldRefs[firstInvalid].current?.focus();
      return;
    }
    try {
      const usedTokens = collectKnownQrTokens(existingItems);
      const withIdentity = ensureItemQrIdentity({ ...formData, name, sku, category, quantity }, { usedTokens });
      onSave(withIdentity);
    } catch (error) {
      setErrors({ ...next, sku: error.message });
      fieldRefs.sku.current?.focus();
    }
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
              onChange={(e) => setAutoField("name", e.target.value)}
            />
          </Field>

          <div className="lib-form-grid">
            <Field
              label="SKU code"
              required
              error={errors.sku}
              help={skuIsAuto ? "Made from the name and category. Type here to set your own." : undefined}
            >
              <input
                ref={skuRef}
                className="ui-input"
                value={formData.sku ?? ""}
                data-testid="item-sku-input"
                placeholder="CAM-FX3-01"
                autoComplete="off"
                onChange={(e) => setSku(e.target.value)}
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
                onChange={(e) => setAutoField("category", e.target.value)}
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
                onBlur={commitQuantity}
              />
            </Field>
            {quantityNeedsWarning(quantityDraft) && (
              <InlineAlert tone="warn" className="lib-qty-warn">
                Quantity was blank or 0. It will be saved as 1.
              </InlineAlert>
            )}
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

          <Field label="Product website URL" help="Paste the actual public product page URL from the rental website.">
            <input
              className="ui-input"
              type="url"
              data-testid="item-product-url"
              value={formData.qr_url || ""}
              placeholder="https://babinrentals.com/products/..."
              autoComplete="off"
              onChange={(e) => setField("qr_url", e.target.value)}
            />
          </Field>
          {formData.qr_url && !validateCustomQrUrl(formData.qr_url).ok && (
            <InlineAlert tone="warn">
              Use a valid HTTPS product link. Printing with a SKU is still available.
            </InlineAlert>
          )}

          <details className="ui-card lib-details" open={labelContentOpen}>
            <summary>Label content</summary>
            <div className="lib-details-body">
              <Select
                label="Label identity type"
                name="item-entity-type"
                value={formData.entityType || "equipment_unit"}
                onChange={(val) => setField("entityType", val)}
                options={ENTITY_TYPE_OPTIONS}
              />
              {formData.qrToken && (
                <>
                  <Field
                    label="Permanent QR link (immutable)"
                    help="Stays identical when name or SKU changes so printed stickers remain valid."
                  >
                    <input
                      className="ui-input"
                      readOnly
                      value={permanentQrLink(formData.qrToken, settings)}
                      data-testid="item-qr-url-readonly"
                    />
                  </Field>
                  {!permanentQrLink(formData.qrToken, settings) && (
                    <InlineAlert tone="warn">
                      The saved QR base address is not valid, so this link is blank. Fix it in Settings.
                    </InlineAlert>
                  )}
                </>
              )}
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

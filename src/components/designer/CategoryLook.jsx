import React, { useState } from "react";
import { Button } from "../common/Button.jsx";
import { ConfirmDialog } from "../common/Modal.jsx";
import { categoryLook, designCategory, sameLook, withCategoryLook } from "../../utils/categoryDesigns.js";

/**
 * Sets, updates or removes the look that new stickers of the shown product's category start with, in the Designer and from the Library.
 * @param {Object} props
 * @param {object} props.item the product on screen
 * @param {object} props.design its design now: { sizes, options }
 * @param {object} props.categoryDesigns the saved looks
 * @param {((next: object) => void) | null} props.onSave null when the saved looks could not be read: they stay off
 * @param {() => void} [props.onClear] starts again with no looks, when the saved ones cannot be read
 * @param {boolean} [props.disabled] numbered and smart-size jobs are not looks
 */
export function CategoryLook({ item, design, categoryDesigns, onSave, onClear, disabled = false }) {
  const [asking, setAsking] = useState(false);
  if (!onSave) {
    return (
      <div className="dsg-stack" data-testid="category-look">
        <p className="ui-help" role="status">
          Saved category looks could not be read, so they are off for now. Nothing was changed.
        </p>
        {onClear && (
          <div className="dsg-row">
            <Button variant="secondary" size="sm" onClick={() => setAsking(true)}>
              Start again with no looks
            </Button>
          </div>
        )}
        <ConfirmDialog
          isOpen={asking}
          onClose={() => setAsking(false)}
          title="Start again with no category looks?"
          message="The looks saved on this computer are removed for good. Products, saved designs and the print queue stay as they are."
          confirmText="Remove the saved looks"
          cancelText="Keep them"
          onConfirm={() => {
            setAsking(false);
            onClear();
          }}
        />
      </div>
    );
  }
  const category = designCategory(item);
  const look = categoryLook(categoryDesigns, item);
  const current = look ? sameLook(look, design) : false;
  return (
    <div className="dsg-stack" data-testid="category-look">
      {look && (
        <p className="ui-help" role="status">
          {current
            ? `New ${category} stickers use this look, here and from the Library.`
            : `New ${category} stickers use another saved look, here and from the Library.`}
        </p>
      )}
      <div className="dsg-row">
        {!current && (
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => onSave(withCategoryLook(categoryDesigns, category, design))}
          >
            Use this look for new {category} stickers
          </Button>
        )}
        {look && (
          <Button
            variant="secondary"
            size="sm"
            ariaLabel={`Stop using a look for new ${category} stickers`}
            onClick={() => onSave(withCategoryLook(categoryDesigns, category, null))}
          >
            Stop using it
          </Button>
        )}
      </div>
    </div>
  );
}

export default CategoryLook;

import React from "react";
import { Button } from "../common/Button.jsx";
import { categoryLook, designCategory, sameLook, withCategoryLook } from "../../utils/categoryDesigns.js";

/**
 * Sets, updates or removes the look that new stickers of the shown product's category start with in the Designer.
 * @param {Object} props
 * @param {object} props.item the product on screen
 * @param {object} props.design its design now: { sizes, options }
 * @param {object} props.categoryDesigns the saved looks
 * @param {((next: object) => void) | null} props.onSave null when the saved looks could not be read: they stay off
 * @param {boolean} [props.disabled] numbered and smart-size jobs are not looks
 */
export function CategoryLook({ item, design, categoryDesigns, onSave, disabled = false }) {
  if (!onSave) {
    return (
      <p className="ui-help" role="status">
        Saved category looks could not be read, so they are off for now. Nothing was changed.
      </p>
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
            ? `New ${category} stickers in the Designer start with this look.`
            : `New ${category} stickers in the Designer start with another saved look.`}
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

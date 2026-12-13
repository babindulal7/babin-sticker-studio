import React from "react";

/**
 * Pick one of a few options (single select, aria-pressed buttons).
 * @param {Object} props
 * @param {Array<{id: string, label: React.ReactNode, disabled?: boolean}>} props.items
 * @param {string} props.value the id of the selected item
 * @param {(id: string) => void} props.onChange
 * @param {string} props.ariaLabel
 */
export function SegmentedControl({ items = [], value, onChange, ariaLabel, className }) {
  return (
    <div role="group" aria-label={ariaLabel} className={["ui-seg", className].filter(Boolean).join(" ")}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={item.id === value}
          disabled={item.disabled}
          onClick={() => onChange?.(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export default SegmentedControl;

import React from "react";
import { C, TYPE_COLORS, getEquipmentType } from "../../config/tokens.js";
import { ICON_SIZE, ICON_STROKE, TYPE_ICONS } from "./Icon.jsx";

// The on-screen icon for an equipment type. Unknown types fall back to the generic package icon.
export function getTypeIcon(type, color = C.white, size = ICON_SIZE.xs, stroke = ICON_STROKE) {
  const Glyph = TYPE_ICONS[type] || TYPE_ICONS.Other;
  return <Glyph size={size} color={color} strokeWidth={stroke} aria-hidden="true" focusable="false" />;
}

/** The category's icon alone, for places that already show the category as text. */
export function CategoryTypeIcon({ category = "", name = "" }) {
  const type = getEquipmentType(category, name);
  const color = TYPE_COLORS[type] || TYPE_COLORS.Other || C.white;
  return (
    <span aria-hidden="true" style={{ display: "inline-flex", color, flexShrink: 0 }}>
      {getTypeIcon(type, color, ICON_SIZE.sm)}
    </span>
  );
}

/**
 * A small badge with the equipment type's icon and the category name.
 * `neutral` draws the icon and ring in grey instead of the category colour, for places where several
 * colours would compete with a status (for example a row that also carries a status chip).
 */
export function CategoryTypeBadge({ category = "", name = "", compact = false, forceLabel = "", neutral = false }) {
  const type = getEquipmentType(category, name);
  const color = neutral ? "var(--text-2)" : TYPE_COLORS[type] || TYPE_COLORS.Other || C.white;
  const label = forceLabel || category || type || "Other";
  return (
    <span
      title={label}
      className={`ui-typebadge${compact ? " ui-typebadge--compact" : ""}${neutral ? " ui-typebadge--neutral" : ""}`}
      style={{ "--tb": color }}
    >
      <span className="ui-typebadge-icon">{getTypeIcon(type, color, ICON_SIZE.xs)}</span>
      <span className="ui-typebadge-label">{label}</span>
    </span>
  );
}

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

export function CategoryTypeBadge({ category = "", name = "", compact = false, forceLabel = "" }) {
  const type = getEquipmentType(category, name);
  const color = TYPE_COLORS[type] || TYPE_COLORS.Other || C.white;
  const label = forceLabel || category || type || "Other";
  const iconSize = ICON_SIZE.xs;
  return (
    <span
      title={label}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        background: "var(--wash)",
        border: `1px solid color-mix(in srgb, ${color} 40%, transparent)`,
        borderRadius: 6,
        padding: compact ? "2px 7px" : "3px 8px",
        maxWidth: "100%",
        minWidth: 0,
      }}
    >
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          color,
          flexShrink: 0,
        }}
      >
        {getTypeIcon(type, color, iconSize)}
      </span>
      <span
        style={{
          fontSize: compact ? 10 : 11,
          fontWeight: 600,
          color: C.white,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          minWidth: 0,
        }}
      >
        {label}
      </span>
    </span>
  );
}

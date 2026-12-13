import React from "react";
import { AlertTriangle, Archive, CheckCircle2, Circle, Clock, Info, XCircle } from "lucide-react";

// One meaning per tone (DESIGN_PLAN A4): gray = not started, blue = info or ready, amber = needs attention,
// orange = in progress, green = done, red = failed or blocked, dim = archived.
export const STATUS_TONE_ICONS = {
  gray: Circle,
  blue: Info,
  green: CheckCircle2,
  amber: AlertTriangle,
  orange: Clock,
  red: XCircle,
  dim: Archive,
};

/**
 * Status as icon + word + tone, never colour alone.
 * @param {Object} props
 * @param {"gray"|"blue"|"green"|"amber"|"orange"|"red"|"dim"} [props.tone="gray"]
 * @param {React.ComponentType<any>} [props.icon] a lucide icon; defaults to the tone's icon
 * @param {boolean} [props.solid] filled chip, for the one status per row that must stand out
 * @param {React.ReactNode} props.children the status word
 */
export function StatusChip({ tone = "gray", icon, solid = false, className, children, ...rest }) {
  const Glyph = icon || STATUS_TONE_ICONS[tone] || STATUS_TONE_ICONS.gray;
  const classes = ["ui-status", `ui-status--${tone}`, solid && "ui-status--solid", className].filter(Boolean).join(" ");
  return (
    <span className={classes} {...rest}>
      <Glyph size={14} aria-hidden="true" focusable="false" />
      {children}
    </span>
  );
}

export default StatusChip;

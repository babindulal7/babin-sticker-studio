import React from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { IconButton } from "./Button.jsx";

const TONE_ICONS = { error: XCircle, warn: AlertTriangle, info: Info, ok: CheckCircle2 };

/**
 * A message that belongs next to what it is about. Errors use role="alert"; the other tones role="status".
 * It renders nothing when there is no title and no content, so an empty live region is never mounted.
 * @param {Object} props
 * @param {"error"|"warn"|"info"|"ok"} [props.tone="error"]
 * @param {React.ReactNode} [props.title]
 * @param {() => void} [props.onDismiss] shows a 44 px Dismiss button
 * @param {string} [props.role] overrides the default role
 * @param {React.ReactNode} [props.actions] buttons shown under the message
 */
export function InlineAlert({ tone = "error", title, children, onDismiss, role, actions, className, ...rest }) {
  const hasContent = React.Children.toArray(children).some((child) => child !== "");
  if (!title && !hasContent) return null;
  const Glyph = TONE_ICONS[tone] || TONE_ICONS.error;
  const classes = ["ui-alert", tone !== "error" && `ui-alert--${tone}`, className].filter(Boolean).join(" ");
  return (
    <div className={classes} role={role || (tone === "error" ? "alert" : "status")} {...rest}>
      <Glyph size={18} aria-hidden="true" focusable="false" />
      <div className="ui-alert-body">
        {title && <strong className="ui-alert-title">{title}</strong>}
        {hasContent && children}
        {actions && <div className="ui-alert-actions">{actions}</div>}
      </div>
      {onDismiss && (
        <IconButton ariaLabel="Dismiss" size="sm" onClick={onDismiss}>
          <X size={16} aria-hidden="true" />
        </IconButton>
      )}
    </div>
  );
}

export default InlineAlert;

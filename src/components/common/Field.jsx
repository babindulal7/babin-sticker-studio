import React, { cloneElement, isValidElement, useId } from "react";
import { AlertTriangle } from "lucide-react";

const join = (...parts) => parts.filter(Boolean).join(" ") || undefined;

/** The ids a field's label, help text and error use, and the aria attributes its control needs. */
export function fieldIds(id, { help, error } = {}) {
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return { id, helpId, errorId, describedBy: join(helpId, errorId) };
}

/**
 * Label, control, help text and inline error in one column.
 *
 * `children` is ONE control element (input, select, textarea); it is cloned with the id, aria-describedby,
 * aria-invalid and aria-required it needs. When the control needs a wrapper (an icon inside the input),
 * pass a function instead: it receives those props and returns the node to render.
 *
 * The <label> text is exactly `label`. "Required" is a sibling, outside the label, so the control's
 * accessible name stays the bare label.
 *
 * @param {Object} props
 * @param {React.ReactNode} [props.label]
 * @param {boolean} [props.required]
 * @param {React.ReactNode} [props.help]
 * @param {React.ReactNode} [props.error]
 * @param {string} [props.id] defaults to the control's own id, then a generated one
 * @param {string} [props.className]
 */
export function Field({ label, required = false, help, error, id, className, children }) {
  const generated = useId();
  const own = isValidElement(children) ? children.props.id : undefined;
  const ids = fieldIds(id || own || `field-${generated}`, { help, error });

  const controlProps = {
    id: ids.id,
    "aria-describedby": ids.describedBy,
    "aria-invalid": error ? "true" : undefined,
    "aria-required": required ? "true" : undefined,
  };

  let control = null;
  if (typeof children === "function") {
    control = children(controlProps);
  } else if (isValidElement(children)) {
    control = cloneElement(children, {
      id: ids.id,
      "aria-describedby": join(children.props["aria-describedby"], ids.describedBy),
      "aria-invalid": error ? "true" : children.props["aria-invalid"],
      "aria-required": required ? "true" : children.props["aria-required"],
    });
  }

  return (
    <div className={join("ui-field", className)}>
      {label && (
        <div className="ui-label">
          <label htmlFor={ids.id}>{label}</label>
          {required && <span className="ui-req">Required</span>}
        </div>
      )}
      {control}
      {help && (
        <p className="ui-help" id={ids.helpId}>
          {help}
        </p>
      )}
      {error && (
        <p className="ui-error" id={ids.errorId}>
          <AlertTriangle size={14} aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}

export default Field;

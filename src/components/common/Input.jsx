import React from "react";
import { Field } from "./Field.jsx";

const cls = (...parts) => parts.filter(Boolean).join(" ");

// Callers have always passed `helperText`; `helper` is the shorter alias used by newer code.
const helpOf = (helper, helperText) => helper ?? helperText;

/**
 * Text input. Appearance comes from .ui-input; label, help and error text from <Field>.
 * onChange receives the new VALUE (a string), not the event.
 * @param {Object} props
 * @param {string} [props.label]
 * @param {string} [props.placeholder]
 * @param {string} [props.value]
 * @param {(value: string) => void} [props.onChange]
 * @param {string} [props.type="text"]
 * @param {boolean} [props.disabled=false]
 * @param {boolean} [props.required=false]
 * @param {string} [props.error] inline error, linked to the input with aria-describedby
 * @param {string} [props.helperText] (alias: helper)
 * @param {React.ReactNode} [props.leftIcon]
 * @param {React.ReactNode} [props.rightIcon]
 * @param {string} [props.id]
 * @param {string} [props.name]
 * @param {string} [props.autoComplete]
 * @param {string} [props.className] extra class for the input element
 * @param {React.CSSProperties} [props.style] style for the input element
 */
export function Input({
  label,
  placeholder,
  value = "",
  onChange,
  type = "text",
  disabled = false,
  required = false,
  error,
  helperText,
  helper,
  leftIcon,
  rightIcon,
  id,
  name,
  autoComplete,
  className,
  style,
  ...rest
}) {
  return (
    <Field label={label} required={required} help={helpOf(helper, helperText)} error={error} id={id || name}>
      {(a11y) => (
        <div className={cls("ui-input-wrap", leftIcon && "ui-input-wrap--left", rightIcon && "ui-input-wrap--right")}>
          {leftIcon && (
            <span className="ui-input-icon ui-input-icon--left" aria-hidden="true">
              {leftIcon}
            </span>
          )}
          <input
            {...rest}
            {...a11y}
            name={name}
            type={type}
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange?.(e.target.value)}
            disabled={disabled}
            required={required}
            autoComplete={autoComplete}
            className={cls("ui-input", className)}
            style={style}
          />
          {rightIcon && (
            <span className="ui-input-icon ui-input-icon--right" aria-hidden="true">
              {rightIcon}
            </span>
          )}
        </div>
      )}
    </Field>
  );
}

// An option is {value, label}, or a plain string that serves as both.
const optionOf = (opt) => (opt !== null && typeof opt === "object" ? opt : { value: opt, label: opt });

/**
 * Select. onChange receives the new VALUE (a string), not the event.
 * @param {Object} props
 * @param {Array<{value: string, label: string}|string>} [props.options=[]]
 * @param {string} [props.placeholder] shown as a disabled first option
 */
export function Select({
  label,
  placeholder,
  value = "",
  onChange,
  options = [],
  disabled = false,
  required = false,
  error,
  helperText,
  helper,
  id,
  name,
  className,
  style,
  ...rest
}) {
  return (
    <Field label={label} required={required} help={helpOf(helper, helperText)} error={error} id={id || name}>
      {(a11y) => (
        <select
          {...rest}
          {...a11y}
          name={name}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          disabled={disabled}
          required={required}
          className={cls("ui-select", className)}
          style={style}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((raw) => {
            const opt = optionOf(raw);
            return (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            );
          })}
        </select>
      )}
    </Field>
  );
}

/** Multi-line text input. onChange receives the new VALUE (a string), not the event. */
export function Textarea({
  label,
  placeholder,
  value = "",
  onChange,
  disabled = false,
  required = false,
  error,
  helperText,
  helper,
  rows = 4,
  id,
  name,
  className,
  style,
  ...rest
}) {
  return (
    <Field label={label} required={required} help={helpOf(helper, helperText)} error={error} id={id || name}>
      {(a11y) => (
        <textarea
          {...rest}
          {...a11y}
          name={name}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          disabled={disabled}
          required={required}
          rows={rows}
          className={cls("ui-textarea", className)}
          style={style}
        />
      )}
    </Field>
  );
}

export default Input;

import React from "react";
import { ChevronDown } from "lucide-react";
import { C } from "../../config/tokens.js";
import { Icon } from "./Icon.jsx";

// One label style for every form field (Input, Select, Textarea), matching the uppercase labels
// used across the app's forms.
const LABEL_STYLE = {
  fontSize: 11,
  fontWeight: 700,
  color: C.muted,
  textTransform: "uppercase",
  letterSpacing: "0.06em",
  display: "flex",
  alignItems: "center",
  gap: 4,
};

/**
 * Text input component with consistent styling.
 * @param {Object} props
 * @param {string} [props.label]
 * @param {string} [props.placeholder]
 * @param {string} [props.value]
 * @param {(value: string) => void} [props.onChange]
 * @param {string} [props.type="text"]
 * @param {boolean} [props.disabled=false]
 * @param {boolean} [props.required=false]
 * @param {string} [props.error]
 * @param {string} [props.helperText]
 * @param {React.ReactNode} [props.leftIcon]
 * @param {React.ReactNode} [props.rightIcon]
 * @param {string} [props.id]
 * @param {string} [props.name]
 * @param {string} [props.autoComplete]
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
  leftIcon,
  rightIcon,
  id,
  name,
  autoComplete,
  style: callerStyle,
  ...rest
}) {
  const generatedId = React.useId?.() || Math.random().toString(36).slice(2, 9);
  const inputId = id || name || `input-${generatedId}`;
  const errorId = error ? `${inputId}-error` : undefined;
  const helperId = helperText ? `${inputId}-helper` : undefined;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 6,
        width: callerStyle?.width || "100%",
      }}
    >
      {label && (
        <label htmlFor={inputId} style={LABEL_STYLE}>
          {label}
          {required && <span style={{ color: C.red }}>*</span>}
        </label>
      )}

      <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
        {leftIcon && (
          <span
            style={{
              position: "absolute",
              left: 12,
              color: C.muted,
              pointerEvents: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            aria-hidden="true"
          >
            {leftIcon}
          </span>
        )}

        <input
          id={inputId}
          name={name}
          type={type}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          disabled={disabled}
          required={required}
          autoComplete={autoComplete}
          aria-invalid={error ? "true" : "false"}
          aria-describedby={[errorId, helperId].filter(Boolean).join(" ") || undefined}
          style={{
            width: "100%",
            padding: leftIcon ? "8px 12px 8px 40px" : rightIcon ? "8px 40px 8px 12px" : "8px 12px",
            background: disabled ? "var(--control)" : "var(--surface2)",
            border: `1px solid ${error ? C.red : C.border}`,
            borderRadius: 6,
            color: disabled ? C.disabled : C.white,
            fontSize: 13,
            fontFamily: "inherit",
            outline: "none",
            transition: "border-color .15s, box-shadow .15s",
            boxSizing: "border-box",
            ...callerStyle,
          }}
          onFocus={(e) => {
            e.currentTarget.style.borderColor = error ? C.red : C.blue;
            e.currentTarget.style.boxShadow = `0 0 0 2px ${error ? "rgba(215,25,32,0.2)" : "rgba(28,98,196,0.2)"}`;
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            e.currentTarget.style.borderColor = error ? C.red : C.border;
            e.currentTarget.style.boxShadow = "none";
            rest.onBlur?.(e);
          }}
          {...rest}
        />

        {rightIcon && (
          <span
            style={{
              position: "absolute",
              right: 12,
              color: C.muted,
              pointerEvents: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            aria-hidden="true"
          >
            {rightIcon}
          </span>
        )}
      </div>

      {error && (
        <p
          id={errorId}
          style={{
            margin: 0,
            fontSize: 11,
            color: "var(--error-text)",
            display: "flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          {error}
        </p>
      )}

      {helperText && !error && (
        <p id={helperId} style={{ margin: 0, fontSize: 11, color: C.muted }}>
          {helperText}
        </p>
      )}
    </div>
  );
}

/**
 * Select component with consistent styling.
 * @param {Object} props
 * @param {string} [props.label]
 * @param {string} [props.placeholder]
 * @param {string} [props.value]
 * @param {(value: string) => void} [props.onChange]
 * @param {Array<{value: string, label: string}>} [props.options=[]]
 * @param {boolean} [props.disabled=false]
 * @param {boolean} [props.required=false]
 * @param {string} [props.error]
 * @param {string} [props.helperText]
 * @param {string} [props.id]
 * @param {string} [props.name]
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
  id,
  name,
  style: callerStyle,
  ...rest
}) {
  const generatedId = React.useId?.() || Math.random().toString(36).slice(2, 9);
  const selectId = id || name || `select-${generatedId}`;
  const errorId = error ? `${selectId}-error` : undefined;
  const helperId = helperText ? `${selectId}-helper` : undefined;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 6,
        width: callerStyle?.width || "100%",
      }}
    >
      {label && (
        <label htmlFor={selectId} style={LABEL_STYLE}>
          {label}
          {required && <span style={{ color: C.red }}>*</span>}
        </label>
      )}

      <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
        <select
          id={selectId}
          name={name}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          disabled={disabled}
          required={required}
          aria-invalid={error ? "true" : "false"}
          aria-describedby={[errorId, helperId].filter(Boolean).join(" ") || undefined}
          style={{
            width: "100%",
            padding: "8px 12px",
            background: disabled ? "var(--control)" : "var(--surface2)",
            border: `1px solid ${error ? C.red : value ? C.border : C.border}`,
            borderRadius: 6,
            color: disabled ? C.disabled : value ? C.white : C.muted,
            fontSize: 13,
            fontFamily: "inherit",
            outline: "none",
            cursor: disabled ? "not-allowed" : "pointer",
            transition: "border-color .15s, box-shadow .15s",
            appearance: "none",
            paddingRight: 40,
            boxSizing: "border-box",
            ...callerStyle,
          }}
          onFocus={(e) => {
            e.currentTarget.style.borderColor = error ? C.red : C.blue;
            e.currentTarget.style.boxShadow = `0 0 0 2px ${error ? "rgba(215,25,32,0.2)" : "rgba(28,98,196,0.2)"}`;
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            e.currentTarget.style.borderColor = error ? C.red : C.border;
            e.currentTarget.style.boxShadow = "none";
            rest.onBlur?.(e);
          }}
          {...rest}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <span
          style={{
            position: "absolute",
            right: 12,
            top: "50%",
            transform: "translateY(-50%)",
            color: disabled ? C.disabled : C.muted,
            pointerEvents: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
          aria-hidden="true"
        >
          <Icon as={ChevronDown} size="sm" />
        </span>
      </div>

      {error && (
        <p
          id={errorId}
          style={{
            margin: 0,
            fontSize: 11,
            color: "var(--error-text)",
            display: "flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          {error}
        </p>
      )}

      {helperText && !error && (
        <p id={helperId} style={{ margin: 0, fontSize: 11, color: C.muted }}>
          {helperText}
        </p>
      )}
    </div>
  );
}

/**
 * Textarea component with consistent styling.
 */
export function Textarea({
  label,
  placeholder,
  value = "",
  onChange,
  disabled = false,
  required = false,
  error,
  helperText,
  rows = 4,
  id,
  name,
  style: callerStyle,
  ...rest
}) {
  const generatedId = React.useId?.() || Math.random().toString(36).slice(2, 9);
  const textareaId = id || name || `textarea-${generatedId}`;
  const errorId = error ? `${textareaId}-error` : undefined;
  const helperId = helperText ? `${textareaId}-helper` : undefined;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 6,
        width: callerStyle?.width || "100%",
      }}
    >
      {label && (
        <label htmlFor={textareaId} style={LABEL_STYLE}>
          {label}
          {required && <span style={{ color: C.red }}>*</span>}
        </label>
      )}

      <textarea
        id={textareaId}
        name={name}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        disabled={disabled}
        required={required}
        rows={rows}
        aria-invalid={error ? "true" : "false"}
        aria-describedby={[errorId, helperId].filter(Boolean).join(" ") || undefined}
        style={{
          width: "100%",
          padding: "10px 12px",
          background: disabled ? "var(--control)" : "var(--surface2)",
          border: `1px solid ${error ? C.red : C.border}`,
          borderRadius: 6,
          color: disabled ? C.disabled : C.white,
          fontSize: 13,
          fontFamily: "inherit",
          outline: "none",
          resize: "vertical",
          minHeight: rows * 24,
          transition: "border-color .15s, box-shadow .15s",
          boxSizing: "border-box",
          ...callerStyle,
        }}
        onFocus={(e) => {
          e.currentTarget.style.borderColor = error ? C.red : C.blue;
          e.currentTarget.style.boxShadow = `0 0 0 2px ${error ? "rgba(215,25,32,0.2)" : "rgba(28,98,196,0.2)"}`;
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          e.currentTarget.style.borderColor = error ? C.red : C.border;
          e.currentTarget.style.boxShadow = "none";
          rest.onBlur?.(e);
        }}
        {...rest}
      />

      {error && (
        <p
          id={errorId}
          style={{
            margin: 0,
            fontSize: 11,
            color: "var(--error-text)",
            display: "flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          {error}
        </p>
      )}

      {helperText && !error && (
        <p id={helperId} style={{ margin: 0, fontSize: 11, color: C.muted }}>
          {helperText}
        </p>
      )}
    </div>
  );
}

export default Input;

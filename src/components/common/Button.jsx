import React from "react";

/**
 * Reusable button component with consistent styling.
 * @param {Object} props
 * @param {React.ReactNode} props.children
 * @param {() => void} [props.onClick]
 * @param {"primary"|"secondary"|"ghost"|"danger"} [props.variant="primary"]
 * @param {"sm"|"md"|"lg"} [props.size="md"]
 * @param {boolean} [props.disabled=false]
 * @param {boolean} [props.loading=false]
 * @param {React.ReactNode} [props.leftIcon]
 * @param {React.ReactNode} [props.rightIcon]
 * @param {string} [props.ariaLabel]
 * @param {string} [props.type="button"]
 */
export function Button({
  children,
  onClick,
  variant = "primary",
  size = "md",
  disabled = false,
  loading = false,
  leftIcon,
  rightIcon,
  ariaLabel,
  type = "button",
  className,
  style: callerStyle,
  ...rest
}) {
  // A caller's style is merged over the variant styles, never replacing them.
  const baseStyle = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    border: "none",
    borderRadius: 6,
    cursor: disabled || loading ? "not-allowed" : "pointer",
    fontFamily: "inherit",
    fontWeight: 600,
    transition: "all .15s ease",
    opacity: disabled || loading ? 0.6 : 1,
  };

  const variantStyles = {
    primary: {
      background: "var(--red)",
      color: "#FFFFFF",
      border: "1px solid transparent",
    },
    secondary: {
      background: "var(--control2)",
      color: "var(--text)",
      border: "1px solid var(--border)",
    },
    ghost: {
      background: "transparent",
      color: "var(--text)",
      border: "1px solid transparent",
    },
    danger: {
      background: "var(--red)",
      color: "#FFFFFF",
      border: "1px solid transparent",
    },
  };

  const sizeStyles = {
    sm: { padding: "4px 10px", fontSize: 11 },
    md: { padding: "8px 16px", fontSize: 12 },
    lg: { padding: "12px 24px", fontSize: 13 },
  };

  const style = {
    ...baseStyle,
    ...variantStyles[variant],
    ...sizeStyles[size],
    ...callerStyle,
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      aria-label={ariaLabel}
      aria-busy={loading}
      className={["ui-btn", `ui-btn-${variant}`, className].filter(Boolean).join(" ")}
      style={style}
      {...rest}
    >
      {loading ? (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span
            style={{
              width: 12,
              height: 12,
              border: "2px solid currentColor",
              borderRightColor: "transparent",
              borderRadius: "50%",
              animation: "spin 0.8s linear infinite",
            }}
          />
          <span>Loading...</span>
        </span>
      ) : (
        <>
          {leftIcon && <span aria-hidden="true">{leftIcon}</span>}
          <span>{children}</span>
          {rightIcon && <span aria-hidden="true">{rightIcon}</span>}
        </>
      )}
    </button>
  );
}

/**
 * Icon-only button for toolbars.
 */
export function IconButton({
  onClick,
  children,
  variant = "ghost",
  size = "md",
  disabled = false,
  ariaLabel,
  style: callerStyle,
  ...rest
}) {
  return (
    <Button
      onClick={onClick}
      variant={variant}
      size={size}
      disabled={disabled}
      ariaLabel={ariaLabel}
      {...rest}
      style={{ padding: size === "sm" ? "4px" : size === "lg" ? "10px" : "6px", ...callerStyle }}
    >
      {children}
    </Button>
  );
}

export default Button;

import React from "react";

/**
 * The one button. Appearance comes from the .ui-btn classes (src/config/css/components.js);
 * nothing here sets colour, padding or radius inline, so the CSS kit controls it.
 * A caller's `style` is still passed through, last.
 * @param {Object} props
 * @param {React.ReactNode} props.children
 * @param {() => void} [props.onClick]
 * @param {"primary"|"secondary"|"selector"|"ghost"|"danger"} [props.variant="primary"]
 * @param {"md"|"sm"} [props.size="md"] sm only narrows the padding and font; it is still 44 px high
 * @param {boolean} [props.tall] 56 px, for the one primary verb of a page
 * @param {boolean} [props.floor] 48 px
 * @param {boolean} [props.block] full width
 * @param {boolean} [props.disabled=false]
 * @param {boolean} [props.loading=false] shows a spinner and keeps the label. The button stays focusable
 *   (aria-disabled, not disabled) so keyboard focus is not lost while the action runs; its click is ignored.
 * @param {string} [props.loadingText="Loading..."] announced to assistive technology while loading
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
  tall = false,
  floor = false,
  block = false,
  disabled = false,
  loading = false,
  loadingText = "Loading...",
  leftIcon,
  rightIcon,
  ariaLabel,
  type = "button",
  className,
  style,
  ...rest
}) {
  // The old "lg" size meant the roomiest button; it maps to the tall (56 px) one.
  const isTall = tall || size === "lg";
  // A busy button is inactive but still focusable, so its click handler is guarded instead of disabling it.
  const inactive = disabled || loading;
  const handleClick = (event) => {
    if (inactive) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };

  const classes = [
    "ui-btn",
    `ui-btn-${variant}`,
    size === "sm" && "ui-btn--sm",
    isTall && "ui-btn--tall",
    floor && "ui-btn--floor",
    block && "ui-btn--block",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type={type}
      onClick={handleClick}
      disabled={disabled}
      aria-disabled={inactive ? "true" : undefined}
      aria-label={ariaLabel}
      aria-busy={loading ? "true" : undefined}
      className={classes}
      style={style}
      {...rest}
    >
      {loading ? (
        <>
          <span className="ui-spinner" aria-hidden="true" />
          <span>{children}</span>
          <span className="sr-only" role="status">
            {loadingText}
          </span>
        </>
      ) : (
        <>
          {leftIcon && <span aria-hidden="true">{leftIcon}</span>}
          {children}
          {rightIcon && <span aria-hidden="true">{rightIcon}</span>}
        </>
      )}
    </button>
  );
}

/**
 * Icon-only button for toolbars: 44 x 44, with its name as aria-label and tooltip.
 * @param {Object} props
 * @param {string} props.ariaLabel required: the button has no visible text
 */
export function IconButton({
  onClick,
  children,
  variant = "ghost",
  size = "md",
  disabled = false,
  ariaLabel,
  className,
  title,
  ...rest
}) {
  return (
    <Button
      onClick={onClick}
      variant={variant}
      size={size}
      disabled={disabled}
      ariaLabel={ariaLabel}
      title={title ?? ariaLabel}
      className={["ui-btn--icon", className].filter(Boolean).join(" ")}
      {...rest}
    >
      {children}
    </Button>
  );
}

export default Button;

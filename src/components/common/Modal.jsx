import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { Button, IconButton } from "./Button.jsx";

// Everything a keyboard user can land on inside a dialog.
const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled]):not([type=hidden])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "summary",
  "[contenteditable=true]",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

// A hidden node (display:none, inside a closed <details>) has no layout boxes and cannot take focus.
const isVisible = (el) => el.getClientRects().length > 0;

/**
 * Focus trap hook for accessibility.
 *
 * Keeps Tab and Shift+Tab inside the container while it is enabled and gives focus back to whatever
 * had it before when the container closes.
 *
 * Initial focus: the first `[data-autofocus]` inside the container, else the first focusable element,
 * or the container itself when `focusContainer` is set (the Modal does this so a screen reader starts
 * at the dialog title, not on the close button).
 * @param {boolean} enabled
 * @param {{ focusContainer?: boolean, initialFocus?: React.RefObject<HTMLElement> | string }} [options]
 */
export function useFocusTrap(enabled, { focusContainer = false, initialFocus } = {}) {
  const containerRef = useRef(null);
  // Read inside the effect through a ref, so a new options object each render does not re-run it.
  const optionsRef = useRef({ focusContainer, initialFocus });
  useEffect(() => {
    optionsRef.current = { focusContainer, initialFocus };
  });

  useEffect(() => {
    if (!enabled) return undefined;

    const container = containerRef.current;
    if (!container) return undefined;

    const getFocusables = () => Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(isVisible);

    // Remember where focus came from so it can be restored on close.
    const previouslyFocused = document.activeElement;

    function handleTab(e) {
      if (e.key !== "Tab") return;

      const items = getFocusables();
      if (!items.length) {
        e.preventDefault();
        container.focus();
        return;
      }

      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;

      if (e.shiftKey && (active === first || active === container || !container.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !container.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleTab);

    // Move focus into the dialog so keyboard users start inside it.
    const { focusContainer: wantContainer, initialFocus: wanted } = optionsRef.current;
    let initial = null;
    if (wanted && typeof wanted === "object") initial = wanted.current;
    else if (typeof wanted === "string") initial = container.querySelector(wanted);
    if (!initial) initial = container.querySelector("[data-autofocus]");
    if (!initial) initial = wantContainer ? container : getFocusables()[0] || container;
    initial.focus();

    return () => {
      document.removeEventListener("keydown", handleTab);
      if (previouslyFocused && typeof previouslyFocused.focus === "function" && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, [enabled]);

  return containerRef;
}

// The open dialogs, bottom to top. Escape closes only the top-most one.
const openDialogs = [];

/**
 * Modal dialog (a bottom sheet on phones): focus trap, Escape, scroll lock, role="dialog".
 * Styled by the .ui-modal* classes. The scrim is not a button: a press on it closes the dialog.
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {() => void} props.onClose
 * @param {React.ReactNode} props.children
 * @param {string} [props.title]
 * @param {string} [props.description]
 * @param {string} [props.describedBy] id of an element in children that describes the dialog
 * @param {string} [props.ariaLabel] names the dialog when there is no title
 * @param {"sm"|"md"|"lg"|"xl"|"full"} [props.size="md"]
 * @param {boolean} [props.closeOnOverlayClick=true]
 * @param {boolean} [props.closeOnEscape=true]
 * @param {React.ReactNode} [props.footer]
 * @param {boolean} [props.showCloseButton=true]
 * @param {React.RefObject<HTMLElement> | string} [props.initialFocus] what to focus first (default: [data-autofocus], else the dialog)
 */
export function Modal({
  isOpen,
  onClose,
  children,
  title,
  description,
  describedBy,
  ariaLabel,
  size = "md",
  closeOnOverlayClick = true,
  closeOnEscape = true,
  footer,
  showCloseButton = true,
  initialFocus,
}) {
  const containerRef = useFocusTrap(isOpen, { focusContainer: true, initialFocus });
  const reactId = useId();
  const titleId = `modal-title-${reactId}`;
  const descriptionId = `modal-description-${reactId}`;
  const describedById = description ? descriptionId : describedBy;

  useEffect(() => {
    if (!isOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  // The latest handlers, read at key time: re-registering on every new onClose would move this dialog
  // to the top of the stack and let Escape close the wrong one.
  const latestRef = useRef({ onClose, closeOnEscape });
  useEffect(() => {
    latestRef.current = { onClose, closeOnEscape };
  });

  useEffect(() => {
    if (!isOpen) return undefined;
    const token = {};
    openDialogs.push(token);
    function handleKeyDown(e) {
      if (e.key !== "Escape" || !latestRef.current.closeOnEscape) return;
      if (openDialogs[openDialogs.length - 1] !== token) return;
      latestRef.current.onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      const at = openDialogs.indexOf(token);
      if (at >= 0) openDialogs.splice(at, 1);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const hasHead = Boolean(title || description || showCloseButton);

  return (
    <div
      className="ui-modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (closeOnOverlayClick && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={containerRef}
        className={`ui-modal ui-modal--${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : ariaLabel}
        aria-describedby={describedById || undefined}
        tabIndex={-1}
      >
        {hasHead && (
          <div className="ui-modal-head">
            <div>
              {title && (
                <h2 id={titleId} className="ui-modal-title">
                  {title}
                </h2>
              )}
              {description && (
                <p id={descriptionId} className="ui-modal-desc">
                  {description}
                </p>
              )}
            </div>
            {showCloseButton && (
              <IconButton ariaLabel="Close dialog" onClick={onClose}>
                <X size={18} aria-hidden="true" />
              </IconButton>
            )}
          </div>
        )}

        <div className="ui-modal-body">{children}</div>

        {footer && <div className="ui-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/**
 * Confirmation dialog. The safe action sits left and takes initial focus; the confirming action sits right.
 * Name both buttons with verbs (cancelText "Keep it", confirmText "Delete 3 items").
 */
export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title = "Confirm",
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  variant = "danger",
  loading = false,
  confirmDisabled = false,
  children,
}) {
  const messageId = useId();
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      describedBy={messageId}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading} data-autofocus="">
            {cancelText}
          </Button>
          <Button variant={variant} onClick={onConfirm} loading={loading} disabled={confirmDisabled}>
            {confirmText}
          </Button>
        </>
      }
    >
      <p id={messageId} className="ui-confirm-text">
        {message}
      </p>
      {children}
    </Modal>
  );
}

export default Modal;

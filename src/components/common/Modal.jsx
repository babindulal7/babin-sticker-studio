import React, { useEffect, useId, useRef } from "react";
import { C } from "../../config/tokens.js";
import { Button } from "./Button.jsx";
import { CONCEPT_ICONS, Icon } from "./Icon.jsx";

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

/**
 * Focus trap hook for accessibility.
 *
 * Keeps Tab and Shift+Tab inside the container while it is enabled, and moves focus
 * back to the first focusable element when focus escapes the container.
 */
export function useFocusTrap(enabled) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!enabled) return undefined;

    const container = containerRef.current;
    if (!container) return undefined;

    const getFocusables = () => Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));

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

      if (e.shiftKey && (active === first || !container.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !container.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleTab);

    // Start on the field the dialog marks with data-autofocus, else the first focusable element. React's
    // autoFocus is no use here: it moves focus before previouslyFocused is read and sets no attribute.
    const initial = container.querySelector("[data-autofocus]") || getFocusables()[0] || container;
    initial.focus();

    return () => {
      document.removeEventListener("keydown", handleTab);
      if (previouslyFocused && typeof previouslyFocused.focus === "function") {
        previouslyFocused.focus();
      }
    };
  }, [enabled]);

  return containerRef;
}

/**
 * Modal overlay component with focus trap, keyboard support, and portal rendering.
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {() => void} props.onClose
 * @param {React.ReactNode} props.children
 * @param {string} [props.title]
 * @param {string} [props.description]
 * @param {string} [props.describedBy] id of an element in children that describes the dialog
 * @param {"sm"|"md"|"lg"|"xl"|"full"} [props.size="md"]
 * @param {boolean} [props.closeOnOverlayClick=true]
 * @param {boolean} [props.closeOnEscape=true]
 * @param {React.ReactNode} [props.footer]
 * @param {boolean} [props.showCloseButton=true]
 */
export function Modal({
  isOpen,
  onClose,
  children,
  title,
  description,
  describedBy,
  size = "md",
  closeOnOverlayClick = true,
  closeOnEscape = true,
  footer,
  showCloseButton = true,
}) {
  const containerRef = useFocusTrap(isOpen);
  const reactId = useId();
  const titleId = `modal-title-${reactId}`;
  const descriptionId = `modal-description-${reactId}`;
  const describedById = description ? descriptionId : describedBy;

  useEffect(() => {
    if (!isOpen) return undefined;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  useEffect(() => {
    function handleKeyDown(e) {
      if (!closeOnEscape) return;
      if (e.key === "Escape") {
        onClose();
      }
    }
    if (isOpen) {
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, closeOnEscape, onClose]);

  if (!isOpen) return null;

  const sizeStyles = {
    sm: { maxWidth: 420 },
    md: { maxWidth: 560 },
    lg: { maxWidth: 720 },
    xl: { maxWidth: 960 },
    full: { maxWidth: "90vw" },
  };

  return (
    <div
      className="ui-modal-overlay"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        background: "rgba(0,0,0,0.6)",
      }}
    >
      {closeOnOverlayClick && (
        <button
          type="button"
          aria-hidden="true"
          tabIndex={-1}
          onClick={onClose}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            padding: 0,
            border: "none",
            background: "transparent",
            cursor: "default",
          }}
        />
      )}
      <div
        ref={containerRef}
        className="ui-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={describedById || undefined}
        tabIndex={-1}
        style={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          maxHeight: "90vh",
          overflow: "hidden",
          background: "var(--card)",
          border: `1px solid ${C.border}`,
          borderRadius: 12,
          boxShadow: "0 20px 50px rgba(0,0,0,0.5)",
          display: "flex",
          flexDirection: "column",
          ...sizeStyles[size],
        }}
      >
        {(title || showCloseButton) && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "16px 20px",
              borderBottom: `1px solid ${C.border}`,
              flexShrink: 0,
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              {title && (
                <h2
                  id={titleId}
                  style={{
                    margin: 0,
                    fontSize: 16,
                    fontWeight: 700,
                    color: C.white,
                  }}
                >
                  {title}
                </h2>
              )}
              {description && (
                <p
                  id={descriptionId}
                  style={{
                    margin: "4px 0 0",
                    fontSize: 13,
                    color: C.muted,
                  }}
                >
                  {description}
                </p>
              )}
            </div>
            {showCloseButton && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                title="Close modal"
                style={{
                  padding: 8,
                  background: "transparent",
                  border: "none",
                  color: C.muted,
                  cursor: "pointer",
                  borderRadius: 6,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  transition: "all .15s",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.color = C.white)}
                onMouseLeave={(e) => (e.currentTarget.style.color = C.muted)}
              >
                <Icon as={CONCEPT_ICONS.close} size="md" />
              </button>
            )}
          </div>
        )}

        <div
          style={{
            flex: 1,
            overflow: "auto",
            padding: title ? "20px" : "24px",
          }}
        >
          {children}
        </div>

        {footer && (
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 10,
              padding: "16px 20px",
              borderTop: `1px solid ${C.border}`,
              flexShrink: 0,
              flexWrap: "wrap",
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Confirmation dialog modal.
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
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            {cancelText}
          </Button>
          <Button variant={variant} onClick={onConfirm} disabled={loading} loading={loading}>
            {confirmText}
          </Button>
        </>
      }
    >
      <p id={messageId} style={{ margin: 0, color: C.muted, lineHeight: 1.6 }}>
        {message}
      </p>
    </Modal>
  );
}

export default Modal;

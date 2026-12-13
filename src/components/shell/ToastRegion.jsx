import React, { useEffect, useRef } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";

/**
 * The one toast slot. The live region is always mounted so screen readers announce each new message.
 * Toasts are for successes; an error toast is a temporary shim until every view shows its errors inline
 * (DESIGN_PLAN A8). Keyboard focus on a toast (its Dismiss or action button) pauses its dismiss timer. The toast
 * body takes no pointer events (see .app-toast in components.js), so it never blocks the control under it; for the
 * same reason pointer hover does not pause the timer.
 * @param {Object} props
 * @param {{ id: string|number, message: string, type?: "success"|"error", action?: { label: string, onAction: () => void } } | null} props.toast
 * @param {() => void} props.onDismiss
 * @param {(on: boolean) => void} [props.onHold] called when focus enters or leaves the toast; the owner keeps the
 *   dismiss timer stopped while focus is on it
 */
export function ToastRegion({ toast, onDismiss, onHold }) {
  const isError = toast?.type === "error";
  const toastRef = useRef(null);
  const holdRef = useRef(onHold);
  useEffect(() => {
    holdRef.current = onHold;
  });
  const toastId = toast?.id;

  // Focus holds the dismiss timer. A plain listener on the toast element: it is a status message, not a control,
  // so it carries no interactive role of its own.
  useEffect(() => {
    const node = toastRef.current;
    if (!node) return undefined;
    const hold = (on) => () => holdRef.current?.(on);
    const handlers = [
      ["focusin", hold(true)],
      ["focusout", hold(false)],
    ];
    handlers.forEach(([type, fn]) => node.addEventListener(type, fn));
    return () => handlers.forEach(([type, fn]) => node.removeEventListener(type, fn));
  }, [toastId]);

  return (
    <div className="app-toast-region" role="status" aria-live="polite" aria-atomic="false">
      {toast && (
        <div key={toast.id} ref={toastRef} className={`app-toast ${isError ? "app-toast-error" : "app-toast-success"}`}>
          {isError ? (
            <AlertTriangle size={16} className="app-toast-icon" aria-hidden="true" />
          ) : (
            <CheckCircle2 size={16} className="app-toast-icon" aria-hidden="true" />
          )}
          <span className="app-toast-text">{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              className="app-toast-action"
              onClick={() => {
                toast.action.onAction?.();
                onDismiss();
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button type="button" className="app-toast-close" aria-label="Dismiss notification" onClick={onDismiss}>
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

export default ToastRegion;

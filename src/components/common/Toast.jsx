import React, { useState, useEffect, useRef, useCallback, useMemo, createContext, useContext } from "react";
import { CheckCircle2, AlertTriangle, Info, AlertCircle, X } from "lucide-react";
import { C } from "../../config/tokens.js";

// Toast Context for global access
const ToastContext = createContext(null);

/**
 * Toast provider - wrap your app with this to use toast globally.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((message, options = {}) => {
    const id = Date.now() + Math.random();
    const type = options.type || "success";
    const duration = options.duration ?? (type === "error" ? 5000 : 3200);

    setToasts((prev) => [...prev, { id, message, type, duration }]);

    return id;
  }, []);

  const success = useCallback((message, options) => toast(message, { ...options, type: "success" }), [toast]);
  const error = useCallback((message, options) => toast(message, { ...options, type: "error" }), [toast]);
  const info = useCallback((message, options) => toast(message, { ...options, type: "info" }), [toast]);
  const warning = useCallback((message, options) => toast(message, { ...options, type: "warning" }), [toast]);

  // Keep the context value stable so consumers do not re-render on every toast.
  const value = useMemo(
    () => ({ toast, dismiss, success, error, info, warning }),
    [toast, dismiss, success, error, info, warning]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

/**
 * Hook to access toast functions from anywhere in the app.
 */
export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}

/**
 * Individual toast component.
 */
function ToastItem({ toast, onDismiss }) {
  const [visible, setVisible] = useState(true);
  const timerRef = useRef(null);
  const dismissRef = useRef(onDismiss);

  // Keep the dismiss callback out of the timer effect's dependencies. When it
  // was listed there, every re-render of the provider reset the countdown on
  // every visible toast, so an older toast outlived its own duration.
  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  const { id, duration } = toast;

  useEffect(() => {
    if (duration > 0) {
      timerRef.current = setTimeout(() => {
        setVisible(false);
        setTimeout(() => dismissRef.current(id), 200);
      }, duration);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [id, duration]);

  const icons = {
    success: <CheckCircle2 size={16} />,
    error: <AlertTriangle size={16} />,
    info: <Info size={16} />,
    warning: <AlertCircle size={16} />,
  };

  const colors = {
    success: { bg: "var(--tint-green)", border: C.green, icon: C.green, text: C.green },
    error: { bg: "var(--tint-red)", border: C.red, icon: C.red, text: "#FFFFFF" },
    info: { bg: "var(--tint-blue)", border: C.blue, icon: C.blue, text: C.blue },
    warning: {
      bg: "var(--tint-amber)",
      border: "var(--orange)",
      icon: "var(--orange)",
      text: "var(--yellow)",
    },
  };

  const style = colors[toast.type] || colors.success;

  if (!visible) return null;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 10,
        padding: "12px 16px",
        background: style.bg,
        border: `1px solid ${style.border}`,
        borderRadius: 8,
        color: style.text,
        boxShadow: "0 10px 30px rgba(0,0,0,0.3)",
        animation: "slideIn 0.3s ease, fadeOut 0.3s ease 2.7s forwards",
        minWidth: 280,
        maxWidth: 420,
      }}
    >
      <span style={{ flexShrink: 0, marginTop: 1 }}>{icons[toast.type]}</span>
      <span style={{ flex: 1, fontSize: 13, fontWeight: 500, lineHeight: 1.5 }}>{toast.message}</span>
      <button
        type="button"
        onClick={() => {
          setVisible(false);
          setTimeout(() => onDismiss(toast.id), 200);
        }}
        aria-label="Dismiss notification"
        style={{
          padding: 2,
          background: "transparent",
          border: "none",
          color: style.icon,
          cursor: "pointer",
          opacity: 0.7,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <X size={14} />
      </button>
    </div>
  );
}

/**
 * Toast container - renders all active toasts.
 *
 * This container is the single live region. The toasts inside it carry no live
 * region semantics of their own, because nested live regions make screen readers
 * announce the same message twice. `aria-relevant="additions"` means only a newly
 * added toast is announced, not the whole stack every time one changes.
 */
function ToastContainer({ toasts, onDismiss }) {
  return (
    <div
      style={{
        position: "fixed",
        bottom: 24,
        right: 24,
        zIndex: 99999,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        pointerEvents: "none",
      }}
      role="status"
      aria-live="polite"
      aria-atomic="false"
      aria-relevant="additions"
    >
      {toasts.map((toast) => (
        <div key={toast.id} style={{ pointerEvents: "auto" }}>
          <ToastItem toast={toast} onDismiss={onDismiss} />
        </div>
      ))}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @keyframes slideIn {
              from { opacity: 0; transform: translateX(100%); }
              to { opacity: 1; transform: translateX(0); }
            }
            @keyframes fadeOut {
              from { opacity: 1; transform: translateX(0); }
              to { opacity: 0; transform: translateX(100%); }
            }
          `,
        }}
      />
    </div>
  );
}

export default ToastProvider;

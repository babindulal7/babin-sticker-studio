import React, { useState, useEffect, useRef, useCallback, useMemo, createContext, useContext } from "react";
import { C } from "../../config/tokens.js";
import { Icon, CONCEPT_ICONS } from "./Icon.jsx";

// Toast Context for global access
const ToastContext = createContext(null);

// Text that only screen readers hear: names the toast type, since colour and icon alone do not say it.
const VISUALLY_HIDDEN = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  border: 0,
};

const TYPE_LABELS = { success: "Success:", error: "Error:", info: "Info:", warning: "Warning:" };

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
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const timerRef = useRef(null);
  const dismissRef = useRef(onDismiss);

  // Keep the dismiss callback out of the timer effect's dependencies. When it
  // was listed there, every re-render of the provider reset the countdown on
  // every visible toast, so an older toast outlived its own duration.
  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  const { id, duration } = toast;

  // The countdown stops while the pointer is over the toast or focus is inside it, so a
  // reader or keyboard user is not cut off mid-task. It restarts from the full duration
  // once both have left.
  const paused = hovered || focused;

  useEffect(() => {
    if (duration > 0 && !paused) {
      timerRef.current = setTimeout(() => {
        setVisible(false);
        setTimeout(() => dismissRef.current(id), 200);
      }, duration);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [id, duration, paused]);

  const colors = {
    success: { bg: "var(--tint-green)", border: C.green, icon: C.green, text: C.green },
    // Solid red pair, as .app-toast-error in src/config/theme.js. White text on the light red tint was nearly unreadable.
    error: { bg: "var(--red)", border: "var(--red-dim)", icon: "#FFFFFF", text: "#FFFFFF" },
    info: { bg: "var(--tint-blue)", border: C.blue, icon: C.blue, text: C.blue },
    warning: {
      bg: "var(--tint-amber)",
      border: "var(--orange)",
      icon: "var(--orange)",
      text: "var(--yellow)",
    },
  };

  const kind = colors[toast.type] ? toast.type : "success";
  const style = colors[kind];

  return (
    <div
      role="group"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
      style={{
        position: "relative",
        display: "flex",
        alignItems: "flex-start",
        gap: 10,
        padding: "12px 16px",
        background: style.bg,
        border: `1px solid ${style.border}`,
        borderRadius: 8,
        color: style.text,
        boxShadow: "0 10px 30px rgba(0,0,0,0.3)",
        animation: "slideIn 0.3s ease",
        opacity: visible ? 1 : 0,
        transition: "opacity 0.2s ease",
        minWidth: 280,
        maxWidth: 420,
      }}
    >
      <span aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }}>
        <Icon as={CONCEPT_ICONS[kind]} size="sm" />
      </span>
      <span style={VISUALLY_HIDDEN}>{TYPE_LABELS[kind]}</span>
      <span style={{ flex: 1, fontSize: 13, fontWeight: 500, lineHeight: 1.5 }}>{toast.message}</span>
      <button
        type="button"
        onClick={() => {
          setVisible(false);
          setTimeout(() => onDismiss(toast.id), 200);
        }}
        aria-label="Dismiss notification"
        title="Dismiss notification"
        style={{
          width: 32,
          height: 32,
          marginTop: -8,
          marginRight: -8,
          padding: 0,
          background: "transparent",
          border: "none",
          color: style.icon,
          cursor: "pointer",
          opacity: 1,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon as={CONCEPT_ICONS.close} size="sm" />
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
          `,
        }}
      />
    </div>
  );
}

export default ToastProvider;

import React, { useState, useEffect, useRef, createContext, useContext } from 'react';
import { CheckCircle2, AlertTriangle, Info, AlertCircle, X } from 'lucide-react';
import { C } from '../../config/tokens.js';

// Toast Context for global access
const ToastContext = createContext(null);

/**
 * Toast provider - wrap your app with this to use toast globally.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const toast = (message, options = {}) => {
    const id = Date.now() + Math.random();
    const type = options.type || 'success';
    const duration = options.duration ?? (type === 'error' ? 5000 : 3200);

    setToasts(prev => [...prev, { id, message, type, duration }]);

    return id;
  };

  const dismiss = id => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const success = (message, options) => toast(message, { ...options, type: 'success' });
  const error = (message, options) => toast(message, { ...options, type: 'error' });
  const info = (message, options) => toast(message, { ...options, type: 'info' });
  const warning = (message, options) => toast(message, { ...options, type: 'warning' });

  return (
    <ToastContext.Provider value={{ toast, dismiss, success, error, info, warning }}>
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
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

/**
 * Individual toast component.
 */
function ToastItem({ toast, onDismiss }) {
  const [visible, setVisible] = useState(true);
  const timerRef = useRef(null);

  useEffect(() => {
    if (toast.duration > 0) {
      timerRef.current = setTimeout(() => {
        setVisible(false);
        setTimeout(() => onDismiss(toast.id), 200);
      }, toast.duration);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [toast, onDismiss]);

  const icons = {
    success: <CheckCircle2 size={16} />,
    error: <AlertTriangle size={16} />,
    info: <Info size={16} />,
    warning: <AlertCircle size={16} />,
  };

  const colors = {
    success: { bg: 'var(--tint-green)', border: C.green, icon: C.green, text: C.green },
    error: { bg: 'var(--tint-red)', border: C.red, icon: C.red, text: '#FFFFFF' },
    info: { bg: 'var(--tint-blue)', border: C.blue, icon: C.blue, text: C.blue },
    warning: {
      bg: 'var(--tint-amber)',
      border: 'var(--orange)',
      icon: 'var(--orange)',
      text: 'var(--yellow)',
    },
  };

  const style = colors[toast.type] || colors.success;

  if (!visible) return null;

  return (
    <div
      role="alert"
      aria-live="polite"
      aria-atomic="true"
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 10,
        padding: '12px 16px',
        background: style.bg,
        border: `1px solid ${style.border}`,
        borderRadius: 8,
        color: style.text,
        boxShadow: '0 10px 30px rgba(0,0,0,0.3)',
        animation: 'slideIn 0.3s ease, fadeOut 0.3s ease 2.7s forwards',
        minWidth: 280,
        maxWidth: 420,
      }}
    >
      <span style={{ flexShrink: 0, marginTop: 1 }}>{icons[toast.type]}</span>
      <span style={{ flex: 1, fontSize: 13, fontWeight: 500, lineHeight: 1.5 }}>
        {toast.message}
      </span>
      <button
        onClick={() => {
          setVisible(false);
          setTimeout(() => onDismiss(toast.id), 200);
        }}
        aria-label="Dismiss"
        style={{
          padding: 2,
          background: 'transparent',
          border: 'none',
          color: style.icon,
          cursor: 'pointer',
          opacity: 0.7,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <X size={14} />
      </button>
    </div>
  );
}

/**
 * Toast container - renders all active toasts.
 */
function ToastContainer({ toasts, onDismiss }) {
  return (
    <div
      style={{
        position: 'fixed',
        bottom: 24,
        right: 24,
        zIndex: 99999,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        pointerEvents: 'none',
      }}
      aria-live="polite"
      aria-atomic="true"
    >
      {toasts.map(toast => (
        <div key={toast.id} style={{ pointerEvents: 'auto' }}>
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

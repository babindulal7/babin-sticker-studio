import React from "react";
import { Icon, CONCEPT_ICONS } from "./Icon.jsx";
import { C } from "../../config/tokens.js";

export class ErrorBoundary extends React.Component {
  state = { hasError: false, error: null, errorInfo: null };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    console.error("ErrorBoundary caught:", error, errorInfo);
  }

  reset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render() {
    if (this.state.hasError) {
      const { resetKeys = [] } = this.props;
      return (
        <div
          role="alert"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 16,
            padding: 32,
            background: C.bg,
            color: C.white,
            minHeight: "200px",
            textAlign: "center",
          }}
        >
          <Icon as={CONCEPT_ICONS.error} size="xl" style={{ color: C.red }} />
          <div>
            <h2 style={{ fontSize: 18, marginBottom: 8 }}>Something went wrong</h2>
            <p style={{ fontSize: 13, color: C.muted, marginBottom: 16, maxWidth: 400 }}>
              This section encountered an error and couldn't render. Your data is safe.
            </p>
            <details style={{ textAlign: "left", maxWidth: 500, margin: "0 auto 16px" }}>
              <summary style={{ cursor: "pointer", color: C.muted, fontSize: 12 }}>Technical details</summary>
              <pre
                style={{
                  marginTop: 8,
                  padding: 12,
                  background: "var(--control)",
                  borderRadius: 6,
                  fontSize: 11,
                  overflow: "auto",
                  color: C.red,
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                }}
              >
                {this.state.error?.message || String(this.state.error)}
                {this.state.errorInfo?.componentStack && `\n\n${this.state.errorInfo.componentStack}`}
              </pre>
            </details>
            <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={this.reset}
                style={{
                  padding: "10px 20px",
                  background: C.red,
                  border: "none",
                  borderRadius: 6,
                  color: "#FFFFFF",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Try again
              </button>
              {resetKeys.length > 0 && (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  style={{
                    padding: "10px 20px",
                    background: "var(--control)",
                    border: `1px solid ${C.border}`,
                    borderRadius: 6,
                    color: C.white,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Reload page
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export function withErrorBoundary(Component, resetKeys = []) {
  return function Wrapped(props) {
    return (
      <ErrorBoundary resetKeys={resetKeys}>
        <Component {...props} />
      </ErrorBoundary>
    );
  };
}

import React from "react";

/**
 * Placeholder rows while data loads. The rows are hidden from assistive technology; the wrapper announces
 * "Loading" once. The pulse stops under prefers-reduced-motion.
 * @param {Object} props
 * @param {number} [props.height=56] px per row
 * @param {number} [props.count=1]
 * @param {number} [props.gap=12] px between rows
 */
export function Skeleton({ height = 56, count = 1, gap = 12, className }) {
  const rows = Math.max(1, Math.floor(count));
  return (
    <div
      className={["ui-skeleton-stack", className].filter(Boolean).join(" ")}
      role="status"
      aria-busy="true"
      style={{ gap }}
    >
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="ui-skeleton" aria-hidden="true" style={{ height }} />
      ))}
    </div>
  );
}

export default Skeleton;

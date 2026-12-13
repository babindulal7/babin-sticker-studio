import React, { useEffect, useState } from "react";
import { C } from "../../config/tokens.js";

/**
 * A table cell value that can be edited where it sits. It reads as plain text until hovered or focused.
 * Enter or leaving the field saves; Escape puts the saved value back. onCommit returns false (or throws)
 * to refuse a value, which is then put back too.
 */
export function InlineField({ value, onCommit, ariaLabel, list, type = "text", width, style }) {
  const saved = String(value ?? "");
  const [draft, setDraft] = useState(saved);
  // A change made elsewhere (the full editor, an import) replaces the draft.
  useEffect(() => setDraft(saved), [saved]);

  const commit = () => {
    if (draft.trim() === saved.trim()) {
      setDraft(saved);
      return;
    }
    let ok;
    try {
      ok = onCommit(draft) !== false;
    } catch {
      ok = false;
    }
    if (!ok) setDraft(saved);
  };

  return (
    <input
      className="library-inline-field"
      aria-label={ariaLabel}
      // A value too long for its cell ends in an ellipsis; hovering shows all of it.
      title={type === "text" ? saved : undefined}
      list={list}
      type={type}
      min={type === "number" ? 1 : undefined}
      max={type === "number" ? 500 : undefined}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        else if (e.key === "Escape") {
          setDraft(saved);
          // Blur after the reset lands, so the revert is not saved.
          requestAnimationFrame(() => e.target.blur());
        }
      }}
      style={{
        width: width ?? "100%",
        boxSizing: "border-box",
        padding: "4px 6px",
        margin: "-4px -6px",
        border: "1px solid transparent",
        borderRadius: 4,
        background: "transparent",
        color: C.white,
        font: "inherit",
        textOverflow: "ellipsis",
        ...style,
      }}
    />
  );
}

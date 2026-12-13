import React, { useRef, useState, useCallback } from "react";
import { Button } from "../common/Button.jsx";

export function SkuField({ value, name, onCommit }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const cancelled = useRef(false);
  const focusInput = useCallback((node) => {
    if (node) {
      node.focus();
      node.select();
    }
  }, []);

  const finish = () => {
    if (!cancelled.current && draft.trim() !== String(value ?? "").trim()) onCommit(draft);
    setEditing(false);
  };

  return editing ? (
    <input
      ref={focusInput}
      className="library-inline-field"
      aria-label={`SKU of ${name}`}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={finish}
      onKeyDown={(event) => {
        if (event.key === "Escape" || event.key === "Enter") {
          event.preventDefault();
          cancelled.current = event.key === "Escape";
          event.currentTarget.blur();
        }
      }}
    />
  ) : (
    <Button
      className="lib-sku-edit"
      variant="ghost"
      size="sm"
      ariaLabel={`Edit SKU of ${name}`}
      onClick={() => {
        cancelled.current = false;
        setDraft(String(value ?? ""));
        setEditing(true);
      }}
    >
      {value}
    </Button>
  );
}

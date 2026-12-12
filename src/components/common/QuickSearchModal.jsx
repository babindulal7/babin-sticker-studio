import React, { useState, useEffect, useMemo, useRef } from "react";
import { C, suggestTemplate, TEMPLATES } from "../../config/tokens.js";
import { CategoryTypeBadge } from "./Icons.jsx";
import { Icon, CONCEPT_ICONS } from "./Icon.jsx";
import { StickerRender } from "../sticker/StickerRender.jsx";
import { useFocusTrap } from "./Modal.jsx";

export function QuickSearchModal({
  isOpen,
  onClose,
  items = [],
  onAddToQueue,
  onOpenInDesigner,
  settings,
  isPhone = false,
}) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const inputRef = useRef(null);
  const resultsRef = useRef(null);
  const containerRef = useFocusTrap(isOpen);

  // The matched list is needed by the keyboard handler below, so it has to be
  // computed before the effect that lists it as a dependency.
  const trimmed = query.trim().toLowerCase();
  const matchedItems = useMemo(
    () =>
      trimmed
        ? items
            .filter(
              (i) =>
                (i.sku && i.sku.toLowerCase().includes(trimmed)) ||
                (i.name && i.name.toLowerCase().includes(trimmed)) ||
                (i.category && i.category.toLowerCase().includes(trimmed))
            )
            .slice(0, 8)
        : items.slice(0, 5),
    [items, trimmed]
  );
  const exactSkuMatch = useMemo(
    () => (trimmed ? items.find((i) => i.sku && i.sku.toLowerCase() === trimmed) : null),
    [items, trimmed]
  );

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setSelectedIndex(-1);
    } else {
      setQuery("");
      setSelectedIndex(-1);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        onClose();
        return;
      }

      // A focused button or option row handles its own Enter. Handling it here too would
      // stop the click or add the same item twice.
      if (e.key === "Enter" && e.target?.closest?.('button, [role="option"]')) return;

      if (!matchedItems.length) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev < matchedItems.length - 1 ? prev + 1 : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : matchedItems.length - 1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (selectedIndex >= 0 && matchedItems[selectedIndex]) {
          const target = matchedItems[selectedIndex];
          onAddToQueue(target, suggestTemplate(target.category, target.name), 1);
          onClose();
        } else if (exactSkuMatch) {
          onAddToQueue(exactSkuMatch, suggestTemplate(exactSkuMatch.category, exactSkuMatch.name), 1);
          onClose();
        } else {
          // Nothing is highlighted yet: highlight the first result so the next Enter adds it.
          setSelectedIndex(0);
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, matchedItems, exactSkuMatch, onClose, onAddToQueue, selectedIndex]);

  if (!isOpen) return null;

  const activeOptionId =
    selectedIndex >= 0 && matchedItems[selectedIndex] ? `quick-search-option-${selectedIndex}` : undefined;

  // With no inventory, or no typed query, a spelling hint would blame the user for an empty list.
  const emptyMessage =
    items.length === 0 || !trimmed
      ? "No items in inventory yet. Import a list to start."
      : `No inventory matching "${query}". Check spelling or import the item.`;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(20,27,35,0.48)",
        backdropFilter: "blur(5px)",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        zIndex: 9999,
        padding: "min(8vh,48px) 12px 12px",
      }}
    >
      <button
        type="button"
        aria-label="Close quick search"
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
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-search-heading"
        tabIndex={-1}
        style={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          maxWidth: 640,
          maxHeight: "86dvh",
          backgroundColor: "var(--surface)",
          border: `1px solid ${C.border}`,
          borderRadius: 12,
          boxShadow: "0 25px 50px rgba(0,0,0,0.25)",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Search Input Bar */}
        <div
          style={{
            padding: "16px 20px",
            borderBottom: `1px solid ${C.border}`,
            display: "flex",
            alignItems: "center",
            gap: 12,
            background: "var(--surface)",
          }}
        >
          <Icon as={CONCEPT_ICONS.search} size="md" color={C.muted} aria-hidden="true" />
          <h2 id="quick-search-heading" className="sr-only">
            Quick search
          </h2>
          <label htmlFor="quick-search-input" className="sr-only">
            Scan barcode or type SKU/Name
          </label>
          <input
            id="quick-search-input"
            ref={inputRef}
            value={query}
            role="combobox"
            aria-expanded="true"
            aria-controls="quick-search-results"
            aria-autocomplete="list"
            aria-activedescendant={activeOptionId}
            aria-describedby={isPhone ? undefined : "search-hint"}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(-1);
            }}
            placeholder={
              isPhone ? "Scan or type SKU / Name..." : "Scan barcode or type SKU / Name (e.g. CAM-01, FX3)..."
            }
            style={{
              flex: 1,
              minWidth: 0,
              background: "transparent",
              border: "none",
              outline: "none",
              color: C.white,
              fontSize: 16,
              fontWeight: 500,
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
            }}
          />
          {!isPhone && (
            <span
              id="search-hint"
              style={{
                fontSize: 11,
                padding: "2px 6px",
                background: "var(--control2)",
                borderRadius: 4,
                color: C.muted,
                flexShrink: 0,
              }}
            >
              ESC to close, ↑↓ to navigate, Enter to add
            </span>
          )}
        </div>

        {/* Live region for search results count */}
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {matchedItems.length === 0
            ? `No inventory matching "${query}".`
            : `${matchedItems.length} item${matchedItems.length === 1 ? "" : "s"} found.`}
        </div>

        {/* Results List */}
        <div
          ref={resultsRef}
          id="quick-search-results"
          role="listbox"
          aria-label="Search results"
          style={{ maxHeight: 420, overflowY: "auto", padding: 8 }}
        >
          {matchedItems.length === 0 ? (
            <div
              role="option"
              aria-selected="false"
              aria-disabled="true"
              style={{ padding: "30px 20px", textAlign: "center", color: C.muted, fontSize: 13 }}
            >
              {emptyMessage}
            </div>
          ) : (
            matchedItems.map((item, index) => {
              const suggested = suggestTemplate(item.category, item.name);
              const tpl = TEMPLATES[suggested];
              const isExact = exactSkuMatch?.sku === item.sku;
              const isSelected = index === selectedIndex;

              return (
                // The row is a plain container so the Design and Add buttons stay separate
                // controls; only the item itself is the listbox option.
                <div
                  key={item.id || item.sku}
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    marginBottom: 4,
                    background: isSelected ? "rgba(28,98,196,0.2)" : isExact ? "var(--tint-red)" : "var(--surface)",
                    border: `1px solid ${isSelected ? C.blue : isExact ? C.red : C.border}`,
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    transition: "all .15s",
                  }}
                >
                  <div
                    id={`quick-search-option-${index}`}
                    role="option"
                    aria-selected={isSelected}
                    aria-label={`${item.sku} - ${item.name} - ${item.category}`}
                    tabIndex={-1}
                    onClick={() => {
                      onAddToQueue(item, suggested, 1);
                      onClose();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onAddToQueue(item, suggested, 1);
                        onClose();
                      }
                    }}
                    onMouseEnter={() => setSelectedIndex(index)}
                    style={{
                      flex: "1 1 200px",
                      minWidth: 0,
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                      {/* Mini Sticker Preview */}
                      <div
                        style={{
                          flexShrink: 0,
                          transform: "scale(0.55)",
                          transformOrigin: "left center",
                          width: (tpl?.w || 70) * 3.78 * 0.55,
                          height: (tpl?.h || 30) * 3.78 * 0.55,
                        }}
                      >
                        <StickerRender
                          templateId={suggested}
                          item={item}
                          scale={3.78 * 0.55}
                          theme={settings?.defaultTheme || "light"}
                          codeType={settings?.defaultCodeType || "qr"}
                          logoPlacement={settings?.logoPlacement || "left"}
                          fontScale={settings?.fontScale || "standard"}
                          showCutMarks={false}
                          outline
                          settings={settings}
                        />
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: 13,
                            color: C.white,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {item.name}
                        </div>
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            alignItems: "center",
                            gap: 6,
                            fontSize: 11,
                            color: C.muted,
                            minWidth: 0,
                          }}
                        >
                          <CategoryTypeBadge category={item.category} name={item.name} compact />
                          <span style={{ overflowWrap: "anywhere" }}>{item.sku}</span>
                          {isExact && <span style={{ color: C.red, fontWeight: 700 }}>Exact match</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      flexShrink: 0,
                      width: isPhone ? "100%" : undefined,
                      justifyContent: isPhone ? "flex-end" : undefined,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onOpenInDesigner(item, suggested);
                        onClose();
                      }}
                      aria-label={`Open ${item.name} in Designer`}
                      title={`Open ${item.name} in Designer`}
                      style={{
                        padding: "6px 10px",
                        background: "var(--control2)",
                        border: `1px solid ${C.border}`,
                        borderRadius: 6,
                        color: C.white,
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <Icon as={CONCEPT_ICONS.design} size="xs" aria-hidden="true" />
                      <span>Design</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onAddToQueue(item, suggested, 1);
                        onClose();
                      }}
                      aria-label={`Add ${item.name} to print queue`}
                      title={`Add ${item.name} to print queue`}
                      style={{
                        padding: "6px 10px",
                        background: C.red,
                        border: "none",
                        borderRadius: 6,
                        color: "#FFFFFF",
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <Icon as={CONCEPT_ICONS.queue} size="xs" aria-hidden="true" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export default QuickSearchModal;

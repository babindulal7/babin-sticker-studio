import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Palette, Plus, Search } from "lucide-react";
import { TEMPLATES } from "../../config/tokens.js";
import { designPreview, firstLibrarySize } from "../../utils/libraryLooks.js";
import { CategoryTypeBadge } from "./Icons.jsx";
import { StickerRender } from "../sticker/StickerRender.jsx";
import { Button } from "./Button.jsx";
import { EmptyState } from "./EmptyState.jsx";
import { Modal } from "./Modal.jsx";
import { StatusChip } from "./StatusChip.jsx";

// Preview scale: the sticker is drawn at this scale once. The size of its box is the same scale applied to the template.
const PREVIEW_SCALE = 3.78 * 0.55;

/**
 * Quick Search and barcode scan: type or scan a SKU or name, then Enter adds the highlighted (or exact) match
 * to the print queue. Built on the shared Modal, so it traps focus, closes on Escape and returns focus.
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {() => void} props.onClose
 * @param {Array<Object>} [props.items]
 * @param {(item: Object, templateId: string, count: number) => any} props.onAddToQueue
 * @param {(item: Object, templateId: string) => void} props.onOpenInDesigner
 * @param {() => void} [props.onOpenImport] when given, the no-match state offers "Import items"
 * @param {boolean} [props.isPhone] shorter placeholder, no keyboard hint (the phone has no hardware keys)
 * @param {Object} [props.settings]
 * @param {(item: Object) => Object | null} [props.designFor] the design an item prints in (libraryDesign), if any
 */
export function QuickSearchModal({
  isOpen,
  onClose,
  items = [],
  onAddToQueue,
  onOpenInDesigner,
  onOpenImport,
  isPhone = false,
  settings,
  designFor = null,
}) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const inputRef = useRef(null);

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
      setSelectedIndex(-1);
    } else {
      setQuery("");
      setSelectedIndex(-1);
    }
  }, [isOpen]);

  // Keep the highlighted row on screen while the arrow keys move through a long list.
  useEffect(() => {
    if (selectedIndex < 0) return;
    const row = document.getElementById(`quick-search-option-${selectedIndex}`);
    row?.scrollIntoView?.({ block: "nearest" });
  }, [selectedIndex]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        onClose();
        return;
      }

      // A focused button or option row handles its own Enter. Handling it here too would stop the click or add the
      // same item twice.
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
          onAddToQueue(target, firstLibrarySize(target, designFor?.(target)), 1);
          onClose();
        } else if (exactSkuMatch) {
          onAddToQueue(exactSkuMatch, firstLibrarySize(exactSkuMatch, designFor?.(exactSkuMatch)), 1);
          onClose();
        } else {
          // Nothing is highlighted yet: highlight the first result so the next Enter adds it.
          setSelectedIndex(0);
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, matchedItems, exactSkuMatch, onClose, onAddToQueue, selectedIndex, designFor]);

  if (!isOpen) return null;

  const hasMatches = matchedItems.length > 0;
  const activeOptionId =
    selectedIndex >= 0 && matchedItems[selectedIndex] ? `quick-search-option-${selectedIndex}` : undefined;
  // With no inventory, or no typed query, a spelling hint would blame the user for an empty list.
  const emptyInventory = items.length === 0 || !trimmed;
  const emptyTitle = emptyInventory ? "No inventory yet." : `No inventory matching "${query.trim()}".`;
  const emptyBody = emptyInventory ? "Import a list to start." : "Check the spelling, or import the item.";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Quick search"
      size="lg"
      showCloseButton={false}
      initialFocus={inputRef}
    >
      <div className="lib-qs">
        <div className="lib-qs-bar">
          <Search size={18} aria-hidden="true" focusable="false" />
          <label htmlFor="quick-search-input" className="sr-only">
            Scan barcode or type SKU/Name
          </label>
          <input
            id="quick-search-input"
            ref={inputRef}
            type="text"
            className="lib-qs-input"
            value={query}
            role="combobox"
            aria-expanded={hasMatches}
            aria-controls="quick-search-results"
            aria-autocomplete="list"
            aria-activedescendant={activeOptionId}
            aria-describedby={isPhone ? undefined : "search-hint"}
            placeholder={
              isPhone ? "Scan or type SKU / Name..." : "Scan barcode or type SKU / Name (e.g. CAM-01, FX3)..."
            }
            autoComplete="off"
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(-1);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
            }}
          />
        </div>
        {!isPhone && (
          <p id="search-hint" className="lib-qs-hint">
            Enter adds to the queue. Esc closes. Arrow keys move through the results.
          </p>
        )}

        {/* Announces the result count for screen readers; the visible text below says the same. */}
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {hasMatches ? `${matchedItems.length} item${matchedItems.length === 1 ? "" : "s"} found.` : emptyTitle}
        </div>

        <div id="quick-search-results" role="listbox" aria-label="Search results" className="lib-qs-results">
          {matchedItems.map((item, index) => {
            const design = designFor?.(item);
            const templateId = firstLibrarySize(item, design);
            const tpl = TEMPLATES[templateId];
            const isExact = Boolean(exactSkuMatch) && exactSkuMatch.sku === item.sku;
            const isSelected = index === selectedIndex;

            return (
              <div key={item.id || item.sku} className="lib-qs-row" role="presentation">
                <div
                  id={`quick-search-option-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  aria-label={`${item.sku} - ${item.name} - ${item.category}`}
                  tabIndex={-1}
                  className="lib-qs-option"
                  onClick={() => {
                    onAddToQueue(item, templateId, 1);
                    onClose();
                  }}
                  onKeyDown={(e) => {
                    // Keys pressed on the row's own buttons bubble up here; leave those to the button.
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onAddToQueue(item, templateId, 1);
                      onClose();
                    }
                  }}
                  onMouseEnter={() => setSelectedIndex(index)}
                >
                  <div className="lib-qs-main">
                    {/* One scale: the sticker is drawn at PREVIEW_SCALE, and its box is sized by the same factor. */}
                    <div
                      className="lib-qs-preview"
                      style={{
                        width: (tpl?.w || 70) * PREVIEW_SCALE,
                        height: (tpl?.h || 30) * PREVIEW_SCALE,
                      }}
                    >
                      <StickerRender
                        templateId={templateId}
                        item={item}
                        scale={PREVIEW_SCALE}
                        theme={settings?.defaultTheme || "light"}
                        codeType={settings?.defaultCodeType || "qr"}
                        logoPlacement={settings?.logoPlacement || "left"}
                        fontScale={settings?.fontScale || "standard"}
                        showCutMarks={false}
                        outline
                        settings={settings}
                        {...designPreview(item, templateId, design)}
                      />
                    </div>
                    <div className="lib-qs-text">
                      <div className="lib-qs-name" title={item.name}>
                        {item.name}
                      </div>
                      <div className="lib-qs-meta">
                        <CategoryTypeBadge category={item.category} name={item.name} compact neutral />
                        <span className="lib-sku">{item.sku}</span>
                        {isExact && <StatusChip tone="blue">Exact match</StatusChip>}
                      </div>
                    </div>
                  </div>
                  <Check size={18} aria-hidden="true" focusable="false" className="lib-qs-check" />
                </div>
                <div className="lib-qs-actions" role="group" aria-label={`Actions for ${item.name}`}>
                  <Button
                    variant="ghost"
                    size="sm"
                    ariaLabel={`Open ${item.name} in Designer`}
                    title={`Open ${item.name} in Designer`}
                    leftIcon={<Palette size={16} />}
                    onClick={() => {
                      onOpenInDesigner(item, templateId);
                      onClose();
                    }}
                  >
                    Design
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    ariaLabel={`Add ${item.name} to print queue`}
                    title={`Add ${item.name} to print queue`}
                    leftIcon={<Plus size={16} />}
                    onClick={() => {
                      onAddToQueue(item, templateId, 1);
                      onClose();
                    }}
                  >
                    Add
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        {!hasMatches && (
          <EmptyState
            icon={Search}
            title={emptyTitle}
            actions={
              onOpenImport ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    onOpenImport();
                    onClose();
                  }}
                >
                  Import items
                </Button>
              ) : null
            }
          >
            {emptyBody}
          </EmptyState>
        )}
      </div>
    </Modal>
  );
}

export default QuickSearchModal;

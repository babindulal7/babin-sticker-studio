import React, { isValidElement, useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

// An icon may be a rendered element or a lucide component.
function renderIcon(icon, size) {
  if (!icon) return null;
  if (isValidElement(icon)) return icon;
  const Glyph = icon;
  return <Glyph size={size} aria-hidden="true" focusable="false" />;
}

/**
 * A button that opens a short list of actions (keep it to about 8, grouped with captions).
 * Keyboard: Enter, Space, or ArrowDown on the button open the list with focus on its first item (ArrowUp: the last).
 * Inside the list, Arrow keys move with wrap, Home and End go to the first and last item; Escape closes and
 * returns focus to the button; Tab closes.
 * The items are mounted only while the menu is open.
 * @param {Object} props
 * @param {string} [props.label] the button text
 * @param {React.ComponentType<any>|React.ReactNode} [props.icon] shown before the label
 * @param {"primary"|"secondary"|"selector"|"ghost"|"danger"} [props.variant="secondary"]
 * @param {"left"|"right"} [props.align="right"] the side of the button the list lines up with
 * @param {string} [props.ariaLabel] names the button when it has no label
 * @param {Array<{id: string, label: string, icon?: any, onSelect: () => void, danger?: boolean, disabled?: boolean, group?: string}>} props.items
 */
export function Menu({ label, icon, variant = "secondary", align = "right", items = [], ariaLabel, size, className }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const itemRefs = useRef([]);
  const listId = useId();

  const enabledIndexes = items.map((item, i) => (item.disabled ? -1 : i)).filter((i) => i >= 0);

  const focusItem = useCallback((index) => {
    const el = itemRefs.current[index];
    if (el) el.focus();
  }, []);

  const close = useCallback((returnFocus) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  // Which item to focus once the list has mounted: "first" or "last". Null when it was opened by pointer.
  const focusOnOpenRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const target = focusOnOpenRef.current;
    focusOnOpenRef.current = null;
    if (target) {
      const list = items.map((item, i) => (item.disabled ? -1 : i)).filter((i) => i >= 0);
      const index = target === "last" ? list[list.length - 1] : list[0];
      if (index !== undefined) focusItem(index);
    }
    function onPointerDown(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
    // Re-running when `items` changes would steal focus back; the list is read once per open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, focusItem]);

  // Opens the list from the trigger with focus on its first item ("first") or last ("last").
  // When the list is already open, the focus moves there instead.
  function openFromTrigger(target) {
    if (open) {
      const index = target === "last" ? enabledIndexes[enabledIndexes.length - 1] : enabledIndexes[0];
      if (index !== undefined) focusItem(index);
      return;
    }
    focusOnOpenRef.current = target;
    setOpen(true);
  }

  function onTriggerKeyDown(e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      openFromTrigger(e.key === "ArrowUp" ? "last" : "first");
    } else if (e.key === "Enter" || e.key === " ") {
      // Enter and Space open the list through the button's own click, which runs after this handler.
      // Do not prevent the default here, or the click would not happen.
      if (!open) focusOnOpenRef.current = "first";
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    }
  }

  function onListKeyDown(e) {
    const position = enabledIndexes.indexOf(itemRefs.current.indexOf(document.activeElement));
    if (e.key === "ArrowDown") {
      e.preventDefault();
      focusItem(enabledIndexes[(position + 1) % enabledIndexes.length]);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      focusItem(enabledIndexes[(position <= 0 ? enabledIndexes.length : position) - 1]);
    } else if (e.key === "Home") {
      e.preventDefault();
      focusItem(enabledIndexes[0]);
    } else if (e.key === "End") {
      e.preventDefault();
      focusItem(enabledIndexes[enabledIndexes.length - 1]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "Tab") {
      close(false);
    }
  }

  function select(item) {
    close(true);
    item.onSelect?.();
  }

  const classes = ["ui-btn", `ui-btn-${variant}`, size === "sm" && "ui-btn--sm", className].filter(Boolean).join(" ");
  let lastGroup;

  return (
    <div className="ui-menu" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={classes}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onTriggerKeyDown}
      >
        {renderIcon(icon, 16)}
        {label}
        <ChevronDown size={16} aria-hidden="true" focusable="false" />
      </button>
      {open && (
        <div
          id={listId}
          className="ui-menu-list"
          role="menu"
          tabIndex={-1}
          aria-label={ariaLabel || label}
          data-align={align === "left" ? "left" : undefined}
          onKeyDown={onListKeyDown}
        >
          {items.map((item, i) => {
            const caption = item.group && item.group !== lastGroup ? item.group : null;
            const separate = i > 0 && lastGroup !== undefined && item.group !== lastGroup;
            lastGroup = item.group;
            return (
              <React.Fragment key={item.id}>
                {separate && <div className="ui-menu-sep" role="separator" />}
                {caption && (
                  <div className="ui-menu-group" role="presentation">
                    {caption}
                  </div>
                )}
                <button
                  ref={(el) => {
                    itemRefs.current[i] = el;
                  }}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className={`ui-menu-item${item.danger ? " ui-menu-item--danger" : ""}`}
                  disabled={item.disabled}
                  onClick={() => select(item)}
                >
                  {renderIcon(item.icon, 16)}
                  {item.label}
                </button>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default Menu;

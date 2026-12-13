import React, { useEffect, useRef, useState } from "react";

/**
 * Saved-view toggles with optional counts (a strip of buttons, not a tab panel, so they use aria-pressed).
 * The strip scrolls sideways when it does not fit and fades its end while more is hidden.
 * @param {Object} props
 * @param {Array<{id: string, label: string, count?: number, tone?: "red"}>} props.items
 * @param {string} props.value the id of the active item
 * @param {(id: string) => void} props.onChange
 * @param {string} props.ariaLabel
 */
export function Tabs({ items = [], value, onChange, ariaLabel, className }) {
  const ref = useRef(null);
  const [fadeEnd, setFadeEnd] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setFadeEnd(el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      el.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [items.length]);

  return (
    <div
      ref={ref}
      role="group"
      aria-label={ariaLabel}
      className={["ui-tabs", className].filter(Boolean).join(" ")}
      data-fade-end={fadeEnd ? "true" : undefined}
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className="ui-tab"
          aria-pressed={item.id === value}
          data-tone={item.tone}
          onClick={() => onChange?.(item.id)}
        >
          {item.label}
          {item.count != null && <span className="ui-n">{item.count}</span>}
        </button>
      ))}
    </div>
  );
}

export default Tabs;

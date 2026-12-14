import React, { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";

const HOLD_DELAY_MS = 400;
const HOLD_INTERVAL_MS = 80;

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

/**
 * A quantity field with minus and plus buttons.
 *
 * Typing edits a text draft that is committed on blur or Enter, then clamped to min and max. Nothing snaps
 * while typing, so "15" can be typed without the field jumping to 1 after the "1". Holding a button
 * repeats after 400 ms.
 * @param {Object} props
 * @param {number} props.value
 * @param {(n: number) => void} props.onChange called with a whole number between min and max
 * @param {number} [props.min=1]
 * @param {number} [props.max]
 * @param {string} [props.label] what is being counted; it completes the accessible names ("Quantity of X")
 * @param {string} [props.inputLabel] the field's own accessible name, when a screen needs a different wording
 * @param {boolean} [props.disabled]
 */
export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max = Number.MAX_SAFE_INTEGER,
  label,
  inputLabel,
  disabled = false,
}) {
  const [draft, setDraft] = useState(String(value));
  const valueRef = useRef(value);
  // The hold timers run after the render that started them, so they read the latest value, limits and
  // callback through these refs. A row that is reused for another line must not get a stale callback.
  const onChangeRef = useRef(onChange);
  const limitsRef = useRef({ min, max });
  const timersRef = useRef({ delay: null, interval: null });
  const heldRef = useRef(false);

  useEffect(() => {
    valueRef.current = value;
    onChangeRef.current = onChange;
    limitsRef.current = { min, max };
  });

  // An outside change (reset, another control) replaces the draft; typing alone never does.
  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const stopHold = useCallback(() => {
    clearTimeout(timersRef.current.delay);
    clearInterval(timersRef.current.interval);
    timersRef.current = { delay: null, interval: null };
  }, []);
  useEffect(() => stopHold, [stopHold]);

  // Ends a press with no click to follow (the pointer left, was cancelled, the button lost focus, or the hold
  // reached a limit and the button is now disabled). The flag that swallows the next click is cleared too,
  // so the next keyboard press on this button is not dropped.
  const endHold = useCallback(() => {
    stopHold();
    heldRef.current = false;
  }, [stopHold]);

  // One step by delta. Returns false when the value could not move or has reached its limit, which ends a hold.
  const step = useCallback((delta) => {
    const { min: lo, max: hi } = limitsRef.current;
    const current = valueRef.current;
    // A press moves only toward the limit it points at. Past that limit the button is unavailable, so a value
    // above max is not pulled down by plus, and a value below min is not pushed up by minus.
    if ((delta > 0 && current >= hi) || (delta < 0 && current <= lo)) return false;
    const next = clamp(current + delta, lo, hi);
    if (next === current) return false;
    valueRef.current = next;
    onChangeRef.current?.(next);
    return next !== (delta < 0 ? lo : hi);
  }, []);

  function startHold(delta) {
    heldRef.current = false;
    stopHold();
    timersRef.current.delay = setTimeout(() => {
      timersRef.current.delay = null;
      heldRef.current = true;
      if (!step(delta)) {
        endHold();
        return;
      }
      timersRef.current.interval = setInterval(() => {
        if (!step(delta)) endHold();
      }, HOLD_INTERVAL_MS);
    }, HOLD_DELAY_MS);
  }

  function onButtonClick(delta) {
    // A hold already stepped; the click that ends it must not step once more.
    if (heldRef.current) {
      heldRef.current = false;
      return;
    }
    step(delta);
  }

  function commit() {
    const parsed = parseInt(draft, 10);
    if (Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    const next = clamp(parsed, min, max);
    setDraft(String(next));
    if (next !== value) {
      valueRef.current = next;
      onChange?.(next);
    }
  }

  const subject = label ? ` of ${label}` : "";
  const holdProps = (delta) => ({
    onPointerDown: () => startHold(delta),
    // Pointer up keeps the flag, because the click that follows it must be swallowed.
    onPointerUp: stopHold,
    onPointerLeave: endHold,
    onPointerCancel: endHold,
    onBlur: endHold,
  });

  return (
    <div className="ui-qty">
      <button
        type="button"
        className="ui-qty-btn"
        aria-label={`Decrease quantity${subject}`}
        disabled={disabled}
        aria-disabled={disabled || value <= min ? "true" : undefined}
        onClick={() => onButtonClick(-1)}
        {...holdProps(-1)}
      >
        <Minus size={16} aria-hidden="true" focusable="false" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        aria-label={inputLabel || `Quantity${subject}`}
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
      />
      <button
        type="button"
        className="ui-qty-btn"
        aria-label={`Increase quantity${subject}`}
        disabled={disabled}
        aria-disabled={disabled || value >= max ? "true" : undefined}
        onClick={() => onButtonClick(1)}
        {...holdProps(1)}
      >
        <Plus size={16} aria-hidden="true" focusable="false" />
      </button>
    </div>
  );
}

export default QuantityStepper;

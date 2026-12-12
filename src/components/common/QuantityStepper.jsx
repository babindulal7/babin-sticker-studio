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
 * @param {boolean} [props.disabled]
 */
export function QuantityStepper({ value, onChange, min = 1, max = Number.MAX_SAFE_INTEGER, label, disabled = false }) {
  const [draft, setDraft] = useState(String(value));
  const valueRef = useRef(value);
  const timersRef = useRef({ delay: null, interval: null });
  const heldRef = useRef(false);

  // An outside change (reset, another control) replaces the draft; typing alone never does.
  useEffect(() => {
    valueRef.current = value;
    setDraft(String(value));
  }, [value]);

  const stopHold = useCallback(() => {
    clearTimeout(timersRef.current.delay);
    clearInterval(timersRef.current.interval);
    timersRef.current = { delay: null, interval: null };
  }, []);
  useEffect(() => stopHold, [stopHold]);

  const step = useCallback(
    (delta) => {
      const next = clamp(valueRef.current + delta, min, max);
      if (next === valueRef.current) {
        stopHold();
        return;
      }
      valueRef.current = next;
      onChange?.(next);
    },
    [min, max, onChange, stopHold]
  );

  function startHold(delta) {
    heldRef.current = false;
    stopHold();
    timersRef.current.delay = setTimeout(() => {
      heldRef.current = true;
      step(delta);
      timersRef.current.interval = setInterval(() => step(delta), HOLD_INTERVAL_MS);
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
    onPointerUp: stopHold,
    onPointerLeave: stopHold,
    onPointerCancel: stopHold,
    onBlur: stopHold,
  });

  return (
    <div className="ui-qty">
      <button
        type="button"
        aria-label={`Decrease quantity${subject}`}
        disabled={disabled || value <= min}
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
        aria-label={`Quantity${subject}`}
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
        aria-label={`Increase quantity${subject}`}
        disabled={disabled || value >= max}
        onClick={() => onButtonClick(1)}
        {...holdProps(1)}
      >
        <Plus size={16} aria-hidden="true" focusable="false" />
      </button>
    </div>
  );
}

export default QuantityStepper;

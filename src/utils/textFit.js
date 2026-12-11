// Finds the text on a drawn label that is cut short: a text line wider or taller than its box, which the label
// clips (with an ellipsis, or not at all), so the operator would not see the whole value. It reads the rendered
// layout, so it sees the real fonts. It needs a browser to measure; the unit tests cover the no-layout cases only.

export const SHORTENED_ATTR = "data-shortened";

/**
 * Marks each text line under `root` that is cut short with data-shortened="true", clears the mark from the rest,
 * and returns the full values of the cut lines (each once, in drawing order).
 */
export function markShortenedText(root) {
  if (!root || typeof root.querySelectorAll !== "function") return [];
  root.querySelectorAll(`[${SHORTENED_ATTR}]`).forEach((el) => el.removeAttribute(SHORTENED_ATTR));
  const found = [];
  // A text line on a label sets its own overflow to hidden and holds only text. A frame around lines holds children
  // and is left out, so a line is never reported twice.
  root.querySelectorAll('[style*="overflow: hidden"]').forEach((el) => {
    if (el.children.length > 0) return;
    const value = (el.textContent || "").trim();
    if (!value) return;
    const cut = el.scrollWidth > el.clientWidth + 0.5 || el.scrollHeight > el.clientHeight + 0.5;
    if (!cut) return;
    el.setAttribute(SHORTENED_ATTR, "true");
    found.push(value);
  });
  return [...new Set(found)];
}

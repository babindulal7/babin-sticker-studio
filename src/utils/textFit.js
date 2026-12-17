// Finds the text on a drawn label that is cut short: a text line wider or taller than its box, which the label clips (with
// an ellipsis, or not at all), so the operator would not see the whole value. It reads the rendered layout, so it sees the
// real fonts. For each cut line it also finds the text the label prints: the longest start of the value that fits the box,
// with the ellipsis when the label draws one. It needs a browser to measure; the unit tests cover the no-layout cases and
// the search itself.

import { STICKER_FONT_FAMILY } from "../config/fonts.js";

export const SHORTENED_ATTR = "data-shortened";

const ELLIPSIS = "…";
const TEXT_NODE = 3;
// Browsers report whole pixels for box sizes, so a measurement within half a pixel is the same size.
const SLACK = 0.5;
// A text box is taller than the glyphs in it, by the font's ascent and descent. So a line is taller than its box only past
// a quarter of its font size: a smaller overhang is the font's own metrics, and the line is not cut.
const LINE_SLACK = 0.25;

// How far a text line may be taller than its box before it counts as cut.
function heightSlack(el) {
  const fontPx = parseFloat(el.style?.fontSize);
  return Number.isFinite(fontPx) ? Math.max(SLACK, LINE_SLACK * fontPx) : SLACK;
}

// The graphics a label draws beside its text: QR codes and logos.
const GRAPHIC_SELECTOR = "svg, img";

// The frame that clips a line: its nearest ancestor with overflow hidden, searched up to the drawn label itself.
function clippingFrame(el, root) {
  for (let node = el.parentElement; node; node = node.parentElement) {
    if (node.style?.overflow === "hidden") return node;
    if (node === root) break;
  }
  return null;
}

// Where a line's text is on the label. Across the line it is the text's own extent, which can run past the frame; up and
// down it is the line's box. A browser measures the extent with a range; elsewhere the line's box stands for it.
function textSpan(el) {
  const box = el.getBoundingClientRect?.();
  if (!box) return null;
  const nodes = el.childNodes;
  const doc = el.ownerDocument;
  if (nodes?.length === 1 && nodes[0].nodeType === TEXT_NODE && typeof doc?.createRange === "function") {
    const range = doc.createRange();
    range.selectNodeContents(nodes[0]);
    const glyphs = range.getBoundingClientRect();
    return { left: glyphs.left, right: glyphs.right, top: box.top, bottom: box.bottom };
  }
  return box;
}

function overlaps(a, b) {
  if (!a || !b) return false;
  return (
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > SLACK &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > SLACK
  );
}

// Whether a line's text stays inside the frame that clips it, and clear of the graphics in that frame. A graphic the line
// sits inside of (its ancestor) is not a collision.
function clearOfFrame(el, root) {
  const frame = clippingFrame(el, root);
  const span = textSpan(el);
  if (!frame || !span) return true;
  const edge = frame.getBoundingClientRect?.();
  if (
    edge &&
    (span.left < edge.left - SLACK ||
      span.right > edge.right + SLACK ||
      span.top < edge.top - SLACK ||
      span.bottom > edge.bottom + SLACK)
  ) {
    return false;
  }
  const ancestors = new Set();
  for (let node = el.parentElement; node; node = node.parentElement) ancestors.add(node);
  const graphics = typeof frame.querySelectorAll === "function" ? frame.querySelectorAll(GRAPHIC_SELECTOR) : [];
  return Array.from(graphics).every(
    (graphic) => ancestors.has(graphic) || !overlaps(span, graphic.getBoundingClientRect?.())
  );
}

// Whether a line fits where it is drawn: its own box holds its text, and its text stays inside its frame and clear of the
// graphics beside it.
function fitsDrawn(el, root) {
  const ownBoxFits = el.scrollWidth <= el.clientWidth + SLACK && el.scrollHeight <= el.clientHeight + heightSlack(el);
  return ownBoxFits && clearOfFrame(el, root);
}

/**
 * The text a cut line prints: the longest start of `full` for which `fits(shown)` is true, where `shown` is that start
 * with the ellipsis added when `ellipsis` is set. It searches by halves, so `fits` runs about log2(length) times. It works
 * on whole characters, so it never ends inside a surrogate pair. The whole value is known not to fit, so the search starts
 * one character short of it. When not even the first character fits, the result is the empty text, or the ellipsis alone
 * when the ellipsis itself fits.
 */
export function printedPrefix(full, fits, { ellipsis = false } = {}) {
  const chars = Array.from(full);
  const shown = (n) => {
    const head = chars.slice(0, n).join("").trimEnd();
    return ellipsis ? `${head}${ELLIPSIS}` : head;
  };
  let lo = 0;
  let hi = chars.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (fits(shown(mid))) lo = mid;
    else hi = mid - 1;
  }
  if (lo === 0 && !fits(shown(0))) return "";
  return shown(lo);
}

// The text a cut line prints. Its one text node is set to each candidate in turn and then put back, so the label keeps its
// own node. A line with other children is not measured, and prints its whole value.
function printedText(el, full, root) {
  const nodes = el.childNodes;
  if (!nodes || nodes.length !== 1 || nodes[0].nodeType !== TEXT_NODE) return full;
  const node = nodes[0];
  const original = node.nodeValue;
  const style = el.style || {};
  // The ellipsis shows on a line that does not wrap, and on a line clamped to a number of lines. A plain wrapped line is
  // clipped after its last whole line, with no ellipsis.
  const singleLine = style.whiteSpace === "nowrap" || style.whiteSpace === "pre";
  const clamped = Boolean(style.webkitLineClamp) && style.webkitLineClamp !== "none";
  const ellipsis = clamped || (singleLine && style.textOverflow === "ellipsis");
  const fits = (candidate) => {
    node.nodeValue = candidate;
    return fitsDrawn(el, root);
  };
  try {
    return printedPrefix(full, fits, { ellipsis });
  } finally {
    node.nodeValue = original;
  }
}

/**
 * Marks each text line under `root` that is cut short with data-shortened="true", clears the mark from the rest, and
 * returns what each cut line shows: its full value and the text it prints. A line is cut short when its own box is too
 * small for its text, or its text runs past the frame that clips it, or into a graphic (a QR code or logo) in that frame.
 * A value and printed text pair is returned once, in drawing order, so a value cut at two sizes keeps the text each size
 * prints.
 */
export function markShortenedText(root) {
  if (!root || typeof root.querySelectorAll !== "function") return [];
  root.querySelectorAll(`[${SHORTENED_ATTR}]`).forEach((el) => el.removeAttribute(SHORTENED_ATTR));
  const found = [];
  // A text line on a label sets its own overflow to hidden and holds only text. A frame around lines holds children
  // and is left out, so a line is never reported twice.
  root.querySelectorAll('[style*="overflow: hidden"]').forEach((el) => {
    if (el.children.length > 0) return;
    const full = (el.textContent || "").trim();
    if (!full) return;
    if (fitsDrawn(el, root)) return;
    el.setAttribute(SHORTENED_ATTR, "true");
    found.push({ full, printed: printedText(el, full, root) });
  });
  const seen = new Set();
  return found.filter(({ full, printed }) => {
    const key = `${full}\u0000${printed}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Calls `measure` once the sticker font has loaded, and again whenever an image inside the label loads, since either can
 * change the layout. Returns the function that stops the watch.
 */
export function onLabelSettled(root, measure) {
  let live = true;
  const run = () => {
    if (live) measure();
  };
  const fonts = typeof document !== "undefined" ? document.fonts : null;
  if (fonts && typeof fonts.load === "function") {
    fonts
      .load(`16px ${STICKER_FONT_FAMILY}`)
      .then(() => fonts.ready)
      .catch(() => {})
      .then(run);
  }
  if (root && typeof root.addEventListener === "function") root.addEventListener("load", run, true);
  return () => {
    live = false;
    if (root && typeof root.removeEventListener === "function") root.removeEventListener("load", run, true);
  };
}

/** What the designer and the import preview say about the text cut short on the label they draw. */
export function cutShortReport(cut = []) {
  if (cut.length === 0) return "All text fits this label.";
  const parts = cut.map(({ full, printed }) => `${printed ? `"${printed}"` : "nothing"} (value "${full}")`);
  return `Cut short on this label: ${parts.join(", ")}. Shorten the value, or give this item a short name.`;
}

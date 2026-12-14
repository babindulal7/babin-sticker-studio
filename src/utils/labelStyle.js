// ST-C04 Edit All / Edit One for the print queue.
//
// A queue line keeps the look it was designed with in `options`. Two things can change that look on the Print page,
// and neither ever writes to `options`:
//   - the colour for all labels (Edit All): a job-wide choice that reaches every line the operator has not changed
//     one by one;
//   - a line's own edit (Edit One): `entry.style`, which wins over the job-wide colour and touches only that line.
// Only style is editable here. The item, SKU, code type and numbering are the label's identity and never change, so the
// printed text and its QR or barcode always say the same thing.

export const STYLE_THEMES = ["light", "dark", "warning"];
export const STYLE_FONT_SCALES = ["compact", "standard", "large"];
// The job-wide colour: "auto" keeps each line's designed colour.
export const ALL_LABELS_THEMES = ["auto", ...STYLE_THEMES];

/** A line's own edit with only the keys and values it may hold, or null when it holds none. */
export function cleanLineStyle(style) {
  if (!style || typeof style !== "object" || Array.isArray(style)) return null;
  const clean = {};
  if (STYLE_THEMES.includes(style.theme)) clean.theme = style.theme;
  if (STYLE_FONT_SCALES.includes(style.fontScale)) clean.fontScale = style.fontScale;
  return Object.keys(clean).length ? clean : null;
}

/** True when the line has an edit of its own. */
export function isEditedLine(entry) {
  return cleanLineStyle(entry?.style) !== null;
}

/** How many queue lines have an edit of their own. */
export function editedLineCount(queue = []) {
  return Array.isArray(queue) ? queue.filter(isEditedLine).length : 0;
}

/**
 * The line as it prints: its designed options, then the colour for all labels (only where the line has no colour of
 * its own), then its own edit. Returns the same object when nothing changes it.
 */
export function styledEntry(entry, allTheme = "auto") {
  if (!entry || typeof entry !== "object") return entry;
  const own = cleanLineStyle(entry.style);
  const jobTheme = STYLE_THEMES.includes(allTheme) && !own?.theme ? allTheme : null;
  if (!own && !jobTheme) return entry;
  return {
    ...entry,
    options: { ...(entry.options ?? {}), ...(jobTheme ? { theme: jobTheme } : {}), ...(own ?? {}) },
  };
}

/** Every line as it prints (see styledEntry). Returns the same array when nothing changes. */
export function styledQueue(queue = [], allTheme = "auto") {
  if (!Array.isArray(queue)) return [];
  let changed = false;
  const out = queue.map((entry) => {
    const next = styledEntry(entry, allTheme);
    if (next !== entry) changed = true;
    return next;
  });
  return changed ? out : queue;
}

/**
 * A new queue where line idx has `patch` merged into its own edit. A value of null (or "auto") removes that key; an edit
 * left empty is removed. Other lines and every line's options are untouched.
 */
export function setLineStyle(queue, idx, patch = {}) {
  if (!Array.isArray(queue) || !queue[idx]) throw Error("That queue line is gone. Reopen the editor.");
  const merged = { ...(cleanLineStyle(queue[idx].style) ?? {}) };
  for (const [key, value] of Object.entries(patch ?? {})) {
    if (value == null || value === "auto") delete merged[key];
    else merged[key] = value;
  }
  const clean = cleanLineStyle(merged);
  const valid = Object.keys(merged).every((key) => clean && clean[key] === merged[key]);
  if (!valid) throw Error("That style is not available for a label.");
  return queue.map((entry, i) => {
    if (i !== idx) return entry;
    const { style: _old, ...rest } = entry;
    return clean ? { ...rest, style: clean } : rest;
  });
}

/** A new queue with line idx's own edit removed, so it follows the colour for all labels again. */
export function resetLineStyle(queue, idx) {
  if (!Array.isArray(queue) || !queue[idx]) throw Error("That queue line is gone. Reopen the editor.");
  if (!("style" in queue[idx])) return queue;
  return queue.map((entry, i) => {
    if (i !== idx) return entry;
    const { style: _old, ...rest } = entry;
    return rest;
  });
}

/** A new queue with every line's own edit removed. Returns the same array when no line has one. */
export function resetAllLineStyles(queue = []) {
  if (!Array.isArray(queue) || !queue.some((entry) => entry && "style" in entry)) return queue;
  return queue.map((entry) => {
    if (!entry || !("style" in entry)) return entry;
    const { style: _old, ...rest } = entry;
    return rest;
  });
}

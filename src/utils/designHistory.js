// Undo and redo steps for a whole design. Pure: a step is any value that stands for a design, and nothing is changed in
// place. `past` ends with the newest step; `future` starts with the next one to redo.

export const HISTORY_LIMIT = 50;
export const EMPTY_HISTORY = Object.freeze({ past: Object.freeze([]), future: Object.freeze([]) });

/**
 * The history after a change away from `previous`. With `merge`, the change belongs to the step before it (a drag, a held
 * arrow key), so undo goes back to where those changes began. When they end there too (`present`), the step goes.
 */
export function recordChange(history, previous, { merge = false, present } = {}) {
  if (merge && history.past.length) {
    const start = history.past[history.past.length - 1];
    const undone = present !== undefined && JSON.stringify(start) === JSON.stringify(present);
    return { past: undone ? history.past.slice(0, -1) : history.past, future: [] };
  }
  return { past: [...history.past, previous].slice(-HISTORY_LIMIT), future: [] };
}

/** One step back from `present`: { history, snapshot }, or null when there is nothing to undo. */
export function undoStep(history, present) {
  if (!history.past.length) return null;
  return {
    history: { past: history.past.slice(0, -1), future: [present, ...history.future] },
    snapshot: history.past[history.past.length - 1],
  };
}

/** One step forward from `present`: { history, snapshot }, or null when there is nothing to redo. */
export function redoStep(history, present) {
  if (!history.future.length) return null;
  return {
    history: { past: [...history.past, present].slice(-HISTORY_LIMIT), future: history.future.slice(1) },
    snapshot: history.future[0],
  };
}

/**
 * What kind of change lies between two designs: the names of the parts that differ. Quick changes of one kind join into
 * one undo step. Turning a custom layer layout on or off is its own kind, so it never joins a layer being moved.
 */
export function changeKind(before, after) {
  const parts = Object.keys({ ...before, ...after }).filter(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key])
  );
  const layouts = (design) => Object.keys(design.artworkBySize ?? {}).join();
  if (layouts(before) !== layouts(after)) parts.push("layouts");
  return parts.join();
}

// ST-20: keyboard shortcuts and the sections the header can open. Pure: no React, no DOM beyond the element
// passed in, so the rules can be tested directly.

// Alt+1 to Alt+5 switch pages. Matched on the physical key (event.code) so Option+digit on a Mac still works.
export const SHORTCUT_PAGES = Object.freeze({
  Digit1: "library",
  Digit2: "designer",
  Digit3: "print",
  Digit4: "import",
  Digit5: "production",
});

// Sections of the print page that the header can open. The ids are the header's own ids.
export const PRINT_SECTIONS = Object.freeze({
  JOB_HISTORY: "job-history",
  SCAN_CHECK: "scan-check",
});

/** The page an Alt+digit shortcut switches to, or null. Ctrl, Cmd and Shift combinations are not page shortcuts. */
export function pageForShortcut(event) {
  if (!event || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  return SHORTCUT_PAGES[event.code] || null;
}

/** Ctrl+, (Cmd+, on a Mac) opens App Settings, the usual settings shortcut. */
export function isSettingsShortcut(event) {
  if (!event) return false;
  return (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key === ",";
}

// Inputs that take no typed text, so a page shortcut takes nothing away from them.
const NON_TEXT_INPUTS = new Set(["button", "checkbox", "color", "file", "image", "radio", "range", "reset", "submit"]);

/** True when the element takes typed text. Page shortcuts never steal keys from these. */
export function isEditableTarget(element) {
  if (!element) return false;
  const tag = element.tagName;
  if (tag === "INPUT") return !NON_TEXT_INPUTS.has(element.type);
  return tag === "TEXTAREA" || tag === "SELECT" || element.isContentEditable === true;
}

/**
 * True while any modal dialog is on screen (every dialog in the app sets aria-modal). Shortcuts must not act
 * then: switching pages would unmount the dialog's owner and drop unsaved input without asking.
 */
export function isDialogOpen(root) {
  return Boolean(root?.querySelector('[aria-modal="true"]'));
}

/** Short hint shown in a tooltip, e.g. "Alt+2". */
export function shortcutHint(page) {
  const entry = Object.entries(SHORTCUT_PAGES).find(([, id]) => id === page);
  return entry ? `Alt+${entry[0].replace("Digit", "")}` : null;
}

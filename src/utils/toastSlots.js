// Toast state for the app shell. Errors and successes live in separate slots:
// an error stays until it is dismissed, and a success message never replaces it.
// A new success replaces the previous success; a new error replaces the previous error.

// An "info" toast is a neutral hint. It shares the success slot, so it also hides by itself.

export const SUCCESS_TOAST_MS = 3200;
export const INFO_TOAST_MS = 6000;

export const EMPTY_TOASTS = Object.freeze({ success: null, error: null });

// The slot a toast of this type occupies.
export function toastSlotFor(type) {
  return type === "error" ? "error" : "success";
}

// Pure reducer. "show" stores a toast in its slot with a fresh id; "dismiss" clears one slot.
export function toastReducer(state, action) {
  if (action.type === "show") {
    const slot = toastSlotFor(action.toast.type);
    return { ...state, [slot]: action.toast };
  }
  if (action.type === "dismiss") {
    const slot = toastSlotFor(action.kind);
    if (!state[slot]) return state;
    return { ...state, [slot]: null };
  }
  return state;
}

// Builds a toast record. The id changes on every call so repeated messages animate in again.
export function makeToast(message, type = "success", id = Date.now() + Math.random()) {
  return { id, message, type };
}

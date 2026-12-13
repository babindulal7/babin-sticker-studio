// Toast slot rules: an error has its own slot and stays until dismissed, a success never
// replaces an error, and a new success replaces the previous success.

import { describe, it, expect } from "vitest";
import { EMPTY_TOASTS, makeToast, toastReducer, toastSlotFor } from "../src/utils/toastSlots.js";

const show = (state, message, type = "success") =>
  toastReducer(state, { type: "show", toast: makeToast(message, type, message) });

describe("toast slots", () => {
  it("routes errors to the error slot and everything else to the success slot", () => {
    expect(toastSlotFor("error")).toBe("error");
    expect(toastSlotFor("success")).toBe("success");
    expect(toastSlotFor(undefined)).toBe("success");
  });

  it("puts a neutral hint in the slot that hides by itself, never in the error slot", () => {
    const s = show(show(EMPTY_TOASTS, "Could not save", "error"), "Nothing queued yet", "info");
    expect(s.success.type).toBe("info");
    expect(s.error.message).toBe("Could not save");
  });

  it("keeps a success visible while an error is open", () => {
    let s = show(EMPTY_TOASTS, "Could not save", "error");
    s = show(s, "Added to queue");
    expect(s.error.message).toBe("Could not save");
    expect(s.success.message).toBe("Added to queue");
  });

  it("does not let a later success wipe out an open error", () => {
    let s = show(EMPTY_TOASTS, "Could not save", "error");
    s = show(s, "Saved");
    s = show(s, "Saved again");
    expect(s.error.message).toBe("Could not save");
    expect(s.success.message).toBe("Saved again");
  });

  it("replaces the previous error with a newer one", () => {
    let s = show(EMPTY_TOASTS, "First failure", "error");
    s = show(s, "Second failure", "error");
    expect(s.error.message).toBe("Second failure");
  });

  it("dismisses one slot without touching the other", () => {
    let s = show(EMPTY_TOASTS, "Could not save", "error");
    s = show(s, "Saved");
    s = toastReducer(s, { type: "dismiss", kind: "success" });
    expect(s.success).toBeNull();
    expect(s.error.message).toBe("Could not save");
    s = toastReducer(s, { type: "dismiss", kind: "error" });
    expect(s.error).toBeNull();
  });

  it("returns the same state object when dismissing an empty slot", () => {
    expect(toastReducer(EMPTY_TOASTS, { type: "dismiss", kind: "error" })).toBe(EMPTY_TOASTS);
  });

  it("gives each message a fresh id by default so it animates in again", () => {
    const a = makeToast("Saved", "success");
    const b = makeToast("Saved", "success");
    expect(a.id).not.toBe(b.id);
  });
});

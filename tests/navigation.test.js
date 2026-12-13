// ST-20: the keyboard shortcut rules and the print-section ids the header uses.
import { describe, it, expect } from "vitest";
import {
  PRINT_SECTIONS,
  SHORTCUT_PAGES,
  isDialogOpen,
  isEditableTarget,
  isSettingsShortcut,
  pageForShortcut,
  shortcutHint,
} from "../src/utils/navigation.js";

const key = (over = {}) => ({
  key: "",
  code: "",
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...over,
});

describe("pageForShortcut", () => {
  it("maps Alt+1 to Alt+5 to the five pages in header order", () => {
    expect(pageForShortcut(key({ altKey: true, code: "Digit1", key: "¡" }))).toBe("library");
    expect(pageForShortcut(key({ altKey: true, code: "Digit2" }))).toBe("designer");
    expect(pageForShortcut(key({ altKey: true, code: "Digit3" }))).toBe("print");
    expect(pageForShortcut(key({ altKey: true, code: "Digit4" }))).toBe("import");
    expect(pageForShortcut(key({ altKey: true, code: "Digit5" }))).toBe("production");
  });

  it("ignores digits without Alt, and Alt with another modifier", () => {
    expect(pageForShortcut(key({ code: "Digit2" }))).toBeNull();
    expect(pageForShortcut(key({ altKey: true, ctrlKey: true, code: "Digit2" }))).toBeNull();
    expect(pageForShortcut(key({ altKey: true, metaKey: true, code: "Digit2" }))).toBeNull();
    expect(pageForShortcut(key({ altKey: true, shiftKey: true, code: "Digit2" }))).toBeNull();
  });

  it("ignores keys that are not a page shortcut, and missing events", () => {
    expect(pageForShortcut(key({ altKey: true, code: "Digit6" }))).toBeNull();
    expect(pageForShortcut(key({ altKey: true, code: "KeyA" }))).toBeNull();
    expect(pageForShortcut(null)).toBeNull();
  });

  it("covers exactly the pages the app can show by shortcut", () => {
    expect(Object.values(SHORTCUT_PAGES).sort()).toEqual(["designer", "import", "library", "print", "production"]);
  });
});

describe("isSettingsShortcut", () => {
  it("opens settings on Ctrl+, or Cmd+,", () => {
    expect(isSettingsShortcut(key({ ctrlKey: true, key: "," }))).toBe(true);
    expect(isSettingsShortcut(key({ metaKey: true, key: "," }))).toBe(true);
  });

  it("does not fire on the comma alone or with Alt or Shift", () => {
    expect(isSettingsShortcut(key({ key: "," }))).toBe(false);
    expect(isSettingsShortcut(key({ ctrlKey: true, altKey: true, key: "," }))).toBe(false);
    expect(isSettingsShortcut(key({ ctrlKey: true, shiftKey: true, key: "," }))).toBe(false);
    expect(isSettingsShortcut(key({ ctrlKey: true, key: "." }))).toBe(false);
  });
});

describe("isEditableTarget", () => {
  it("treats text fields and contenteditable as editable", () => {
    expect(isEditableTarget({ tagName: "INPUT" })).toBe(true);
    expect(isEditableTarget({ tagName: "TEXTAREA" })).toBe(true);
    expect(isEditableTarget({ tagName: "SELECT" })).toBe(true);
    expect(isEditableTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
  });

  it("does not treat inputs that take no typed text as editable", () => {
    for (const type of ["checkbox", "radio", "range", "button", "file"]) {
      expect(isEditableTarget({ tagName: "INPUT", type })).toBe(false);
    }
    expect(isEditableTarget({ tagName: "INPUT", type: "search" })).toBe(true);
    expect(isEditableTarget({ tagName: "INPUT", type: "number" })).toBe(true);
  });

  it("does not treat buttons, the page, or nothing as editable", () => {
    expect(isEditableTarget({ tagName: "BUTTON", isContentEditable: false })).toBe(false);
    expect(isEditableTarget({ tagName: "MAIN" })).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });
});

describe("isDialogOpen", () => {
  it("is true only while a modal dialog is in the document", () => {
    const found = { querySelector: (selector) => (selector === '[aria-modal="true"]' ? {} : null) };
    expect(isDialogOpen(found)).toBe(true);
    expect(isDialogOpen({ querySelector: () => null })).toBe(false);
    expect(isDialogOpen(null)).toBe(false);
  });
});

describe("shortcutHint and print sections", () => {
  it("gives the Alt hint for a page, and null for a page without one", () => {
    expect(shortcutHint("designer")).toBe("Alt+2");
    expect(shortcutHint("production")).toBe("Alt+5");
    expect(shortcutHint(PRINT_SECTIONS.JOB_HISTORY)).toBeNull();
  });

  it("uses distinct ids for the two print sections the header can open", () => {
    expect(PRINT_SECTIONS.JOB_HISTORY).toBe("job-history");
    expect(PRINT_SECTIONS.SCAN_CHECK).toBe("scan-check");
  });
});

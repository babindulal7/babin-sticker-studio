// ST-20: the keyboard shortcut rules, the Print Queue tabs and the print-section ids the deep links use.
import { describe, it, expect } from "vitest";
import {
  PRINT_SECTIONS,
  PRINT_TABS,
  SHORTCUT_PAGES,
  isDialogOpen,
  isEditableTarget,
  isSettingsShortcut,
  pageForShortcut,
  printTabForSection,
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
  it("maps Alt+1 to Alt+4 to the four destinations in order", () => {
    expect(pageForShortcut(key({ altKey: true, code: "Digit1", key: "¡" }))).toBe("library");
    expect(pageForShortcut(key({ altKey: true, code: "Digit2" }))).toBe("designer");
    expect(pageForShortcut(key({ altKey: true, code: "Digit3" }))).toBe("print");
    expect(pageForShortcut(key({ altKey: true, code: "Digit4" }))).toBe("production");
  });

  it("ignores digits without Alt, and Alt with another modifier", () => {
    expect(pageForShortcut(key({ code: "Digit2" }))).toBeNull();
    expect(pageForShortcut(key({ altKey: true, ctrlKey: true, code: "Digit2" }))).toBeNull();
    expect(pageForShortcut(key({ altKey: true, metaKey: true, code: "Digit2" }))).toBeNull();
    expect(pageForShortcut(key({ altKey: true, shiftKey: true, code: "Digit2" }))).toBeNull();
  });

  it("ignores keys that are not a page shortcut, including Alt+5 now there are four destinations", () => {
    expect(pageForShortcut(key({ altKey: true, code: "Digit5" }))).toBeNull();
    expect(pageForShortcut(key({ altKey: true, code: "Digit6" }))).toBeNull();
    expect(pageForShortcut(key({ altKey: true, code: "KeyA" }))).toBeNull();
    expect(pageForShortcut(null)).toBeNull();
  });

  it("covers exactly the four destinations the app can show by shortcut", () => {
    expect(Object.values(SHORTCUT_PAGES).sort()).toEqual(["designer", "library", "print", "production"]);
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
  it("gives the Alt hint for a destination, and null for a page without one", () => {
    expect(shortcutHint("designer")).toBe("Alt+2");
    expect(shortcutHint("production")).toBe("Alt+4");
    expect(shortcutHint("import")).toBeNull();
    expect(shortcutHint(PRINT_SECTIONS.JOB_HISTORY)).toBeNull();
  });

  it("uses distinct ids for the two print sections the deep links can open", () => {
    expect(PRINT_SECTIONS.JOB_HISTORY).toBe("job-history");
    expect(PRINT_SECTIONS.SCAN_CHECK).toBe("scan-check");
  });
});

describe("the Print Queue tabs", () => {
  it("lists Queue, Job history and Verify in that order", () => {
    expect(PRINT_TABS.map((tab) => tab.label)).toEqual(["Queue", "Job history", "Verify"]);
  });

  it("opens the tab that shows a deep-link section, and the Queue tab for none", () => {
    expect(printTabForSection(PRINT_SECTIONS.JOB_HISTORY)).toBe("history");
    expect(printTabForSection(PRINT_SECTIONS.SCAN_CHECK)).toBe("verify");
    expect(printTabForSection(null)).toBe("queue");
    expect(printTabForSection(undefined)).toBe("queue");
    expect(printTabForSection("no-such-section")).toBe("queue");
  });
});

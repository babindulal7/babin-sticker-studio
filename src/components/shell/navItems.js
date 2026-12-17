import { Boxes, History, LayoutDashboard, Palette, Printer, ScanLine, UploadCloud } from "lucide-react";
import { PRINT_SECTIONS, shortcutHint } from "../../utils/navigation.js";

// The seven destinations (DESIGN_PLAN C2), in the order they appear in the sidebar, the rail and the DOM.
// Plain data: the shell turns it into buttons.
//   id       the page id, or a print-page section id (Job history, Verify) when `section` is set
//   label    the visible text AND the accessible name (the count never goes into the name)
//   shortLabel  the visible text on the phone bottom bar, where `label` would be cut off (the name stays `label`)
//   icon     a lucide component
//   title    tooltip text; defaults to the label (the Alt+N hint is appended by navTitle)
//   child    drawn indented under Print Queue on the sidebar
//   bar      false: not a tab on the phone bottom bar, listed in the More sheet instead
//   section  opens the print page with that section expanded instead of switching page
//   count    which count badge it carries ("library" or "print"), see the counts the shell is given
//   tone     "brand" draws the badge in brand red
export const NAV_ITEMS = Object.freeze([
  { id: "library", label: "Library", icon: Boxes, count: "library" },
  { id: "designer", label: "Designer", icon: Palette },
  { id: "print", label: "Print Queue", shortLabel: "Print", icon: Printer, count: "print", tone: "brand" },
  {
    id: PRINT_SECTIONS.JOB_HISTORY,
    label: "Job history",
    icon: History,
    title: "Job history on the print page (Print Queue)",
    child: true,
    section: true,
    bar: false,
  },
  {
    id: PRINT_SECTIONS.SCAN_CHECK,
    label: "Verify",
    icon: ScanLine,
    title: "Scan check after printing (Print Queue)",
    child: true,
    section: true,
  },
  { id: "import", label: "Import", icon: UploadCloud, bar: false },
  { id: "production", label: "Production", icon: LayoutDashboard, bar: false },
]);

/** The destinations the phone bar lists in its More sheet. */
export const MORE_ITEMS = Object.freeze(NAV_ITEMS.filter((item) => item.bar === false));

/** The header tooltip: the entry's own description, plus its keyboard shortcut when it has one. */
export function navTitle(item) {
  const hint = shortcutHint(item.id);
  const base = item.title || item.label;
  return hint ? `${base} (${hint})` : base;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export const PAGE_TITLES = Object.freeze({
  library: "Library",
  designer: "Designer",
  print: "Print Queue",
  import: "Import",
  production: "Production",
});

/**
 * The page header's title and one-line subtitle. Pure, from state the app already has.
 * @param {string} page
 * @param {{ itemCount?: number, queuedLabels?: number, queueEntries?: number, designerItemName?: string }} [ctx]
 */
export function pageHeading(page, ctx = {}) {
  const { itemCount = 0, queuedLabels = 0, queueEntries = 0, designerItemName = "" } = ctx;
  const title = PAGE_TITLES[page] || "Sticker Studio";
  switch (page) {
    case "library":
      return { title, subtitle: plural(itemCount, "item", "items") };
    case "designer":
      return { title, subtitle: designerItemName || "Choose equipment in the Library" };
    case "print":
      return {
        title,
        subtitle:
          queuedLabels > 0
            ? `${plural(queuedLabels, "label", "labels")} in ${plural(queueEntries, "entry", "entries")}`
            : "Nothing queued",
      };
    case "import":
      return { title, subtitle: "Spreadsheet, OS unit labels or label catalog" };
    case "production":
      return { title, subtitle: "Verify, dimensions, costs, placement and layout" };
    default:
      return { title, subtitle: "" };
  }
}

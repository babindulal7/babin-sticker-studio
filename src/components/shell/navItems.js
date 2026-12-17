import { Boxes, LayoutDashboard, Palette, Printer } from "lucide-react";
import { shortcutHint } from "../../utils/navigation.js";

// The four top-level destinations, in the order they appear in the sidebar, the rail, the phone bar and the DOM.
// Plain data: the shell turns it into buttons. Import is an action on the Library page, and Job history and Verify
// are tabs of the Print Queue page, so none of them is an entry here.
//   id       the page id
//   label    the visible text AND the accessible name (the count never goes into the name)
//   shortLabel  the visible text on the phone bottom bar, where `label` would be cut off (the name stays `label`)
//   icon     a lucide component
//   title    tooltip text; defaults to the label (the Alt+N hint is appended by navTitle)
//   count    which count badge it carries ("library" or "print"), see the counts the shell is given
//   tone     "brand" draws the badge in brand red
export const NAV_ITEMS = Object.freeze([
  { id: "library", label: "Library", icon: Boxes, count: "library" },
  { id: "designer", label: "Designer", icon: Palette },
  { id: "print", label: "Print Queue", shortLabel: "Print", icon: Printer, count: "print", tone: "brand" },
  { id: "production", label: "Production", icon: LayoutDashboard },
]);

/** The menu entry a page belongs to. Import is opened from the Library, so it keeps Library marked. */
export function menuPage(page) {
  return page === "import" ? "library" : page;
}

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

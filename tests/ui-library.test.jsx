// Render and source checks for the Library restyle (DESIGN_PLAN D1). Interactive behaviour (selection,
// dialogs, focus) is covered in tests-e2e/ui-library.spec.js, because this suite runs without a DOM.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { LibraryView } from "../src/components/library/LibraryView.jsx";
import { ItemModal, parseQuantity, quantityNeedsWarning } from "../src/components/library/ItemModal.jsx";
import { QuickSearchModal } from "../src/components/common/QuickSearchModal.jsx";

const html = (node) => renderToStaticMarkup(node);
const source = (relative) => readFileSync(new URL(relative, import.meta.url), "utf8");

// Synthetic fixtures only (no real people or records).
const ITEMS = [
  { id: "t-1", name: "Synthetic camera body", sku: "TEST-CAM-01", category: "Camera", quantity: 1, isPrinted: true },
  { id: "t-2", name: "Synthetic lens", sku: "TEST-LENS-01", category: "Lens", quantity: 2, isPrinted: false },
  {
    id: "t-3",
    name: "Synthetic cable",
    sku: "TEST-CAB-01",
    category: "Accessories",
    quantity: 1,
    isPrinted: true,
    needsReprint: true,
  },
];

const noop = () => {};

function libraryProps(overrides = {}) {
  return {
    items: ITEMS,
    setItems: noop,
    onOpenDesigner: noop,
    onOpenDesignerBatch: noop,
    onAddToQueue: () => 1,
    showToast: noop,
    isPhone: false,
    onOpenPrintQueue: noop,
    loaded: true,
    queuedKeys: new Set(),
    ...overrides,
  };
}

describe("LibraryView: table", () => {
  it("renders one table row per item, each carrying its SKU", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    const body = out.slice(out.indexOf("<tbody"), out.indexOf("</tbody>"));
    expect(body.match(/<tr[ >]/g)).toHaveLength(ITEMS.length);
    for (const item of ITEMS) expect(body).toContain(item.sku);
  });

  it("names the table, its columns and the select-all control", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toContain("<caption");
    expect(out.match(/<th scope="col"/g)?.length).toBeGreaterThanOrEqual(6);
    expect(out).toContain("Select all 3 shown");
    expect(out).toContain("Select Synthetic camera body");
  });

  it("uses the status chip words, each with an icon", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toContain("Printed");
    expect(out).toContain("Not printed");
    expect(out).toContain("Needs reprint");
    expect(out).toMatch(/ui-status--amber[^>]*>(?:(?!<\/span>).)*<svg/s);
  });

  it("shows In queue for queued items and disables their add button with the word Added", () => {
    const out = html(<LibraryView {...libraryProps({ queuedKeys: new Set(["t-2"]) })} />);
    expect(out).toContain("In queue");
    expect(out).toContain("Added");
    expect(out).toContain("Add to queue");
  });

  it("keeps the queue, add and design hooks the e2e suite uses", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out.match(/data-testid="queue-item"/g)).toHaveLength(ITEMS.length);
    expect(out.match(/data-testid="add-item"/g)).toHaveLength(1);
    expect(out).toContain("Design");
    expect(out).toContain("Edit Synthetic lens");
  });

  it("never mounts an alert region and never renders a nav", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).not.toContain('role="alert"');
    expect(out).not.toContain("<nav");
  });

  it("keeps the search a plain text input (the navigation spec finds it as a textbox)", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toContain('type="text"');
    expect(out).toContain('aria-label="Search library"');
    expect(out).not.toContain('type="search"');
  });

  it("offers Export and a More menu in the header, not as loose buttons", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toContain("Export");
    expect(out).toContain('aria-haspopup="menu"');
    expect(out).not.toContain("Export Excel");
    expect(out).not.toContain("Export CSV");
  });

  it("shows the category chips as the only category filter, with a count on every chip", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toContain('role="group"');
    expect(out).toContain('aria-label="Filter by category"');
    expect(out).not.toContain('aria-label="Category"');
    // The only select in the filter card sorts the rows; it is not a category filter.
    expect(out.match(/<select\b/g)).toHaveLength(1);
    expect(out).toContain(">Sort by</label>");
    expect(out).toContain('>All<span class="ui-n" aria-hidden="true">3</span>');
    expect(out).toContain('>Lens<span class="ui-n" aria-hidden="true">1</span>');
  });

  it("lets the category chips wrap onto more rows, from a class rather than inline style", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toContain('class="lib-cats" role="group" aria-label="Filter by category"');
    expect(out).not.toMatch(/<div class="lib-cats"[^>]*style=/);
    const css = source("../src/config/css/library.js");
    expect(css).toMatch(/\.lib-cats\{[^}]*flex-wrap:wrap/);
  });
});

describe("LibraryView: collapsible filter card", () => {
  it("opens the card by default, with a header that controls its body", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toContain('data-filters="open"');
    expect(out).toContain('aria-expanded="true"');
    expect(out).toContain('aria-controls="library-filter-body"');
    expect(out).toMatch(/<div id="library-filter-body" class="lib-filter-body">/);
    expect(out).not.toMatch(/id="library-filter-body"[^>]*hidden/);
  });

  it("puts the header at the top of the filter column, with the controls in the body below it", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    const controls = out.indexOf('data-testid="library-controls"');
    const header = out.indexOf('class="lib-filter-toggle"');
    const body = out.indexOf('id="library-filter-body"');
    expect(header).toBeGreaterThan(controls);
    expect(body).toBeGreaterThan(header);
    expect(out.indexOf('aria-label="Search library"')).toBeGreaterThan(body);
    expect(out.indexOf('aria-label="Filter by category"')).toBeGreaterThan(body);
  });

  it("names the card by its title and says how it is styled when folded", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toMatch(/<span class="lib-filter-title">Filters<\/span>/);
    const css = source("../src/config/css/library.js");
    expect(css).toMatch(/\.lib-filter-body\[hidden\]\{display:none\}/);
    expect(css).toMatch(
      /\.lib-filter-toggle\[aria-expanded="false"\] \.lib-filter-chevron\{transform:rotate\(-90deg\)/
    );
  });

  it("folds to a narrow rail on the left on tablet and desktop, and keeps the header-only fold on phones", () => {
    const css = source("../src/config/css/library.js");
    expect(css).toMatch(/@media\(min-width:768px\)\{\s*\.lib\[data-filters="collapsed"\]\{grid-template-columns:60px/);
    // The title stays for screen readers only, so the toggle keeps its name as a narrow rail.
    expect(css).toMatch(/\.lib\[data-filters="collapsed"\] \.lib-filter-title\{position:absolute;width:1px/);
    expect(css).toMatch(/@media\(max-width:767px\)\{\s*\.lib-filter-desk-icon\{display:none\}/);
  });

  it("uses the side-panel icon on desktop and the chevron on phones, and keeps both in the header", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toContain("lib-filter-desk-icon");
    expect(out).toContain("lib-filter-chevron");
    expect(out).toContain('title="Hide filters"');
  });
});

describe("LibraryView: sort by", () => {
  it("offers the sort choices in the filter card, with Library order selected by default", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toContain('<option value="library" selected="">Library order</option>');
    expect(out).toContain('<option value="name-asc">Name A–Z</option>');
    expect(out).toContain('<option value="units-desc">Units, most first</option>');
    expect(out.indexOf("Sort by")).toBeGreaterThan(out.indexOf('aria-label="Filter by category"'));
  });
});

describe("LibraryView: two-column layout", () => {
  it("puts the filters in a left column and the count, table and bulk bar in a right column", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    const controls = out.indexOf('data-testid="library-controls"');
    const content = out.indexOf('data-testid="library-content"');
    expect(controls).toBeGreaterThan(-1);
    expect(content).toBeGreaterThan(controls);
    // The search, state tabs and category chips are in the left column; the table is in the right one.
    const left = out.slice(controls, content);
    expect(left).toContain('aria-label="Search library"');
    expect(left).toContain('aria-label="Filter by category"');
    expect(left).toContain('aria-label="Print state"');
    const right = out.slice(content);
    expect(right).toContain("<table");
    expect(right).toContain('data-testid="add-item"');
  });

  it("uses the exact search placeholder in the left column", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toContain('placeholder="Search equipment by SKU or name..."');
    expect(out).not.toContain("Search name, SKU or category");
    const controls = out.indexOf('data-testid="library-controls"');
    expect(out.indexOf('placeholder="Search equipment by SKU or name..."')).toBeGreaterThan(controls);
  });

  it("sets the two columns in the library stylesheet, with no 900 or 640 px breakpoints", () => {
    const css = source("../src/config/css/library.js");
    expect(css).toMatch(/\.lib\{display:grid;grid-template-columns:240px minmax\(0,1fr\)/);
    expect(css).toMatch(/@media\(min-width:1280px\)\{\s*\.lib\{grid-template-columns:260px/);
    expect(css).toMatch(
      /@media\(max-width:767px\)\{\s*\.lib\{grid-template-columns:minmax\(0,1fr\);grid-template-rows:auto/
    );
    expect(css).not.toMatch(/max-width:(900|640)px/);
    expect(css).not.toMatch(/\.lib-cat\{/);
  });
});

describe("LibraryView: loading and empty states", () => {
  it("renders loading placeholders, not rows, until the library has loaded", () => {
    const out = html(<LibraryView {...libraryProps({ loaded: false, items: [] })} />);
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain("Loading");
    expect(out).not.toContain("<table");
  });

  it("explains an empty library and offers Add item and the import", () => {
    const out = html(<LibraryView {...libraryProps({ items: [], onOpenImport: noop })} />);
    expect(out).toContain("No items yet.");
    expect(out).toContain("Import a spreadsheet");
    expect(out).toContain('role="status"');
    expect(out).not.toContain("<table");
  });

  it("does not offer the import when no handler is passed", () => {
    const out = html(<LibraryView {...libraryProps({ items: [] })} />);
    expect(out).toContain("No items yet.");
    expect(out).not.toContain("Import a spreadsheet");
  });

  it("has a no-match state with Clear filters (server rendering cannot type a query, so this checks the source)", () => {
    const out = html(<LibraryView {...libraryProps({ items: ITEMS, loaded: true })} />);
    expect(out).not.toContain("No items yet.");
    const text = source("../src/components/library/LibraryView.jsx");
    expect(text).toContain("No items match");
    expect(text).toContain("Clear filters");
  });

  it("uses phone cards instead of the table below 768 px", () => {
    const out = html(<LibraryView {...libraryProps({ isPhone: true })} />);
    expect(out).not.toContain("<table");
    expect(out).toContain("ui-rowcard");
    expect(out).toContain("TEST-LENS-01");
  });
});

describe("ItemModal", () => {
  it("opens as a dialog with the Save Item action and the e2e hooks", () => {
    const out = html(<ItemModal isOpen onClose={noop} item={null} onSave={noop} />);
    expect(out).toContain('role="dialog"');
    expect(out).toContain('aria-modal="true"');
    expect(out).toContain("Save Item");
    expect(out).toContain('data-testid="item-name-input"');
    expect(out).toContain('data-testid="item-sku-input"');
  });

  it("starts the SKU from the category with the example as a placeholder", () => {
    const out = html(<ItemModal isOpen onClose={noop} item={null} onSave={noop} />);
    expect(out).toContain('placeholder="CAM-FX3-01"');
    expect(out).toContain('value="CAM-001"');
    expect(out).not.toMatch(/value="ITEM-/);
  });

  it("keeps each label text exact, with Required outside the label", () => {
    const out = html(<ItemModal isOpen onClose={noop} item={null} onSave={noop} />);
    expect(out).toMatch(/<label[^>]*>Equipment name<\/label>/);
    expect(out).toMatch(/<label[^>]*>SKU code<\/label>/);
    expect(out).toContain('class="ui-req"');
    expect(out).not.toMatch(/<label[^>]*>[^<]*Required/);
  });

  it("shows the suggested size as read-only help text, not an input", () => {
    const out = html(<ItemModal isOpen onClose={noop} item={null} onSave={noop} />);
    expect(out).toContain("Suggested sticker size:");
    expect(out).not.toContain("Suggested Sticker Size</span>");
  });

  it("shows no quantity warning for a normal quantity", () => {
    const out = html(<ItemModal isOpen onClose={noop} item={null} onSave={noop} />);
    expect(out).not.toContain("Quantity was blank or 0.");
  });

  it("shows a non-blocking status warning when the saved quantity is zero", () => {
    const item = { ...ITEMS[0], quantity: 0 };
    const out = html(<ItemModal isOpen onClose={noop} item={item} onSave={noop} />);
    expect(out).toMatch(/role="status"[^>]*>(?:(?!<\/div>).)*Quantity was blank or 0\. It will be saved as 1\./s);
    expect(out).not.toContain("Quantity must be 1 or more.");
  });

  it("groups the printed-label fields under a card, closed for a new item", () => {
    const out = html(<ItemModal isOpen onClose={noop} item={null} onSave={noop} />);
    expect(out).toMatch(/<details[^>]*class="ui-card lib-details"/);
    expect(out).toContain("Label content");
    expect(out).not.toMatch(/<details[^>]*open/);
  });

  it("opens the label-content group when the item already has label text", () => {
    const item = { ...ITEMS[0], cableLength: "10 m" };
    const out = html(<ItemModal isOpen onClose={noop} item={item} onSave={noop} />);
    expect(out).toMatch(/<details[^>]* open/);
    expect(out).toContain("Edit equipment item");
  });
});

describe("parseQuantity", () => {
  it("accepts whole numbers of 1 or more", () => {
    expect(parseQuantity("1")).toBe(1);
    expect(parseQuantity(" 15 ")).toBe(15);
    expect(parseQuantity(3)).toBe(3);
  });

  it("saves a blank or zero quantity as 1, and flags it for the warning (never a silent 1)", () => {
    for (const draft of ["", "  ", "0", "00", undefined, null]) {
      expect(quantityNeedsWarning(draft), String(draft)).toBe(true);
      expect(parseQuantity(draft), String(draft)).toBe(1);
    }
    for (const draft of ["1", " 15 ", 3]) {
      expect(quantityNeedsWarning(draft), String(draft)).toBe(false);
    }
  });

  it("still rejects decimals, negatives and words, which block saving", () => {
    for (const draft of ["-2", "2.5", "abc"]) {
      expect(parseQuantity(draft), String(draft)).toBeNull();
    }
  });
});

describe("QuickSearchModal", () => {
  const settings = {};

  it("renders nothing while closed", () => {
    expect(html(<QuickSearchModal isOpen={false} onClose={noop} items={ITEMS} />)).toBe("");
  });

  it("opens as a named dialog with the combobox the e2e suite focuses", () => {
    const out = html(<QuickSearchModal isOpen onClose={noop} items={ITEMS} settings={settings} />);
    expect(out).toContain('role="dialog"');
    expect(out).toContain('aria-label="Quick search"');
    expect(out).toContain('id="quick-search-input"');
    expect(out).toContain('role="combobox"');
  });

  it("keeps Design and Add out of the option rows, in a group beside them", () => {
    const out = html(<QuickSearchModal isOpen onClose={noop} items={ITEMS} settings={settings} />);
    expect(out).toContain('role="option"');
    expect(out).toContain('role="group"');
    expect(out).toContain('aria-label="Open Synthetic lens in Designer"');
    expect(out).toContain('aria-label="Add Synthetic lens to print queue"');
    // An option element closes before its action buttons start.
    const firstOption = out.slice(out.indexOf('role="option"'));
    expect(firstOption.indexOf("<button")).toBeGreaterThan(firstOption.indexOf('role="group"'));
  });

  it("states how to use it, with no shortcut that does not exist", () => {
    const out = html(<QuickSearchModal isOpen onClose={noop} items={ITEMS} settings={settings} />);
    expect(out).toContain("Enter adds to the queue. Esc closes.");
    expect(out).not.toContain("Ctrl+Enter");
  });

  it("explains a no-match result and offers the import when a handler is given", () => {
    const out = html(<QuickSearchModal isOpen onClose={noop} items={[]} settings={settings} onOpenImport={noop} />);
    expect(out).toContain("No inventory yet.");
    expect(out).toContain("Import items");
  });

  it("does not offer the import without a handler", () => {
    const out = html(<QuickSearchModal isOpen onClose={noop} items={[]} settings={settings} />);
    expect(out).not.toContain("Import items");
  });
});

describe("Library source guards", () => {
  const files = [
    "../src/components/library/LibraryView.jsx",
    "../src/components/library/ItemModal.jsx",
    "../src/components/common/QuickSearchModal.jsx",
  ];

  it("uses no native dialogs and no hard-coded hex or rgba colours", () => {
    for (const file of files) {
      const text = source(file);
      expect(text, file).not.toMatch(/window\.confirm|\balert\(/);
      expect(text, file).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
      expect(text, file).not.toMatch(/rgba\(/);
    }
  });

  it("has no inline outline removal and no inline colour on the library chrome", () => {
    for (const file of files) {
      expect(source(file), file).not.toMatch(/outline:\s*["']?none/);
      expect(source(file), file).not.toMatch(/color:\s*C\.white|background:\s*C\.red/);
    }
  });

  it("uses no text below 12 px in its own styles", () => {
    const css = source("../src/config/css/library.js");
    expect(css).not.toMatch(/font-size:\s*(9|10|11)px/);
  });

  it("does not use the word customer in the library UI", () => {
    for (const file of files) {
      expect(source(file).toLowerCase(), file).not.toContain("customer");
    }
  });
});

// Render and source checks for the Library restyle (DESIGN_PLAN D1). Interactive behaviour (selection,
// dialogs, focus) is covered in tests-e2e/ui-library.spec.js, because this suite runs without a DOM.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { LibraryView, cycleSort, sortItems } from "../src/components/library/LibraryView.jsx";
import {
  ItemModal,
  parseQuantity,
  permanentQrLink,
  quantityNeedsWarning,
  quantityProblem,
} from "../src/components/library/ItemModal.jsx";
import { QR_RESOLVER_STATUS } from "../src/utils/qrIdentity.js";
import { LIBRARY_CSS } from "../src/config/css/library.js";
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

  it("shows In queue for queued items without disabling repeat add-to-queue", () => {
    const out = html(<LibraryView {...libraryProps({ queuedKeys: new Set(["t-2"]) })} />);
    expect(out).toContain("In queue");
    expect(out).toContain("Added");
    expect(out).toContain("Add to queue");
    const queuedBtn = out.match(/<button[^>]*data-testid="queue-item"[^>]*>Added<\/button>/)?.[0] || "";
    expect(queuedBtn).not.toContain("disabled");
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
    expect(out.match(/<select\b/g)).toHaveLength(2);
    expect(out).toContain("Row density");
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
    expect(out).toContain('placeholder="SKU or name"');
    expect(out).not.toContain("Search name, SKU or category");
    const controls = out.indexOf('data-testid="library-controls"');
    expect(out.indexOf('placeholder="SKU or name"')).toBeGreaterThan(controls);
  });

  it("sets the two columns in the library stylesheet, with no 900 or 640 px breakpoints", () => {
    const css = source("../src/config/css/library.js");
    expect(css).toMatch(/\.lib\{display:grid;grid-template-columns:240px minmax\(0,1fr\)/);
    // The desktop filter column is Skin's filter dock (244 px), taken from the pinned Skin reference.
    expect(LIBRARY_CSS).toMatch(/@media\(min-width:1280px\)\{\s*\.lib\{grid-template-columns:244px minmax\(0,1fr\)/);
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
  it("shows an editable saved product URL outside the collapsed label content", () => {
    const item = { ...ITEMS[0], qr_url: "https://babinrentals.com/products/synthetic-camera" };
    const out = html(<ItemModal isOpen onClose={noop} item={item} onSave={noop} />);
    const field = out.match(/<input[^>]*data-testid="item-product-url"[^>]*>/)?.[0];
    expect(field).toContain(item.qr_url);
    expect(field).not.toMatch(/readonly|disabled/i);
    expect(out.indexOf('data-testid="item-product-url"')).toBeLessThan(out.indexOf("<details"));
  });

  it("shows the permanent link on the saved QR address and route", () => {
    const item = { ...ITEMS[0], qrToken: "7Kp4mN9xQ2aB" };
    const settings = { qrBaseUrl: "https://example.test", qrRoutePrefix: "/t/" };
    const out = html(<ItemModal isOpen onClose={noop} item={item} settings={settings} onSave={noop} />);
    expect(out).toContain('value="https://example.test/t/7Kp4mN9xQ2aB"');
  });

  it("builds the permanent link from the saved QR address, route and resolver mode", () => {
    const token = "7Kp4mN9xQ2aB";
    expect(permanentQrLink(token, { qrBaseUrl: "https://example.test", qrRoutePrefix: "/t/" })).toBe(
      "https://example.test/t/7Kp4mN9xQ2aB"
    );
    expect(permanentQrLink(token, null)).toBe("https://babinrentals.com/e/7Kp4mN9xQ2aB");
    // A localhost address is valid only on a staging resolver.
    expect(permanentQrLink(token, { qrBaseUrl: "http://localhost:5173" })).toBe("");
    expect(
      permanentQrLink(token, { qrBaseUrl: "http://localhost:5173", qrResolverStatus: QR_RESOLVER_STATUS.staging })
    ).toBe("http://localhost:5173/e/7Kp4mN9xQ2aB");
  });

  it("says so, and leaves the link blank, when the saved QR address is not valid", () => {
    const item = { ...ITEMS[0], qrToken: "7Kp4mN9xQ2aB" };
    const out = html(
      <ItemModal isOpen onClose={noop} item={item} settings={{ qrBaseUrl: "http://localhost:5173" }} onSave={noop} />
    );
    expect(out).toContain('data-testid="item-qr-url-readonly"');
    expect(out).toContain("The saved QR base address is not valid");
  });

  it("limits an item to 500 labels and says so", () => {
    expect(quantityProblem(500)).toBe("");
    expect(quantityProblem(501)).toMatch(/500 or fewer/);
    expect(quantityProblem(null)).toMatch(/whole number from 1 to 500/);
  });

  it("warns about unsafe product links without disabling the save action", () => {
    const item = { ...ITEMS[0], qr_url: "javascript:alert(1)" };
    const out = html(<ItemModal isOpen onClose={noop} item={item} onSave={noop} />);
    expect(out).toContain("Use a valid HTTPS product link.");
    expect(out).toMatch(/<button[^>]*form="lib-item-form"[^>]*>Save Item<\/button>/);
  });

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

describe("LibraryView: sortable columns", () => {
  it("makes SKU, Item, Category, Units and Status headings sort buttons, with aria-sort on each cell", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    for (const key of ["sku", "name", "category", "qty", "status"]) {
      expect(out, key).toContain(`data-testid="sort-${key}"`);
    }
    expect(out).toMatch(/<th[^>]*aria-sort="none"[^>]*><button[^>]*data-testid="sort-sku"/);
    expect(out).toMatch(/<th[^>]*aria-sort="none"[^>]*><button[^>]*data-testid="sort-status"/);
  });

  it("leaves the Sizes and Actions headings unsorted, with no aria-sort and no button", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toContain('<th scope="col" class="lib-col-sizes">');
    expect(out).toContain('<th scope="col" class="lib-col-actions">');
    expect(out).not.toMatch(/data-testid="sort-(sizes|actions)"/);
  });

  it("cycles a heading ascending, then descending, then back to the list's own order", () => {
    let sort = { key: null, dir: "asc" };
    sort = cycleSort(sort, "sku");
    expect(sort).toEqual({ key: "sku", dir: "asc" });
    sort = cycleSort(sort, "sku");
    expect(sort).toEqual({ key: "sku", dir: "desc" });
    sort = cycleSort(sort, "sku");
    expect(sort).toEqual({ key: null, dir: "asc" });
  });

  it("starts a different heading ascending when another column is clicked", () => {
    expect(cycleSort({ key: "sku", dir: "desc" }, "qty")).toEqual({ key: "qty", dir: "asc" });
  });

  it("sorts a copy of the list, not the list it is given", () => {
    const copy = [...ITEMS];
    sortItems(ITEMS, { key: "sku", dir: "desc" });
    expect(ITEMS).toEqual(copy);
  });

  it("keeps the list's own order when no column is chosen", () => {
    expect(sortItems(ITEMS, { key: null, dir: "asc" })).toBe(ITEMS);
  });

  it("sorts SKUs naturally, so 2 comes before 10, and reverses for descending", () => {
    const list = [
      { id: "a", sku: "CAM-FX3-10", name: "B", category: "Camera" },
      { id: "b", sku: "CAM-FX3-2", name: "A", category: "Camera" },
    ];
    expect(sortItems(list, { key: "sku", dir: "asc" }).map((i) => i.id)).toEqual(["b", "a"]);
    expect(sortItems(list, { key: "sku", dir: "desc" }).map((i) => i.id)).toEqual(["a", "b"]);
  });

  it("sorts quantity as a number, and keeps equal values in their order", () => {
    const list = [
      { id: "a", sku: "1", quantity: 10 },
      { id: "b", sku: "2", quantity: 2 },
      { id: "c", sku: "3", quantity: 2 },
    ];
    expect(sortItems(list, { key: "qty", dir: "asc" }).map((i) => i.id)).toEqual(["b", "c", "a"]);
    expect(sortItems(list, { key: "qty", dir: "desc" }).map((i) => i.id)).toEqual(["a", "b", "c"]);
  });

  it("sorts status as not printed, then printed, then needs reprint", () => {
    const list = [
      { id: "p", sku: "P", isPrinted: true },
      { id: "r", sku: "R", isPrinted: true, needsReprint: true },
      { id: "n", sku: "N", isPrinted: false },
    ];
    expect(sortItems(list, { key: "status", dir: "asc" }).map((i) => i.id)).toEqual(["n", "p", "r"]);
  });
});

describe("LibraryView: filter panel and category disclosure", () => {
  it("offers a filter card toggle on desktop, expanded and tied to the filter body", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toMatch(
      /<button[^>]*class="lib-filter-toggle"[^>]*aria-expanded="true"[^>]*aria-controls="library-filter-body"/
    );
    expect(out).toContain('aria-label="Hide filters"');
    expect(out).toContain('id="library-filter-body"');
    expect(out).not.toContain("Hide panel");
  });

  it("keeps the same filter card on phones, folded at first so the first card is on the first screen", () => {
    const out = html(<LibraryView {...libraryProps({ isPhone: true })} />);
    expect(out).toContain('aria-label="Show filters"');
    expect(out).toMatch(/id="library-filter-body"[^>]*hidden=""/);
    expect(out).not.toContain("Hide panel");
  });

  it("folds the filter column to a 60 px rail on desktop and tablets, with the 44 px toggle", () => {
    const css = source("../src/config/css/library.js");
    expect(css).toMatch(
      /@media\(min-width:768px\)\{[\s\S]*?\.lib\[data-filters-collapsed=true\]\{grid-template-columns:60px minmax\(0,1fr\)\}/
    );
    expect(css).toMatch(/\.lib-filter-toggle\{[^}]*min-height:44px/);
  });

  it("gives the Categories disclosure aria-expanded and the chip group it controls", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toMatch(
      /<button[^>]*data-testid="category-toggle"[^>]*aria-expanded="true"[^>]*aria-controls="library-category-chips"/
    );
    expect(out).toContain("Categories");
    expect(out).toContain('id="library-category-chips"');
    expect(out).not.toMatch(/id="library-category-chips"[^>]*hidden/);
    expect(out).toContain('class="lib-cats" role="group" aria-label="Filter by category"');
    expect(out).toContain('aria-pressed="false"');
  });

  it("folds the chip group with the hidden attribute, which the stylesheet lets win", () => {
    const css = source("../src/config/css/library.js");
    expect(css).toMatch(/\.lib-cats\[hidden\]\{display:none\}/);
    expect(css).toMatch(/\.lib-cat-toggle\{[^}]*min-height:var\(--hit\)/);
  });
});

describe("LibraryView: custom sizes", () => {
  const custom = "custom-rect-700-300-0";

  it("gives every row an Add custom size entry point, labelled with its SKU", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out.match(/data-testid="add-custom-size"/g)).toHaveLength(ITEMS.length);
    expect(out).toContain('aria-label="Add a custom size for TEST-LENS-01"');
  });

  it("offers no custom size on a Rental OS unit row, whose sizes the OS sets", () => {
    const osUnit = { id: "os-unit:1", sku: "OS-UNIT-1", name: "OS unit", category: "Camera", quantity: 1 };
    const out = html(<LibraryView {...libraryProps({ items: [osUnit] })} />);
    expect(out).not.toContain("Add a custom size for OS-UNIT-1");
  });

  it("offers no Edit control on a Rental OS unit row, so its metadata is changed only in the authoritative source", () => {
    const osUnit = { id: "os-unit:1", sku: "OS-UNIT-1", name: "OS unit", category: "Camera", quantity: 1 };
    const out = html(<LibraryView {...libraryProps({ items: [osUnit] })} />);
    expect(out).not.toContain('aria-label="Edit OS unit"');
    expect(out).not.toContain("Edit OS unit");
  });

  it("keeps the Edit control on an ordinary row", () => {
    const out = html(<LibraryView {...libraryProps({ items: [ITEMS[1]] })} />);
    expect(out).toContain(`aria-label="Edit ${ITEMS[1].name}"`);
  });

  it("shows a stored custom size as a labelled chip with its Edit and Remove controls, without throwing", () => {
    const rows = [{ ...ITEMS[1], preferredStickerSizes: [custom, "t3"] }];
    const out = html(<LibraryView {...libraryProps({ items: rows })} />);
    expect(out).toContain("Custom 70×30");
    expect(out).toContain('aria-label="Custom label for TEST-LENS-01"');
    expect(out).toContain('aria-label="Edit custom 70 x 30 mm for TEST-LENS-01"');
    expect(out).toContain('aria-label="Remove custom 70 x 30 mm for TEST-LENS-01"');
  });

  it("shows a stored custom size on a phone card without throwing", () => {
    const rows = [{ ...ITEMS[1], preferredStickerSizes: [custom] }];
    const out = html(<LibraryView {...libraryProps({ items: rows, isPhone: true })} />);
    expect(out).toContain("Custom label · 70 x 30 mm");
    expect(out).toContain('aria-label="Custom label for TEST-LENS-01"');
  });

  it("skips ids it cannot resolve, and keeps the row and its valid sizes", () => {
    const rows = [{ ...ITEMS[1], preferredStickerSizes: ["custom-rect-bad", "custom-cable-980-150-0", "t9z", custom] }];
    for (const isPhone of [false, true]) {
      const out = html(<LibraryView {...libraryProps({ items: rows, isPhone })} />);
      expect(out, String(isPhone)).toContain("TEST-LENS-01");
      expect(out, String(isPhone)).toContain("Custom");
      expect(out, String(isPhone)).not.toContain("custom-rect-bad");
    }
  });

  it("falls back to the suggested size when every stored id is unresolvable", () => {
    const rows = [{ ...ITEMS[1], preferredStickerSizes: ["custom-cable-980-150-0", "t9z"] }];
    const out = html(<LibraryView {...libraryProps({ items: rows })} />);
    expect(out).toContain('aria-label="Sticker sizes for TEST-LENS-01"');
    expect(out).not.toContain("Custom label for TEST-LENS-01");
  });

  it("keeps the queue guard: a batch with a custom size is refused with the preview-only message", () => {
    const text = source("../src/components/library/LibraryView.jsx");
    expect(text).toContain("Custom sizes are preview-only for now. Remove them from the row to queue it.");
    expect(text).toMatch(/if \(rows\.some\(hasCustomSize\)\)/);
    expect(text).toMatch(/const handleQueueOne = \(item\) => \{\s*if \(hasCustomSize\(item\)\)/);
  });

  it("uses the shape labels for round, square and oval sizes, with their outline glyphs", () => {
    const out = html(<LibraryView {...libraryProps()} />);
    expect(out).toContain("Round 30");
    expect(out).toContain("Square 40");
    expect(out).toContain("Oval 51×25");
    expect(out).toContain('class="lib-shape-glyph"');
    expect(out).toMatch(/<circle /);
    expect(out).toMatch(/<ellipse /);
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

describe("custom row preview sizes", () => {
  it("renders a custom-only row on desktop and phone without dereferencing a standard template", () => {
    const items = [{ ...ITEMS[0], preferredStickerSizes: ["custom-rect-700-300-0"] }];
    for (const isPhone of [false, true]) {
      const out = html(<LibraryView {...libraryProps({ items, isPhone })} />);
      expect(out).toContain("Custom 70×30");
      expect(out).toContain("Add a custom size for TEST-CAM-01");
      expect(out).toContain("Remove custom 70 x 30 mm for TEST-CAM-01");
    }
  });
});

describe("size group focus target", () => {
  it("gives each row's size group an id and a tabindex, so focus can move there when a chip leaves", () => {
    const out = html(<LibraryView {...libraryProps({ items: [ITEMS[1]] })} />);
    expect(out).toMatch(/<div[^>]*role="group"[^>]*id="lib-sizes-[^"]+"[^>]*tabindex="-1"/);
  });
});

describe("sorting by category", () => {
  it("keeps names in order within a category, whichever way the column runs", () => {
    const list = [
      { id: "b", name: "Bravo", category: "Lens", sku: "X", quantity: 1 },
      { id: "a", name: "Alpha", category: "Lens", sku: "Y", quantity: 1 },
      { id: "c", name: "Cable", category: "Audio", sku: "Z", quantity: 1 },
    ];
    // Ascending: Audio, then Lens. Descending reverses the categories but not the names.
    expect(sortItems(list, { key: "category", dir: "asc" }).map((i) => i.id)).toEqual(["c", "a", "b"]);
    expect(sortItems(list, { key: "category", dir: "desc" }).map((i) => i.id)).toEqual(["a", "b", "c"]);
  });
});

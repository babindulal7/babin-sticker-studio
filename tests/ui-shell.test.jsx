// Static-markup checks for the app shell (DESIGN_PLAN C and F3.4). They pin the landmarks and names the browser
// tests find the navigation by, so a restyle cannot silently break them.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import App from "../BabinRentals-StickerApp.jsx";
import { AppShell, formatClock } from "../src/components/shell/AppShell.jsx";
import { MoreSheet } from "../src/components/shell/MoreSheet.jsx";
import { ToastRegion } from "../src/components/shell/ToastRegion.jsx";
import { MORE_ITEMS, NAV_ITEMS, navTitle, pageHeading } from "../src/components/shell/navItems.js";
import { APP_CSS } from "../src/config/theme.js";

const noop = () => {};
const LABELS = ["Library", "Designer", "Print Queue", "Job history", "Verify", "Import", "Production"];

function shell(props = {}) {
  return renderToStaticMarkup(
    <AppShell
      navMode="full"
      page="library"
      title="Library"
      subtitle="3 items"
      counts={{ library: 3, print: 0 }}
      brand={{ name: "Babin Rentals", logoSrc: "logo.png" }}
      theme="light"
      onToggleTheme={noop}
      onOpenSearch={noop}
      onOpenSettings={noop}
      onGoHome={noop}
      onNavigate={noop}
      onOpenSection={noop}
      moreOpen={false}
      onMoreOpenChange={noop}
      {...props}
    >
      <p>page body</p>
    </AppShell>
  );
}

const navMarkup = (html) => html.slice(html.indexOf("<nav"), html.indexOf("</nav>") + 6);

describe("AppShell landmarks", () => {
  it("has exactly one nav, with the brand button outside it", () => {
    const html = shell();
    expect(html.match(/<nav\b/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Main navigation"');
    expect(navMarkup(html)).not.toContain("Go to Library");
    expect(html).toContain('aria-label="Go to Library"');
  });

  it("names the seven destinations exactly, plus More", () => {
    const nav = navMarkup(shell());
    for (const label of LABELS) expect(nav, label).toContain(`aria-label="${label}"`);
    expect(nav.match(/<button\b/g)).toHaveLength(LABELS.length + 1);
    expect(nav).toContain("app-nav-more");
    expect(NAV_ITEMS.map((item) => item.label)).toEqual(LABELS);
  });

  it("marks only the current page with aria-current", () => {
    for (const page of ["library", "designer", "print", "import", "production"]) {
      const nav = navMarkup(shell({ page }));
      expect(nav.match(/aria-current="page"/g), page).toHaveLength(1);
    }
    // Job history and Verify open sections of the print page, so they never become current.
    expect(navMarkup(shell({ page: "print" }))).not.toMatch(/aria-label="Job history"[^>]*aria-current/);
    expect(navMarkup(shell({ page: "none" })).match(/aria-current/g)).toBeNull();
  });

  it("writes the layout mode and density to .app", () => {
    for (const navMode of ["full", "rail", "bar"]) {
      expect(shell({ navMode }), navMode).toContain(`class="app" data-nav="${navMode}"`);
    }
    expect(shell({ density: "floor" })).toContain('data-density="floor"');
  });

  it("has one focusable main labelled by the one h1, and a skip link to it", () => {
    const html = shell();
    expect(html.match(/<main\b/g)).toHaveLength(1);
    // tabindex is set when the page changes and by the skip link, so the first render has none.
    expect(html).toMatch(/<main id="main" aria-labelledby="page-title" class="app-main">/);
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain('id="page-title"');
    expect(html).toContain('href="#main"');
    expect(html).toContain("page body");
  });

  it("has the header tools with their existing names", () => {
    const html = shell();
    expect(html).toContain('aria-label="Quick Scan"');
    expect(html).toContain('aria-keyshortcuts="Control+/ Meta+/"');
    expect(html).toContain('aria-label="Switch to dark mode"');
    expect(shell({ theme: "dark" })).toContain('aria-label="Switch to light mode"');
    expect(html).toContain('aria-label="App Settings &amp; Branding"');
  });

  it("does not mount an alert unless it is given a banner", () => {
    expect(shell()).not.toContain('role="alert"');
    expect(shell({ banner: <div role="alert">Changes are not being saved</div> })).toContain("app-banner");
  });

  it("shows the Print Queue count in brand tone and hides zero counts", () => {
    const withQueue = navMarkup(shell({ counts: { library: 3, print: 12 } }));
    expect(withQueue).toContain('id="nav-count-print" class="app-nav-count" data-tone="brand">12<');
    expect(withQueue).toContain('aria-describedby="nav-count-print"');
    expect(withQueue).toContain('id="nav-count-library" class="app-nav-count">3<');
    expect(navMarkup(shell({ counts: { library: 0, print: 0 } }))).not.toContain("app-nav-count");
  });

  it("keeps the Alt+N hint in the tooltip of the five shortcut pages", () => {
    const nav = navMarkup(shell());
    expect(nav).toContain('title="Library (Alt+1)"');
    expect(nav).toContain('title="Production (Alt+5)"');
    expect(navTitle(NAV_ITEMS.find((item) => item.id === "job-history"))).toBe(
      "Job history on the print page (Print Queue)"
    );
  });

  it("shows the short Print label on the phone bar, and keeps the full name for assistive technology", () => {
    const bar = navMarkup(shell({ navMode: "bar" }));
    expect(bar).toContain('aria-label="Print Queue"');
    expect(bar).toContain('<span class="app-nav-label">Print</span>');
    expect(navMarkup(shell({ navMode: "full" }))).toContain('<span class="app-nav-label">Print Queue</span>');
  });

  it("lists Job history, Import and Production as the phone More items, and hides them on the bar", () => {
    expect(MORE_ITEMS.map((item) => item.label)).toEqual(["Job history", "Import", "Production"]);
    const nav = navMarkup(shell({ navMode: "bar" }));
    expect(nav.match(/data-bar="hide"/g)).toHaveLength(3);
  });

  it("shows the save status only once something has been saved, and a plain word on failure", () => {
    expect(shell()).not.toContain("save-status");
    expect(shell({ saveState: { status: "idle" } })).not.toContain("save-status");
    expect(shell({ saveState: { status: "saved", at: Date.now() } })).toMatch(/data-testid="save-status"[^>]*>.*Saved/);
    expect(shell({ saveState: { status: "error" } })).toContain("Not saved");
  });
});

describe("the collapsible sidebar", () => {
  it("has no collapse toggle unless the shell is given one (tablet and phone cannot collapse)", () => {
    expect(shell()).not.toContain("app-side-toggle");
  });

  it("puts the Collapse toggle in the sidebar footer, outside the navigation", () => {
    const html = shell({ onToggleNavCollapsed: noop });
    expect(html).toContain('<div class="app-side-foot">');
    expect(html).toMatch(/<button type="button" class="app-side-toggle" aria-label="Collapse sidebar"/);
    expect(html).toContain('<span class="app-side-foot-text">Collapse</span>');
    expect(navMarkup(html)).not.toContain("app-side-toggle");
  });

  it("offers Expand while the sidebar is collapsed to the rail", () => {
    const html = shell({ navMode: "rail", navCollapsed: true, onToggleNavCollapsed: noop });
    expect(html).toContain('data-desktop-collapsed="true"');
    expect(html).toContain('aria-label="Expand sidebar"');
    expect(html).toContain('<span class="app-side-foot-text">Expand</span>');
    expect(html).not.toContain('aria-label="Collapse sidebar"');
  });

  it("styles the footer toggle for the rail as well as the full sidebar", () => {
    expect(APP_CSS).toMatch(/\.app\[data-nav="rail"\] \.app-side-toggle\{/);
    expect(APP_CSS).toMatch(/\.app-side-foot\{[^}]*padding:8px;/);
  });
});

describe("the More sheet", () => {
  it("renders nothing while closed and a dialog (not a nav) while open", () => {
    const closed = renderToStaticMarkup(<MoreSheet isOpen={false} onClose={noop} page="library" onSelect={noop} />);
    expect(closed).toBe("");
    const open = renderToStaticMarkup(<MoreSheet isOpen onClose={noop} page="import" onSelect={noop} />);
    expect(open).toContain('role="dialog"');
    expect(open).not.toContain("<nav");
    for (const item of MORE_ITEMS) expect(open).toContain(item.label);
    expect(open.match(/aria-current="page"/g)).toHaveLength(1);
  });

  it("is mounted by the shell only as an open dialog, never as a second nav", () => {
    const html = shell({ navMode: "bar", moreOpen: true });
    expect(html.match(/<nav\b/g)).toHaveLength(1);
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-expanded="true"');
  });
});

describe("the toast region", () => {
  it("is an always-mounted polite status region, empty when there is no toast", () => {
    const empty = renderToStaticMarkup(<ToastRegion toast={null} onDismiss={noop} />);
    expect(empty).toContain('role="status"');
    expect(empty).toContain('aria-live="polite"');
    expect(empty).not.toContain("app-toast ");
  });

  it("styles a success and an error toast, and keeps the dismiss button", () => {
    const ok = renderToStaticMarkup(
      <ToastRegion toast={{ id: 1, message: "Saved it", type: "success" }} onDismiss={noop} />
    );
    expect(ok).toContain("app-toast-success");
    expect(ok).toContain("Saved it");
    expect(ok).toContain('aria-label="Dismiss notification"');
    const bad = renderToStaticMarkup(
      <ToastRegion toast={{ id: 2, message: "Nope", type: "error" }} onDismiss={noop} />
    );
    expect(bad).toContain("app-toast-error");
  });

  it("renders an action button only when the toast has one", () => {
    const action = { label: "Undo", onAction: noop };
    expect(
      renderToStaticMarkup(<ToastRegion toast={{ id: 3, message: "Removed", action }} onDismiss={noop} />)
    ).toContain(">Undo<");
    expect(renderToStaticMarkup(<ToastRegion toast={{ id: 4, message: "Removed" }} onDismiss={noop} />)).not.toContain(
      "app-toast-action"
    );
  });
});

describe("the toast styling", () => {
  // The toast sits bottom-centre over the content, and its body takes no clicks, so it never blocks the Print
  // button beneath it (smoke.spec "mixed sizes ..."). Only its own Dismiss and action buttons are live.
  it("is bottom-centre, with a body that takes no pointer events", () => {
    const css = APP_CSS;
    expect(css).toContain(".app-toast-region{position:fixed;left:var(--side-w);right:0;bottom:");
    expect(css).toContain("align-items:center;gap:8px;padding:0 24px;pointer-events:none}");
    expect(css).toMatch(/\.app-toast\{pointer-events:none;/);
    expect(css).toMatch(/\.app-toast-close\{pointer-events:auto;/);
    expect(css).toMatch(/\.app-toast-action\{pointer-events:auto;/);
  });
});

describe("page headings", () => {
  it("gives every page a title and a one-line subtitle", () => {
    expect(pageHeading("library", { itemCount: 24 })).toEqual({ title: "Library", subtitle: "24 items" });
    expect(pageHeading("library", { itemCount: 1 }).subtitle).toBe("1 item");
    expect(pageHeading("designer", { designerItemName: "Sony FX3" })).toEqual({
      title: "Designer",
      subtitle: "Sony FX3",
    });
    expect(pageHeading("designer").subtitle).toBe("Choose equipment in the Library");
    expect(pageHeading("print", { queuedLabels: 12, queueEntries: 3 })).toEqual({
      title: "Print Queue",
      subtitle: "12 labels in 3 entries",
    });
    expect(pageHeading("print", { queuedLabels: 1, queueEntries: 1 }).subtitle).toBe("1 label in 1 entry");
    expect(pageHeading("print").subtitle).toBe("Nothing queued");
    expect(pageHeading("import").title).toBe("Import");
    expect(pageHeading("production").title).toBe("Production");
  });

  it("never says customer", () => {
    for (const page of ["library", "designer", "print", "import", "production"]) {
      const { title, subtitle } = pageHeading(page, { itemCount: 2 });
      expect(`${title} ${subtitle}`.toLowerCase()).not.toContain("customer");
    }
  });
});

describe("formatClock", () => {
  it("formats a time and returns an empty string for none", () => {
    expect(formatClock(0)).toBe("");
    expect(formatClock(Date.UTC(2026, 11, 12, 8, 30))).toMatch(/\d/);
  });
});

describe("the whole app", () => {
  it("renders one nav, one main, the skip link and the stylesheet once", () => {
    const full = renderToStaticMarkup(<App />);
    expect(full.match(/<style>/g)).toHaveLength(1);
    // The markup after the stylesheet (the CSS itself is not what is being checked here).
    const html = full.slice(full.indexOf("</style>") + 8);
    expect(html.match(/<nav\b/g)).toHaveLength(1);
    expect(html.match(/<main\b/g)).toHaveLength(1);
    expect(html).toContain("Skip to main content");
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain("studio-header");
  });
});

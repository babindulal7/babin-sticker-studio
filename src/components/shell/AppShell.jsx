import React, { useState } from "react";
import {
  CheckCircle2,
  MoreHorizontal,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ScanLine,
  Settings as SettingsIcon,
  Sun,
} from "lucide-react";
import { Button, IconButton } from "../common/Button.jsx";
import { StatusChip } from "../common/StatusChip.jsx";
import { ICON_SIZE } from "../common/Icon.jsx";
import { MoreSheet } from "./MoreSheet.jsx";
import { MORE_ITEMS, NAV_ITEMS, navTitle } from "./navItems.js";

// The desktop sidebar's collapsed state is a UI preference (like the cutter mode on the Print page): it is kept in
// localStorage on its own, so it is read at once on start and a failed write never raises the save banner.
export const NAV_COLLAPSED_KEY = "babin_sticker_nav_collapsed";

/** The saved collapsed state; false for a new profile or when storage cannot be read. */
export function readNavCollapsed() {
  try {
    return globalThis.localStorage?.getItem(NAV_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

/** Remembers the collapsed state for the next visit. A failure only means the choice is not kept. */
export function writeNavCollapsed(collapsed) {
  try {
    globalThis.localStorage?.setItem(NAV_COLLAPSED_KEY, collapsed ? "true" : "false");
  } catch {
    /* preference only */
  }
}

/** "14:02" in the computer's own time zone, or "" when there is no time. */
export function formatClock(ms) {
  if (!ms) return "";
  try {
    return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

/** The save status the header shows: nothing before the first load, a gray "Saved 14:02", or a red "Not saved". */
function SaveStatus({ saveState }) {
  const status = saveState?.status;
  if (status === "error") {
    return (
      <StatusChip tone="red" className="app-save" data-testid="save-status">
        Not saved
      </StatusChip>
    );
  }
  if (status !== "saved") return null;
  const time = formatClock(saveState.at);
  return (
    <StatusChip tone="gray" icon={CheckCircle2} className="app-save" data-testid="save-status">
      {time ? `Saved ${time}` : "Saved"}
    </StatusChip>
  );
}

/**
 * The application shell (DESIGN_PLAN C): a labelled sidebar (>= 1280), an icon + label rail (768-1279) or a bottom
 * tab bar with a More sheet (< 768), the page header, and the <main> region the views fill.
 * It is presentational: all state lives in the App. The layout mode comes in as `navMode` and is written to
 * `data-nav`, and the shell CSS keys off that attribute only.
 *
 * Landmarks the browser tests rely on: exactly one <nav aria-label="Main navigation"> (the brand button and the
 * More sheet are outside it), one <main tabIndex={-1}> labelled by the page title.
 *
 * @param {Object} props
 * @param {"full"|"rail"|"bar"} props.navMode
 * @param {"floor"} [props.density]
 * @param {string} props.page current page id
 * @param {string} props.title
 * @param {string} [props.subtitle]
 * @param {{ library?: number, print?: number }} [props.counts] badge counts, hidden at 0
 * @param {{ name: string, logoSrc: string, custom?: boolean }} props.brand
 * @param {"light"|"dark"} props.theme
 * @param {() => void} props.onToggleTheme
 * @param {() => void} props.onOpenSearch
 * @param {() => void} props.onOpenSettings
 * @param {() => void} props.onGoHome the brand button
 * @param {(pageId: string) => void} props.onNavigate
 * @param {(sectionId: string) => void} props.onOpenSection Job history and Verify
 * @param {boolean} props.moreOpen
 * @param {(open: boolean) => void} props.onMoreOpenChange
 * @param {boolean} [props.navCollapsed] the desktop sidebar is collapsed to the icon rail
 * @param {() => void} [props.onToggleNavCollapsed] shows the collapse toggle in the sidebar footer; omit it where the
 *   sidebar cannot collapse (tablet and phone widths)
 * @param {{ status: "idle"|"saved"|"error", at?: number }} [props.saveState]
 * @param {React.ReactNode} [props.banner] shown between the header and the page (storage-save failure only)
 * @param {React.Ref<HTMLElement>} [props.mainRef]
 * @param {React.ReactNode} props.children the page
 * @param {React.ReactNode} [props.extras] dialogs, the toast region and offscreen staging (all out of flow)
 */
export function AppShell({
  navMode,
  density,
  page,
  title,
  subtitle,
  counts = {},
  brand,
  theme,
  onToggleTheme,
  onOpenSearch,
  onOpenSettings,
  onGoHome,
  onNavigate,
  onOpenSection,
  moreOpen,
  onMoreOpenChange,
  navCollapsed = false,
  onToggleNavCollapsed,
  saveState,
  banner,
  mainRef,
  children,
  extras,
}) {
  const [desktopCollapsed] = useState(readNavCollapsed);
  // The viewport already returns rail when a desktop collapse is requested.
  const desktop = navMode === "full" || (navMode === "rail" && Boolean(onToggleNavCollapsed));
  const collapsed = desktop && (onToggleNavCollapsed ? Boolean(navCollapsed) : desktopCollapsed);
  const displayNav = collapsed ? "rail" : navMode;
  const select = (item) => {
    onMoreOpenChange(false);
    if (item.section) onOpenSection(item.id);
    else onNavigate(item.id);
  };
  // The More button looks current when the page is one the bar does not list.
  const moreIsCurrent = MORE_ITEMS.some((item) => item.id === page);
  const themeLabel = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";

  return (
    <div
      className="app"
      data-nav={displayNav}
      data-density={density}
      data-desktop-collapsed={collapsed ? "true" : undefined}
    >
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          // The skip link needs the region focusable; a click on its content removes the attribute again.
          mainRef?.current?.setAttribute("tabindex", "-1");
          mainRef?.current?.focus();
        }}
      >
        Skip to main content
      </a>
      <aside className="app-side" aria-label="Sidebar">
        <button type="button" className="app-brand" aria-label="Go to Library" onClick={onGoHome}>
          <img className={`app-logo${brand.custom ? " app-logo--custom" : ""}`} src={brand.logoSrc} alt={brand.name} />
          <span className="app-brand-word">Sticker Studio</span>
        </button>
        <nav id="sticker-main-navigation" className="app-nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Glyph = item.icon;
            const count = item.count ? counts[item.count] || 0 : 0;
            const countId = `nav-count-${item.id}`;
            const visibleLabel = displayNav === "bar" && item.shortLabel ? item.shortLabel : item.label;
            return (
              <button
                key={item.id}
                type="button"
                className={`app-nav-item${item.child ? " app-nav-item--child" : ""}`}
                data-bar={item.bar === false ? "hide" : undefined}
                aria-label={item.label}
                title={navTitle(item)}
                aria-current={page === item.id ? "page" : undefined}
                aria-describedby={count > 0 ? countId : undefined}
                onClick={() => select(item)}
              >
                <Glyph size={ICON_SIZE.nav} strokeWidth={1.5} aria-hidden="true" focusable="false" />
                <span className="app-nav-label">{visibleLabel}</span>
                {count > 0 && (
                  <span id={countId} className="app-nav-count" data-tone={item.tone}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            className="app-nav-more"
            aria-label="More"
            title="More"
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            data-current={moreIsCurrent ? "true" : undefined}
            onClick={() => onMoreOpenChange(true)}
          >
            <MoreHorizontal size={ICON_SIZE.nav} strokeWidth={1.5} aria-hidden="true" focusable="false" />
            <span className="app-nav-label">More</span>
          </button>
        </nav>
        {onToggleNavCollapsed && (
          <div className="app-side-foot">
            <button
              type="button"
              className="app-side-toggle"
              aria-label={navCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={navCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={onToggleNavCollapsed}
            >
              {navCollapsed ? (
                <PanelLeftOpen size={ICON_SIZE.nav} strokeWidth={1.5} aria-hidden="true" focusable="false" />
              ) : (
                <PanelLeftClose size={ICON_SIZE.nav} strokeWidth={1.5} aria-hidden="true" focusable="false" />
              )}
              <span className="app-side-foot-text">{navCollapsed ? "Expand" : "Collapse"}</span>
            </button>
          </div>
        )}
      </aside>

      <div className="app-body">
        <header className="app-header">
          <div className="app-titles">
            <h1 id="page-title" className="app-title">
              {title}
            </h1>
            {subtitle && <p className="app-subtitle">{subtitle}</p>}
          </div>
          <div className="app-tools">
            <SaveStatus saveState={saveState} />
            <Button
              variant="selector"
              className="app-quickscan"
              ariaLabel="Quick Scan"
              aria-keyshortcuts="Control+/ Meta+/"
              title="Scan barcode or press Ctrl+/ to quickly find and print"
              onClick={onOpenSearch}
              leftIcon={<ScanLine size={ICON_SIZE.md + 2} />}
            >
              <span className="app-quickscan-label">Quick Scan</span>
              <kbd className="ui-kbd" aria-hidden="true">
                Ctrl+/
              </kbd>
            </Button>
            <IconButton ariaLabel={themeLabel} onClick={onToggleTheme}>
              {theme === "dark" ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </IconButton>
            <IconButton
              ariaLabel="App Settings & Branding"
              title="App Settings & Branding"
              aria-haspopup="dialog"
              onClick={onOpenSettings}
            >
              <SettingsIcon size={18} aria-hidden="true" />
            </IconButton>
          </div>
        </header>
        {banner && <div className="app-banner">{banner}</div>}
        <main
          id="main"
          ref={mainRef}
          aria-labelledby="page-title"
          className="app-main"
          // A click on plain content inside the region must not leave it focused: it does not scroll from the keyboard.
          onPointerDown={(e) => e.currentTarget.removeAttribute("tabindex")}
        >
          {children}
        </main>
      </div>

      <MoreSheet isOpen={moreOpen} onClose={() => onMoreOpenChange(false)} page={page} onSelect={select} />
      {extras}
    </div>
  );
}

export default AppShell;

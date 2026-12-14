// The desktop sidebar's collapsed state. A layout preference, not data: it is remembered in localStorage so the
// sidebar keeps its shape across launches. Every access is guarded. Where storage is missing or blocked (server
// rendering, tests, a locked-down profile) the sidebar simply starts expanded.
export const NAV_COLLAPSED_KEY = "bsa.ui.navCollapsed";

/** true when the user last collapsed the desktop sidebar. */
export function readNavCollapsed() {
  try {
    return window.localStorage.getItem(NAV_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

/** Remember the sidebar's collapsed state for the next launch. */
export function writeNavCollapsed(collapsed) {
  try {
    window.localStorage.setItem(NAV_COLLAPSED_KEY, collapsed ? "1" : "0");
  } catch {
    // Storage is blocked: the sidebar still collapses for this session.
  }
}

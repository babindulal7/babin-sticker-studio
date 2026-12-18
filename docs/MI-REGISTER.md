# MI-001 to MI-100 outcome register

Branch `claude/project-thread-t9c9wr`, merged with main at `1e87544`, checked on 2026-12-18.
Platform: Linux cloud container, Node 22. **No browser could be installed here** (the Playwright and Chromium
download hosts are blocked), so nothing in this register was looked at on screen, timed, or screenshotted.
Every status below comes from reading source and running unit tests. "Blocked" means the item needs the running
app (screenshots, timings, visual or keyboard walk-through) on the Mac runner or a desktop. A blocked item is not a
pass. Native Mac and Windows checks and physical printing were not done.

Status key: **Fixed** (changed on this branch, with the commit), **Satisfied** (source already does it; not a new
improvement), **Partly** (some of it is in place; the gap is named), **Open** (confirmed gap, not changed here),
**Blocked** (cannot be judged without the running app).

## Before the register: the six picked fixes

| Fix                                                   | Commit           | Evidence                                                                                                |
| ----------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------- |
| Saved Free Designs load back after restart            | be130ab          | tests/freeDesignStoreLoad.test.js fails 3/3 before, passes after                                        |
| 13 red browser checks on main                         | 9af6b3d          | Cause traced in source; **not run in a browser here**                                                   |
| Real Code 128 in Free Design, blank codes block queue | 6c098a4, 5df60af | tests/freeDesignCodes.test.js prints bars at 203 and 300 dpi and ZXing reads them back                  |
| Free Design print gaps (cut corners, sizes, row ids)  | e19054a          | tests/freeDesignPrintGaps.test.js                                                                       |
| CI compares a push against the pre-push main head     | ee7e5b1          | Workflow YAML parses; selection script run locally against HEAD~1 and HEAD~2; **not run on the runner** |
| Issue 93                                              | none             | Still open on GitHub; PRs 96 and 114 appear to cover it. Owner to close.                                |

## Shell and navigation

| ID     | Status            | Evidence and files                                                                                                                                                                                      |
| ------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MI-001 | Satisfied         | Four destinations in `src/components/shell/navItems.js`; Import, Job history and Verify are subtabs, not entries.                                                                                       |
| MI-002 | Blocked           | Needs on-screen comparison of header height and inset.                                                                                                                                                  |
| MI-003 | Satisfied         | `readNavCollapsed`/`writeNavCollapsed` in `src/components/shell/navCollapse.js`, used in `BabinRentals-StickerApp.jsx`.                                                                                 |
| MI-004 | **Fixed** 5f3610c | Designer reopened on Products after any page switch. `DesignerView` now reports its section (`onSectionChange`), the app passes it back. Free Designer's own subtab still resets to Canvas (Open, low). |
| MI-005 | Partly            | Library search, category and print state survive a page switch (`sessionStorage`, `LibraryView.jsx` ~254). Scroll position is not kept (Open, low).                                                     |
| MI-006 | Blocked           | Needs a walk-through of where actions sit.                                                                                                                                                              |
| MI-007 | Blocked           | Needs the minimum window size on screen.                                                                                                                                                                |
| MI-008 | Satisfied (n/a)   | No view is nested deeper than page and tab; no breadcrumbs are needed.                                                                                                                                  |
| MI-009 | Open              | Only Free Design canvas objects have resize handles; app panels have no resize handle or reset. Larger change, not done.                                                                                |
| MI-010 | Partly            | Page shortcuts skip text fields and open dialogs (`src/utils/navigation.js`); item editor and calibration ask before discarding. Free Designer now also ignores shortcuts behind dialogs (c36d12c).     |

## Tokens and visual system

| ID               | Status    | Evidence and files                                                                                                                    |
| ---------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| MI-011           | Blocked   | Skin repo not read in this session (read-only, separate authorization).                                                               |
| MI-012 to MI-016 | Blocked   | Spacing, type, colour, radius and icon consistency need screenshots in both themes.                                                   |
| MI-017           | Satisfied | Light-grey workspace kept separate from artwork (`docs/LIGHT-GREY-WORKSPACE.md`, smoke check fixed in 9af6b3d). Visual check Blocked. |
| MI-018           | Blocked   | Density without clipping needs screens; the library clipping found by CI was fixed in 9af6b3d.                                        |
| MI-019           | Blocked   | Needs a CSS duplication survey with visual regression; not attempted without screenshots.                                             |
| MI-020           | Open      | No token/component inventory doc exists yet; not written without a visual baseline.                                                   |

## Shared components

| ID             | Status            | Evidence and files                                                                                                                                                                                     |
| -------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| MI-021         | Satisfied         | `Button.jsx` variants primary, secondary, selector, ghost, danger.                                                                                                                                     |
| MI-022         | Partly            | Icon buttons take `aria-label` (32 in Free Designer); tooltips are uneven (9 `title`s). Needs a screen pass.                                                                                           |
| MI-023, MI-024 | Blocked           | Needs on-screen form review.                                                                                                                                                                           |
| MI-025         | Satisfied         | `Modal.jsx` traps focus and restores it to the opener on close.                                                                                                                                        |
| MI-026         | Satisfied         | `Modal.jsx` closes only the top-most dialog on Escape.                                                                                                                                                 |
| MI-027         | Partly            | Only the Library table sets `aria-sort`; queue sorting uses its own control.                                                                                                                           |
| MI-028         | Satisfied         | Shared `EmptyState` used in 9 places, including the Print Queue with next actions.                                                                                                                     |
| MI-029         | Satisfied         | Shared `Skeleton` with reduced-motion handling. Layout shift itself Blocked.                                                                                                                           |
| MI-030         | **Fixed** c36d12c | Toasts already use one success and one error slot (no stacking). Free Designer sent failures as success toasts that faded; refusals, import rejections and oversized pictures now use the error toast. |

## Library and import

| ID             | Status    | Evidence and files                                                                                                 |
| -------------- | --------- | ------------------------------------------------------------------------------------------------------------------ |
| MI-031         | Satisfied | Query kept across pages (see MI-005). Focus on return Blocked.                                                     |
| MI-032         | Satisfied | Selected count and Escape to clear (`LibraryView.jsx` ~478, ~590).                                                 |
| MI-033         | Blocked   | Needs the table on screen.                                                                                         |
| MI-034         | Partly    | Library layout choices persist (`src/utils/libraryLayout.js`); per-column visibility and widths are not a feature. |
| MI-035         | Blocked   | Needs a keyboard walk-through.                                                                                     |
| MI-036         | Satisfied | Previously printed shows as information (`labelLifecycle.js`, `PrintView.jsx`); not a blocker.                     |
| MI-037         | Partly    | Category icon issue 93 looks fixed by PRs 96 and 114; visual check Blocked.                                        |
| MI-038, MI-039 | Blocked   | Import preview exists (`ImportView.jsx`, `AdjustableImportTable.jsx`); behaviour needs a run.                      |
| MI-040         | Blocked   | Needs a walk-through.                                                                                              |

## Designer and canvas

| ID                             | Status                     | Evidence and files                                                                                                                                          |
| ------------------------------ | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MI-041                         | Blocked                    | Needs both designers on screen.                                                                                                                             |
| MI-042                         | Satisfied                  | `DEFAULT_FREE_SIZE_MM` is 40 x 40 (`src/utils/freeDesignDoc.js`).                                                                                           |
| MI-043, MI-044, MI-046, MI-048 | Blocked                    | Zoom, fit and status need the canvas on screen.                                                                                                             |
| MI-045                         | Satisfied                  | Grid and rulers are editor-only; `renderDesignToSvgString` never draws them.                                                                                |
| MI-047                         | Blocked                    | Needs a walk-through.                                                                                                                                       |
| MI-049                         | Open                       | No distraction-free canvas mode exists.                                                                                                                     |
| MI-050                         | Satisfied (Quick Designer) | Logo/text fallback kept in the Quick Designer; not re-checked on screen.                                                                                    |
| MI-051                         | Blocked                    | Needs the canvas.                                                                                                                                           |
| MI-052                         | Open                       | Layer names cannot be renamed inline in Free Designer.                                                                                                      |
| MI-053                         | Satisfied                  | Locked layers are skipped by move, resize and rotate (`freeDesignOps.js` `moveLayers`, `computeMoveWithSnapGuides`; `FreeDesignCanvas.jsx`).                |
| MI-054                         | Partly                     | Bring forward/back buttons exist; no keyboard shortcut for reorder.                                                                                         |
| MI-055                         | Blocked                    | Needs input testing on screen.                                                                                                                              |
| MI-056                         | Open                       | Multi-selection shows no mixed-value state in the inspector.                                                                                                |
| MI-057                         | Satisfied                  | QR keeps its aspect on resize unless unlocked (`FreeDesignCanvas.jsx` ~206).                                                                                |
| MI-058                         | Satisfied                  | Drag and resize update live and commit one history entry on pointer up.                                                                                     |
| MI-059                         | Blocked                    | Needs typing on screen.                                                                                                                                     |
| MI-060                         | **Fixed** 6c098a4, e19054a | Preflight now reports empty or too-long codes (blocking), dropped barcode characters, bars thinner than 0.19 mm, and cut outlines the cutter cannot follow. |

## Print queue and history

| ID               | Status    | Evidence and files                                                                                                                                                                  |
| ---------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MI-061           | Satisfied | Inline quantity stepper (`QuantityStepper.jsx`).                                                                                                                                    |
| MI-062           | Satisfied | Mixed sizes kept (`multiSizeQueue.js`). Free Design sizes now show as themselves in the queue list (e19054a).                                                                       |
| MI-063, MI-064   | Blocked   | Needs the print screen.                                                                                                                                                             |
| MI-065           | Satisfied | Free Design entries carry a frozen snapshot (`freeDesignPrintAdapter.js`); tested in `tests/v2-free-designer.test.jsx`. Each copy stores its own picture data (Open: storage size). |
| MI-066           | Satisfied | See MI-036.                                                                                                                                                                         |
| MI-067 to MI-069 | Blocked   | Needs a print run with a mock printer.                                                                                                                                              |
| MI-070           | Blocked   | Needs a walk-through.                                                                                                                                                               |

## Productivity

| ID     | Status            | Evidence and files                                                                                                                                                                                  |
| ------ | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MI-071 | Partly            | Shortcut hints in tooltips (`navigation.js` `shortcutHint`); no searchable shortcut list.                                                                                                           |
| MI-072 | Open              | No Ctrl/Cmd+K palette; Quick Search opens on `/`. Not added, to avoid a second search entry.                                                                                                        |
| MI-073 | Satisfied         | Escape closes the top-most dialog only.                                                                                                                                                             |
| MI-074 | **Fixed** c36d12c | App and Quick Designer shortcuts already skipped text fields and dialogs. Free Designer and its canvas acted behind open dialogs; they now ignore keys then and while an input method is composing. |
| MI-075 | Blocked           | Needs inline edits on screen.                                                                                                                                                                       |
| MI-076 | Partly            | Arrow keys nudge Free Design objects; drag reorder has no keyboard path.                                                                                                                            |
| MI-077 | Open              | No context menus anywhere (`onContextMenu` unused).                                                                                                                                                 |
| MI-078 | Blocked           | Needs a cross-page walk-through.                                                                                                                                                                    |
| MI-079 | Partly            | Free Designs have favourites and a My Designs list; no recent list.                                                                                                                                 |
| MI-080 | Blocked           | Needs a walk-through.                                                                                                                                                                               |

## Performance and stability

| ID                     | Status              | Evidence and files                                                                                                                                 |
| ---------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| MI-081, MI-082, MI-090 | Blocked             | No measurements possible without a browser. No targets are claimed.                                                                                |
| MI-083                 | Blocked             | Needs a profiler.                                                                                                                                  |
| MI-084                 | Satisfied (sampled) | Object URLs revoked after each export; canvas and workspace key listeners removed on cleanup. Not exhaustive.                                      |
| MI-085                 | **Fixed** a3823dc   | Ctrl+S always said saved and only wrote the recovery draft; autosave let an older save mark newer edits as saved. Both now report the real result. |
| MI-086                 | Satisfied           | Recovery draft offered on reopen; loading no longer wipes saved designs (be130ab).                                                                 |
| MI-087                 | Satisfied           | Unknown schema versions open read-only (`validateDesignDocument`); unreadable saved data pauses autosave (be130ab).                                |
| MI-088                 | Satisfied           | Per-page `ErrorBoundary` with reset (`BabinRentals-StickerApp.jsx` ~1166).                                                                         |
| MI-089                 | Blocked             | Needs the desktop app offline.                                                                                                                     |

## Accessibility and responsiveness

| ID                     | Status    | Evidence and files                                                                           |
| ---------------------- | --------- | -------------------------------------------------------------------------------------------- |
| MI-091 to MI-093       | Blocked   | Needs keyboard and contrast checks on screen.                                                |
| MI-094                 | Satisfied | Toast region `role="status"` `aria-live="polite"`; 31 status regions.                        |
| MI-095                 | Partly    | Free Design refusals now use the error toast with words, not colour (c36d12c); rest Blocked. |
| MI-096                 | Satisfied | Global and per-component `prefers-reduced-motion` rules (`css/base.js`, `css/workspace.js`). |
| MI-097, MI-098, MI-099 | Blocked   | Needs screens at each size and scaling.                                                      |
| MI-100                 | Blocked   | Needs the full walk-through.                                                                 |

## Counts

Fixed on this branch: MI-004, MI-030, MI-060, MI-074, MI-085 (plus the six picked fixes above).
Satisfied already: 28. Partly: 14. Open (confirmed, not changed): MI-009, MI-020, MI-049, MI-052, MI-056, MI-072,
MI-077, plus the small gaps noted under MI-004, MI-005 and MI-065. Blocked on a running app: the rest.

## Residual risks

- The browser-check fixes (9af6b3d) and the Designer section memory (5f3610c) have not been run in a browser.
- Free Design has no browser test of its own; the affected-spec selector now maps its files to the Designer specs.
- Each queued Free Design copy stores its pictures again; big batches with pictures can fill local storage.
  Storage failures are shown, but nothing stops the batch first.

## Rollback

Every change is a separate commit on `claude/project-thread-t9c9wr`; `git revert <sha>` undoes one. Main is
untouched.
